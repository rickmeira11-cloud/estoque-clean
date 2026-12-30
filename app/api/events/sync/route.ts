import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { requireAdmin } from '@/lib/api-auth'
import { withCronLog } from '@/lib/cron-log'
import { todayInSaoPaulo } from '@/lib/datas'
import { removerArquivosDoEvento } from '@/lib/anexos-evento'
import { diffEvent, eventKey, mapMuralToEventTypeName, muralCategoriesToFetch, muralEventDate, parseMuralHour, planRemovals, type MuralEvent } from '@/lib/events-mural-sync'
import type { Database, Json } from '@/lib/supabase/database.types'
import { mensagemDeErro } from '@/lib/erro'
import type { SupabaseClient } from '@supabase/supabase-js'

const CHURCH_ID = '8db14705-9da8-4844-8b01-a73845297831'

const CALENDAR_URL = process.env.CALENDAR_SUPABASE_URL || ''
const CALENDAR_KEY  = process.env.CALENDAR_SUPABASE_SERVICE_ROLE_KEY || ''

type EventoApp = { id: string; name: string; event_date: string; event_time: string | null; description: string | null; mural_event_id: string | null }

// Vercel Cron chama com GET e Authorization: Bearer CRON_SECRET; o POST valida o secret.
export async function GET(request: Request) {
  if (request.headers.get('Authorization')) return POST(request)
  return Response.json({ ok: true, message: 'Sync de eventos do mural. Use POST para executar.' })
}

