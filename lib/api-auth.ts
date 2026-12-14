import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'

type Result = { error: NextResponse; userId?: never } | { error?: never; userId: string | null }

// Libera admin/super_admin com sessão; com allowCron, também Authorization: Bearer CRON_SECRET (userId null).
export async function requireAdmin(request: Request, { allowCron = false } = {}): Promise<Result> {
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
  if (!profile?.is_active || !['admin', 'super_admin'].includes(profile.role)) {
    return { error: NextResponse.json({ ok: false, error: 'forbidden' }, { status: 403 }) }
  }
  return { userId: user.id }
}
