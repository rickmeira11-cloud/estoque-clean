import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { createClient as createServerClient } from '@/lib/supabase/server'
import { mapRowMembro } from '@/lib/members-planilha'

const CHURCH_ID = '8db14705-9da8-4844-8b01-a73845297831'

const CSV_URL = process.env.MEMBERS_SHEET_CSV_URL || ''

// Vercel Cron chama com GET e Authorization: Bearer CRON_SECRET; o POST valida o secret.
export async function GET(request: Request) {
  if (request.headers.get('Authorization')) return POST(request)
  return Response.json({ ok: true, message: 'Sync de membros. Use POST para executar.' })
}

export async function POST(request: Request) {
  const auth = request.headers.get('Authorization')
  const secret = process.env.CRON_SECRET
  let userId: string | null = null // fica null quando é o cron

  // Caminho 1: CRON_SECRET no header Authorization (cron Vercel)
  if (auth) {
    if (!secret || auth !== 'Bearer ' + secret) {
      return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
    }
  } else {
    // Caminho 2: sessão Supabase de usuário admin/super_admin (botão da UI)
    const sb = await createServerClient()
    const { data: { user } } = await sb.auth.getUser()
    if (!user) {
      return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
    }
    const { data: profile } = await sb
      .from('profiles')
      .select('role')
      .eq('id', user.id)
      .single()
    if (!profile || !['admin', 'super_admin'].includes(profile.role)) {
      return NextResponse.json({ error: 'forbidden' }, { status: 403 })
    }
    userId = user.id
  }

  if (!CSV_URL) {
    return NextResponse.json({ ok: false, error: 'MEMBERS_SHEET_CSV_URL não configurada' }, { status: 500 })
  }

  try {
    const sb = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!
    )

    // 1. Baixar CSV
    const res = await fetch(CSV_URL, { cache: 'no-store' })
    if (!res.ok) {
      return NextResponse.json({ ok: false, error: 'Falha ao baixar CSV: ' + res.status }, { status: 502 })
    }
    let text = await res.text()
    text = text.replace(/^﻿/, '') // remover BOM

    const Papa: any = (await import('papaparse')).default
    const parsed = Papa.parse(text, { header: true, skipEmptyLines: true })
    const rawRows = (parsed.data as any[]) || []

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

    let inserted = 0
    let updated  = 0
    let skipped_no_email = 0
    let skipped_error    = 0
    const skipped_reasons: { row: number; name: string; email?: string; reason: string }[] = []

    for (let i = 0; i < rawRows.length; i++) {
      const raw = rawRows[i]
      const m = mapRowMembro(raw)
      if (!m) {
        skipped_reasons.push({ row: i + 1, name: '(linha vazia ou sem nome)', reason: 'full_name ausente' })
        skipped_no_email++
        continue
      }

      if (!m.email) {
        skipped_no_email++
        skipped_reasons.push({ row: i + 1, name: m.full_name, reason: 'email ausente' })
        continue
      }

      // Email normalizado para lowercase antes do upsert.
      // A constraint members_email_church é UNIQUE(church_id, email) — sem expressão —
      // exigindo que o valor armazenado já esteja normalizado.
      const emailNorm = m.email.toLowerCase().trim()

      const payload = {
        church_id:                    CHURCH_ID,
        source_row_id:                m.source_row_id,
        submitted_at:                 m.submitted_at,
        email:                        emailNorm,
        full_name:                    m.full_name,
        birth_date:                   m.birth_date,
        birth_state:                  m.birth_state,
        spouse_name:                  m.spouse_name,
        children_info:                m.children_info,
        address_street:               m.address_street,
        address_complement:           m.address_complement,
        neighborhood:                 m.neighborhood,
        city:                         m.city,
        phone:                        m.phone,
        small_group:                  m.small_group,
        wants_to_host_group:          m.wants_to_host_group,
        serves_in_ministry:           m.serves_in_ministry,
        wants_to_serve_other_ministry: m.wants_to_serve_other_ministry,
        accepts_communication:        m.accepts_communication,
        updated_at:                   new Date().toISOString(),
      }

      // onConflict aponta para a constraint nomeada members_email_church
      const { error } = await sb
        .from('members')
        .upsert(payload, {
          onConflict: 'church_id,email',
          ignoreDuplicates: false,
        })

      if (error) {
        skipped_error++
        skipped_reasons.push({ row: i + 1, name: m.full_name, email: emailNorm, reason: error.message })
        continue
      }

      if (existingEmails.has(emailNorm)) {
        updated++
      } else {
        inserted++
        existingEmails.add(emailNorm) // e-mail repetido na planilha conta como novo uma vez só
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
    if (inserted + updated > 0 || skipped_error === 0) {
      const { error: logError } = await sb.from('audit_log').insert({
        church_id: CHURCH_ID,
        user_id: userId,
        action: 'members_synced',
        entity: 'members',
        description: `Sincronização de membros${userId ? '' : ' (automática)'}: ${inserted} novo(s), ${updated} atualizado(s), ${skipped} pulado(s)`,
        new_data: { inserted, updated, skipped_no_email, skipped_error, total },
      })
      if (logError) console.error('[members/sync] falha ao registrar execução:', logError.message)
    }

    return NextResponse.json({
      ok: true,
      inserted,
      updated,
      skipped,
      skipped_no_email,
      skipped_error,
      total,
      ...(skipped_reasons.length > 0 ? { skipped_reasons } : {}),
    })

  } catch (err: any) {
    return NextResponse.json({ ok: false, error: err.message }, { status: 500 })
  }
}