// O evento do app acompanha o do calendário (vínculo por events.mural_event_id):
//  - novo no calendário  -> cria no app
//  - mudou data/nome/hora/local -> atualiza no app (se ainda sem dados preenchidos)
//  - removido do calendário -> exclui do app; se já tiver dados (presença, anexos, estoque) apenas desativa
// Eventos criados no app (sem vínculo) nunca são alterados nem removidos por aqui.
export async function POST(request: Request) {
  const auth = await requireAdmin(request, { allowCron: true, churchId: CHURCH_ID })
  if (auth.error) return auth.error
  const userId = auth.userId // null quando é o cron

  return withCronLog('events-sync', request, async () => {
  if (!CALENDAR_URL || !CALENDAR_KEY) {
    return NextResponse.json({ ok: false, error: 'CALENDAR_SUPABASE_URL / CALENDAR_SUPABASE_SERVICE_ROLE_KEY não configuradas' }, { status: 500 })
  }

  try {
    const calendarSb = createClient(CALENDAR_URL, CALENDAR_KEY)
    const gestoqueSb = createClient<Database>(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!
    )

    const todayStr = todayInSaoPaulo()

    const { data: muralRows, error: muralErr } = await calendarSb
      .from('mural_events')
      .select('id, year, month, day, text, category, hour, location')
      .in('category', muralCategoriesToFetch())
      .gt('year', 0)

    if (muralErr) {
      return NextResponse.json({ ok: false, error: 'Falha ao ler mural_events: ' + muralErr.message }, { status: 502 })
    }

    // Todos os ids que existem no calendário (qualquer categoria): "sumiu" = não está aqui
    const { data: allIdsRows, error: idsErr } = await calendarSb.from('mural_events').select('id')
    const calendarioLido = !idsErr && Array.isArray(allIdsRows)
    const idsNoCalendario = new Set<string>((allIdsRows || []).map((r) => String(r.id)))

    const { data: eventTypes } = await gestoqueSb
      .from('event_types')
      .select('id, name')
      .eq('church_id', CHURCH_ID)
    const typeIdByName = new Map((eventTypes || []).map((t) => [t.name, t.id]))

    const { data: existingEvents } = await gestoqueSb
      .from('events')
      .select('id, name, event_date, event_time, description, mural_event_id')
      .eq('church_id', CHURCH_ID)
      .gte('event_date', todayStr)
    const futuros = (existingEvents || []) as EventoApp[]
    const byKey = new Map<string, EventoApp>(futuros.map(e => [eventKey(e.name, e.event_date, e.event_time), e]))
    const byMuralId = new Map<string, EventoApp>(futuros.filter(e => e.mural_event_id).map(e => [e.mural_event_id!, e]))

    // Eventos com dados preenchidos: não se apaga nem se reescreve
    const comDados = new Set<string>()
    const idsFuturos = futuros.map(e => e.id)
    if (idsFuturos.length) {
      for (const table of ['event_field_values', 'event_field_members', 'event_attachments', 'stock_movements'] as const) {
        const { data } = await gestoqueSb.from(table).select('event_id').in('event_id', idsFuturos)
        ;(data || []).forEach((r) => r.event_id && comDados.add(r.event_id))
      }
    }

    let created = 0
    let updated = 0
    let linked = 0
    let updateSkippedWithData = 0
    let skippedCategory = 0
    let skippedNoType = 0
    let skippedPastOrInvalidDate = 0
    let skippedDuplicate = 0
    let failed = 0
    const createdByType: Record<string, number> = {}
    const nullHourEvents: { name: string; date: string }[] = []

    for (const row of (muralRows || []) as MuralEvent[]) {
      const muralId = String(row.id)
      const eventDate = muralEventDate(row)
      if (!eventDate || eventDate < todayStr) { skippedPastOrInvalidDate++; continue }

      const typeName = mapMuralToEventTypeName(row.category, row.text)
      if (!typeName) { skippedCategory++; continue }

      const eventTypeId = typeIdByName.get(typeName)
      if (!eventTypeId) { skippedNoType++; continue }

      const title = row.text || typeName
      const eventTime = parseMuralHour(row.hour)
      const description = row.location ? 'Local: ' + row.location : null

      // 1) Já vinculado: acompanha mudanças do calendário
      const vinculado = byMuralId.get(muralId)
      if (vinculado) {
        const patch = diffEvent(vinculado, { name: title, event_date: eventDate, event_time: eventTime, description })
        if (!patch) continue
        if (comDados.has(vinculado.id)) { updateSkippedWithData++; continue }
        const { error: upErr } = await gestoqueSb.from('events').update(patch).eq('id', vinculado.id)
        if (upErr) { failed++; continue }
        await auditar(gestoqueSb, userId, 'event_updated_from_calendar', vinculado.id, `Evento "${vinculado.name}" (${vinculado.event_date}) atualizado conforme o calendário`, { antes: vinculado.name + ' ' + vinculado.event_date, depois: title + ' ' + eventDate })
        byKey.delete(eventKey(vinculado.name, vinculado.event_date, vinculado.event_time))
        Object.assign(vinculado, patch)
        byKey.set(eventKey(vinculado.name, vinculado.event_date, vinculado.event_time), vinculado)
        updated++
        continue
      }

      // 2) Mesmo nome, data e hora, mas sem vínculo (criado antes do vínculo existir): adota o vínculo
      const mesmo = byKey.get(eventKey(title, eventDate, eventTime))
      if (mesmo) {
        if (mesmo.mural_event_id) { skippedDuplicate++; continue } // outra linha do calendário já ocupa este evento
        const { error: lkErr } = await gestoqueSb.from('events').update({ mural_event_id: muralId }).eq('id', mesmo.id)
        if (lkErr) { failed++; continue }
        mesmo.mural_event_id = muralId
        byMuralId.set(muralId, mesmo)
        linked++
        skippedDuplicate++
        continue
      }

      // 3) Novo
      if (!eventTime) nullHourEvents.push({ name: title, date: eventDate })
      const { data: novo, error: insErr } = await gestoqueSb.from('events').insert({
        church_id: CHURCH_ID,
        name: title,
        event_date: eventDate,
        event_time: eventTime,
        event_type_id: eventTypeId,
        description,
        is_active: true,
        mural_event_id: muralId,
      }).select('id').single()
      if (insErr || !novo) { failed++; continue }

      const criado: EventoApp = { id: novo.id, name: title, event_date: eventDate, event_time: eventTime, description, mural_event_id: muralId }
      byKey.set(eventKey(title, eventDate, eventTime), criado)
      byMuralId.set(muralId, criado)
      created++
      createdByType[typeName] = (createdByType[typeName] || 0) + 1
    }

    // 4) Removidos do calendário: saem do app (ou são desativados se já têm dados)
    const vinculadosFuturos = futuros.filter(e => e.mural_event_id).map(e => ({ id: e.id, mural_event_id: e.mural_event_id! }))
    const plano = planRemovals(vinculadosFuturos, idsNoCalendario, calendarioLido)
    let removed = 0
    let deactivated = 0
    for (const id of plano.remover) {
      const ev = futuros.find(e => e.id === id)!
      if (comDados.has(id)) {
        const { error } = await gestoqueSb.from('events').update({ is_active: false }).eq('id', id)
        if (error) { failed++; continue }
        deactivated++
        await auditar(gestoqueSb, userId, 'event_deactivated_from_calendar', id, `Evento "${ev.name}" (${ev.event_date}) removido do calendário; desativado porque já tem dados`, null)
      } else {
        // storage primeiro (sem linha de anexo, mas pode haver arquivo solto na pasta do evento); se falhar, o evento fica
        const arq = await removerArquivosDoEvento(gestoqueSb, CHURCH_ID, id)
        if ('erro' in arq) { console.error('[events/sync] arquivos do evento não removidos:', arq.erro); failed++; continue }
        const { error } = await gestoqueSb.from('events').delete().eq('id', id)
        if (error) { failed++; continue }
        removed++
        await auditar(gestoqueSb, userId, 'event_removed_from_calendar', id, `Evento "${ev.name}" (${ev.event_date}) removido do calendário; excluído do sistema`, null)
      }
    }
    if (plano.bloqueado) console.error('[events/sync] remoção bloqueada:', plano.motivo)

    return NextResponse.json({
      ok: true,
      created,
      updated,
      linked,
      removed,
      deactivated,
      failed,
      removalBlocked: plano.bloqueado,
      ...(plano.motivo ? { removalBlockedReason: plano.motivo } : {}),
      updateSkippedWithData,
      createdByType,
      skippedCategory,
      skippedNoType,
      skippedPastOrInvalidDate,
      skippedDuplicate,
      nullHourEvents,
    })
  } catch (err) {
    return NextResponse.json({ ok: false, error: mensagemDeErro(err, 'erro inesperado') }, { status: 500 })
  }
  })
}

async function auditar(sb: SupabaseClient<Database>, userId: string | null, action: string, entityId: string, description: string, newData: Record<string, unknown> | null) {
  const { error } = await sb.from('audit_log').insert({
    church_id: CHURCH_ID, user_id: userId, action, entity: 'events', entity_id: entityId, description, new_data: newData as Json,
  })
  if (error) console.error('[events/sync] falha ao registrar auditoria:', error.message)
}
