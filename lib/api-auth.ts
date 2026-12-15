import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { denyAdminAccess } from '@/lib/user-permissions'

type Result = { error: NextResponse; userId?: never } | { error?: never; userId: string | null }

// Libera admin/super_admin ativo com sessão; com allowCron, também Authorization: Bearer CRON_SECRET (userId null).
// Com churchId, o admin precisa ter vínculo ativo com a igreja (super_admin dispensa).
export async function requireAdmin(request: Request, { allowCron = false, churchId }: { allowCron?: boolean; churchId?: string } = {}): Promise<Result> {
  const auth = request.headers.get('Authorization')
  if (allowCron && auth) {
    const secret = process.env.CRON_SECRET
    if (!secret || auth !== 'Bearer ' + secret) return { error: NextResponse.json({ ok: false, error: 'unauthorized' }, { status: 401 }) }
    return { userId: null }
  }

  const sb = await createClient()
  const { data: { user } } = await sb.auth.getUser()
  if (!user) return { error: NextResponse.json({ ok: false, error: 'unauthorized' }, { status: 401 }) }

  const { data: profile } = await sb.from('profiles').select('role, is_active').eq('id', user.id).single()
  let linked = false
  if (churchId && profile?.role === 'admin') {
    const { data: link } = await sb.from('user_churches').select('church_id').eq('user_id', user.id).eq('church_id', churchId).eq('is_active', true).maybeSingle()
    linked = !!link
  }
  if (denyAdminAccess(profile, linked, !!churchId)) {
    return { error: NextResponse.json({ ok: false, error: 'forbidden' }, { status: 403 }) }
  }
  return { userId: user.id }
}

// Libera qualquer usuário autenticado, ativo e vinculado à igreja (sem restrição de papel).
export async function requireMember(churchId: string): Promise<Result> {
  const sb = await createClient()
  const { data: { user } } = await sb.auth.getUser()
  if (!user) return { error: NextResponse.json({ ok: false, error: 'unauthorized' }, { status: 401 }) }

  const [{ data: profile }, { data: link }] = await Promise.all([
    sb.from('profiles').select('role, is_active').eq('id', user.id).single(),
    sb.from('user_churches').select('church_id').eq('user_id', user.id).eq('church_id', churchId).eq('is_active', true).maybeSingle(),
  ])
  if (!profile?.is_active || (!link && profile.role !== 'super_admin')) {
    return { error: NextResponse.json({ ok: false, error: 'forbidden' }, { status: 403 }) }
  }
  return { userId: user.id }
}
