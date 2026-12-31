import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

import { requireAdmin } from '@/lib/api-auth'
import type { Database } from '@/lib/supabase/database.types'
import { mensagemDeErro } from '@/lib/erro'
import { todayInSaoPaulo } from '@/lib/datas'
import { datasDoHorizonte, deveCriar } from '@/lib/eventos-recorrentes'

const CHURCH_ID = '8db14705-9da8-4844-8b01-a73845297831'

// Vercel Cron chama com GET e Authorization: Bearer CRON_SECRET; o POST valida o secret.
export async function GET(request: Request) {
  if (request.headers.get('Authorization')) return POST(request)
  return Response.json({ ok: true, message: 'Job de eventos recorrentes. Use POST para executar.' })
}

export async function POST(request: Request) {
  const auth = await requireAdmin(request, { allowCron: true, churchId: CHURCH_ID })
  if (auth.error) return auth.error

  try {
    const sb = createClient<Database>(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!
    )

    const { data: rules } = await sb
      .from('recurring_events')
      .select('*')
      .eq('church_id', CHURCH_ID)
      .eq('is_active', true)

    if (!rules || rules.length === 0) {
      return NextResponse.json({ ok: true, message: 'Nenhuma regra ativa', created: 0 })
    }

    const created: string[] = []

    const hoje = todayInSaoPaulo()
    for (const rule of rules) {
      for (const targetDate of datasDoHorizonte(hoje, rule.lead_days)) {
        if (!deveCriar(rule, targetDate)) continue

        const { data: existing } = await sb
          .from('events')
          .select('id')
          .eq('church_id', CHURCH_ID)
          .eq('name', rule.name)
          .eq('event_date', targetDate)
          .maybeSingle()

        if (existing) continue

        const { error } = await sb.from('events').insert({
          church_id:     CHURCH_ID,
          name:          rule.name,
          event_date:    targetDate,
          event_time:    rule.event_time || null,
          event_type_id: rule.event_type_id || null,
          description:   rule.description || null,
          is_active:     true,
        })

        if (!error) created.push(rule.name + ' (' + new Date(targetDate + 'T12:00:00').toLocaleDateString('pt-BR') + ')')
      }
    }

    if (created.length > 0) {
      try {
        const phone  = process.env.CALLMEBOT_PHONE!
        const apikey = process.env.CALLMEBOT_APIKEY!
        let msg = '\u{1F4C5} *Eventos criados automaticamente*\n\n'
        created.forEach(c => { msg += '\u2705 ' + c + '\n' })
        const encoded = encodeURIComponent(msg)
        await fetch('https://api.callmebot.com/whatsapp.php?phone=' + phone + '&text=' + encoded + '&apikey=' + apikey)
      } catch (e) {
        console.error('WhatsApp error:', e)
      }
    }

    return NextResponse.json({ ok: true, created: created.length, events: created })

  } catch (err) {
    return NextResponse.json({ ok: false, error: mensagemDeErro(err, 'erro inesperado') }, { status: 500 })
  }
}