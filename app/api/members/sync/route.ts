import { NextResponse } from 'next/server'
import { withCronLog } from '@/lib/cron-log'
import { createClient } from '@supabase/supabase-js'
import { requireAdmin } from '@/lib/api-auth'
import { mapRowMembro, type LinhaMembro } from '@/lib/members-planilha'
import { latestByEmail, mergeMember, snapshotDoBanco, splitBlocked, toSnapshot } from '@/lib/members-sync'
import { appsScriptConfigFromEnv, fetchAppsScriptCsv, AppsScriptError } from '@/lib/apps-script-sheet'
import { credentialsFromEnv, readSheetRows, SheetsError } from '@/lib/google-sheets'
import type { Database, Json, TablesInsert, TablesUpdate } from '@/lib/supabase/database.types'
import { mensagemDeErro } from '@/lib/erro'
import type { Tables } from '@/lib/supabase/database.types'

const CHURCH_ID = '8db14705-9da8-4844-8b01-a73845297831'

// Ordem de prioridade da fonte: 1) Apps Script com token (planilha privada), 2) Google Sheets API com conta de serviço,
// 3) link CSV publicado (MEMBERS_SHEET_CSV_URL), fallback temporário. A primeira configurada é a usada; se ela falhar, o erro é devolvido (sem cair na próxima).
const SHEET_ID = process.env.MEMBERS_SHEET_ID?.trim() || ''
const SHEET_TAB = process.env.MEMBERS_SHEET_TAB?.trim() || undefined
const CSV_URL = process.env.MEMBERS_SHEET_CSV_URL || ''

// Vercel Cron chama com GET e Authorization: Bearer CRON_SECRET; o POST valida o secret.
export async function GET(request: Request) {
  if (request.headers.get('Authorization')) return POST(request)
  return Response.json({ ok: true, message: 'Sync de membros. Use POST para executar.' })
}

