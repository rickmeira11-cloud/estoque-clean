import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

import { requireAdmin, requireMember } from '@/lib/api-auth'
import { safeNotificationPath } from '@/lib/user-permissions'
import type { Database } from '@/lib/supabase/database.types'
import { mensagemDeErro, statusDoErro } from '@/lib/erro'
import { endpointDePushConfiavel, inscricaoValida } from '@/lib/inscricao-push'

const CHURCH_ID = '8db14705-9da8-4844-8b01-a73845297831'

export async function POST(req: NextRequest) {
  const { error } = await requireAdmin(req, { allowCron: true, churchId: CHURCH_ID })
  if (error) return error

  try {
    const input = await req.json()
    const title = typeof input.title === 'string' ? input.title.trim().slice(0, 100) : ''
    const body = typeof input.body === 'string' ? input.body.slice(0, 300) : ''
    const tag = typeof input.tag === 'string' ? input.tag.slice(0, 50) : undefined
    const userId = typeof input.userId === 'string' ? input.userId : undefined
    if (!title) return NextResponse.json({ ok: false, error: 'Título obrigatório' }, { status: 400 })
    const sb = createClient<Database>(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!)
    let query = sb.from('push_subscriptions').select('id, subscription').eq('church_id', CHURCH_ID)
    if (userId) query = query.eq('user_id', userId)
    const { data: subs } = await query
    if (!subs || subs.length === 0) return NextResponse.json({ ok: true, sent: 0 })
    const webpush = await import('web-push')
    webpush.default.setVapidDetails(process.env.VAPID_EMAIL!, process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!, process.env.VAPID_PRIVATE_KEY!)
    const payload = JSON.stringify({ title, body, url: safeNotificationPath(input.url), tag })
    let sent = 0; let failed = 0
    await Promise.all(subs.map(async (s) => {
      try {
        if (!inscricaoValida(s.subscription) || !endpointDePushConfiavel(s.subscription.endpoint)) throw new Error('inscrição inválida')
        await webpush.default.sendNotification(s.subscription, payload); sent++
      }
      catch (err) {
        failed++
        const status = statusDoErro(err)
        if (status === 410 || status === 404) {
          // Inscrição morta (app desinstalado ou permissão revogada): remove pelo id, pois filtrar pela coluna jsonb não funciona
          const { error: delErr } = await sb.from('push_subscriptions').delete().eq('id', s.id)
          if (delErr) console.error('Falha ao remover inscrição expirada:', delErr.message)
        }
      }
    }))
    return NextResponse.json({ ok: true, sent, failed })
  } catch (err) {
    return NextResponse.json({ ok: false, error: mensagemDeErro(err, 'erro inesperado') }, { status: 500 })
  }
}

export async function PUT(req: NextRequest) {
  const { error, userId } = await requireMember(CHURCH_ID)
  if (error) return error

  try {
    const { subscription } = await req.json()
    if (!inscricaoValida(subscription) || !endpointDePushConfiavel(subscription.endpoint)) return NextResponse.json({ ok: false, error: 'Inscrição inválida' }, { status: 400 })
    const sb = createClient<Database>(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!)
    const { error: saveErr } = await sb.from('push_subscriptions').upsert({ church_id: CHURCH_ID, user_id: userId, subscription, updated_at: new Date().toISOString() }, { onConflict: 'user_id' })
    if (saveErr) return NextResponse.json({ ok: false, error: saveErr.message }, { status: 500 })
    return NextResponse.json({ ok: true })
  } catch (err) {
    return NextResponse.json({ ok: false, error: mensagemDeErro(err, 'erro inesperado') }, { status: 500 })
  }
}