export async function POST(request: Request) {
  // Cron (CRON_SECRET) ou admin/super_admin ativo com vínculo à igreja
  const auth = await requireAdmin(request, { allowCron: true, churchId: CHURCH_ID })
  if (auth.error) return auth.error
  const userId = auth.userId // fica null quando é o cron

  return withCronLog('members-sync', request, async () => {
  const appsScript = appsScriptConfigFromEnv()
  const creds = credentialsFromEnv()
  const useApi = !appsScript && !!(creds && SHEET_ID)
  if (!appsScript && !useApi && !CSV_URL) {
    return NextResponse.json({ ok: false, error: 'Planilha de membros não configurada (Apps Script, MEMBERS_SHEET_ID + conta de serviço, ou MEMBERS_SHEET_CSV_URL)' }, { status: 500 })
  }

  try {
    const sb = createClient<Database>(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!
    )

    // 1. Ler a planilha: Apps Script (privada), Sheets API (privada) ou, sem nenhum dos dois, o CSV publicado
    let rawRows: Record<string, string>[]
    if (appsScript) {
      try {
        const text = await fetchAppsScriptCsv(appsScript)
        const Papa = (await import('papaparse')).default
        rawRows = Papa.parse<Record<string, string>>(text, { header: true, skipEmptyLines: true }).data || []
      } catch (e) {
        const status = e instanceof AppsScriptError ? e.status : 502
        return NextResponse.json({ ok: false, error: e instanceof AppsScriptError ? e.message : 'Falha ao ler a planilha pelo Apps Script' }, { status })
      }
    } else if (useApi) {
      try {
        rawRows = await readSheetRows(SHEET_ID, creds!, SHEET_TAB)
      } catch (e) {
        const status = e instanceof SheetsError ? e.status : 502
        return NextResponse.json({ ok: false, error: e instanceof SheetsError ? e.message : 'Falha ao ler a planilha pela Google Sheets API' }, { status })
      }
    } else {
      const res = await fetch(CSV_URL, { cache: 'no-store' })
      if (!res.ok) {
        return NextResponse.json({ ok: false, error: 'Falha ao baixar CSV: ' + res.status }, { status: 502 })
      }
      let text = await res.text()
      text = text.replace(/^﻿/, '') // remover BOM

      const Papa = (await import('papaparse')).default
      const parsed = Papa.parse<Record<string, string>>(text, { header: true, skipEmptyLines: true })
      rawRows = parsed.data || []
    }

    // E-mails que já existiam antes desta execução: é o que separa "novo" de "atualizado"
    const existingEmails = new Set<string>()
    for (let from = 0; ; from += 1000) {
      const { data, error } = await sb
        .from('members')
        .select('email')
        .eq('church_id', CHURCH_ID)
        .order('id')
        .range(from, from + 999)
      if (error) {
        return NextResponse.json({ ok: false, error: 'Falha ao ler membros: ' + error.message }, { status: 500 })
      }
      for (const r of data || []) if (r.email) existingEmails.add(r.email.toLowerCase().trim())
      if (!data || data.length < 1000) break
    }

    let inserted  = 0
    let updated   = 0
    let unchanged = 0
    let conflicts = 0
    let locked_members = 0
    let blocked_skipped = 0
    let skipped_no_email = 0
    let skipped_error    = 0
    // Sem nome nem e-mail: a resposta não pode expor dados pessoais de membros
    const skipped_reasons: { row: number; reason: string }[] = []
    const valid: (LinhaMembro & { row: number })[] = []

    for (let i = 0; i < rawRows.length; i++) {
      const m = mapRowMembro(rawRows[i])
      if (!m) {
        skipped_reasons.push({ row: i + 1, reason: 'nome ausente' })
        skipped_no_email++
        continue
      }

      // Email normalizado para lowercase: a constraint members_email_church é
      // UNIQUE(church_id, email), sem expressão.
      const email = m.email?.toLowerCase().trim()
      if (!email) {
        skipped_no_email++
        skipped_reasons.push({ row: i + 1, reason: 'email ausente' })
        continue
      }
      valid.push({ ...m, email, row: i + 1 })
    }

    // Membros como estavam antes desta execução
    const existing = new Map<string, Tables<'members'>>()
    for (let from = 0; ; from += 1000) {
      const { data, error } = await sb
        .from('members')
        .select('*')
        .eq('church_id', CHURCH_ID)
        .order('id')
        .range(from, from + 999)
      if (error) {
        return NextResponse.json({ ok: false, error: 'Falha ao ler membros: ' + error.message }, { status: 500 })
      }
      for (const r of data || []) if (r.email) existing.set(r.email.toLowerCase().trim(), r)
      if (!data || data.length < 1000) break
    }

    // Lista de bloqueio (membros anonimizados). Sem conseguir ler, nao sincroniza: melhor falhar do que recriar o membro.
    const blocked = new Set<string>()
    {
      const { data, error } = await sb.from('members_bloqueados').select('email_hash').eq('church_id', CHURCH_ID)
      if (error) {
        return NextResponse.json({ ok: false, error: 'Falha ao ler a lista de bloqueio: ' + error.message }, { status: 500 })
      }
      for (const r of data || []) blocked.add(r.email_hash)
    }
    const split = splitBlocked(latestByEmail(valid), blocked)
    blocked_skipped = split.blockedCount // so a contagem: nem e-mail nem nome entram no log

    for (const m of split.allowed) {
      const fail = (reason: string) => {
        skipped_error++
        console.error('[members/sync] linha', m.row, reason) // o detalhe fica só no log do servidor
        skipped_reasons.push({ row: m.row, reason: 'erro ao gravar' })
      }
      const snapshot = toSnapshot(m)
      const current = existing.get(m.email!)

      if (!current) {
        const { error } = await sb.from('members').insert({
          ...(snapshot as TablesInsert<'members'>),
          church_id:      CHURCH_ID,
          email:          m.email,
          sheet_snapshot: snapshot as Json,
          updated_at:     new Date().toISOString(),
        })
        if (error) fail(error.message)
        else inserted++
        continue
      }

      const { changes, snapshotChanged, dataChanged, conflict, ignored } = mergeMember({ ...current, sheet_snapshot: snapshotDoBanco(current.sheet_snapshot) }, snapshot)
      if (!snapshotChanged) { unchanged++; continue }

      // O valor substituído é registrado ANTES de gravar: sem registro, não sobrescreve
      if (conflict) {
        const { error } = await sb.from('audit_log').insert({
          church_id:   CHURCH_ID,
          user_id:     userId,
          action:      'member_sync_conflict',
          entity:      'members',
          entity_id:   current.id,
          description: `Planilha substituiu edição do app em ${current.full_name}: ${Object.keys(conflict.old_data).join(', ')}`,
          old_data:    conflict.old_data as Json,
          new_data:    conflict.new_data as Json,
        })
        if (error) { fail('falha ao registrar conflito: ' + error.message); continue }
      }

      const { error } = await sb
        .from('members')
        .update({
          ...(changes as TablesUpdate<'members'>),
          sheet_snapshot: snapshot as Json,
          ...(dataChanged ? { updated_at: new Date().toISOString() } : {}),
        })
        .eq('id', current.id)

      if (error) { fail(error.message); continue }
      if (dataChanged) updated++
      else unchanged++
      if (conflict) conflicts++

      // Campos que a planilha quis mudar mas estão travados no app: só os nomes vão para o log
      if (ignored.length) {
        locked_members++
        const { error: lockLogError } = await sb.from('audit_log').insert({
          church_id:   CHURCH_ID,
          user_id:     userId,
          action:      'member_sync_locked',
          entity:      'members',
          entity_id:   current.id,
          description: `Sync ignorou campos travados no app: ${ignored.join(', ')}`,
          new_data:    { fields: ignored },
        })
        if (lockLogError) console.error('[members/sync] falha ao registrar campos travados:', lockLogError.message)
      }
    }

    const { count } = await sb
      .from('members')
      .select('*', { count: 'exact', head: true })
      .eq('church_id', CHURCH_ID)

    const total = count || 0
    const skipped = skipped_no_email + skipped_error

    // Registro da execução: é dele que a tela de Membros tira o "Último sync".
    // Se todas as gravações falharam, o sync não aconteceu de fato.
    if (inserted + updated + unchanged > 0 || skipped_error === 0) {
      const { error: logError } = await sb.from('audit_log').insert({
        church_id: CHURCH_ID,
        user_id: userId,
        action: 'members_synced',
        entity: 'members',
        description: `Sincronização de membros${userId ? '' : ' (automática)'}: ${inserted} novo(s), ${updated} atualizado(s), ${unchanged} sem mudança, ${conflicts} conflito(s), ${locked_members} com campo travado, ${blocked_skipped} bloqueado(s), ${skipped} pulado(s)`,
        new_data: { inserted, updated, unchanged, conflicts, locked_members, blocked_skipped, skipped_no_email, skipped_error, total },
      })
      if (logError) console.error('[members/sync] falha ao registrar execução:', logError.message)
    }

    return NextResponse.json({
      ok: true,
      inserted,
      updated,
      unchanged,
      conflicts,
      locked_members,
      blocked_skipped,
      skipped,
      skipped_no_email,
      skipped_error,
      total,
      ...(skipped_reasons.length > 0 ? { skipped_reasons } : {}),
    })

  } catch (err) {
    return NextResponse.json({ ok: false, error: mensagemDeErro(err, 'erro inesperado') }, { status: 500 })
  }
  })
}
