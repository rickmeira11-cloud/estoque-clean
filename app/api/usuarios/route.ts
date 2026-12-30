import { createClient } from '@supabase/supabase-js'
import { NextRequest, NextResponse } from 'next/server'
import { denyCreate, denyDeactivate, type Caller } from '@/lib/user-permissions'
import type { Database } from '@/lib/supabase/database.types'
import { mensagemDeErro } from '@/lib/erro'

const adminClient = createClient<Database>(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
  {
    auth: { autoRefreshToken: false, persistSession: false },
    db: { schema: 'public' },
    global: {
      headers: {
        'Accept-Profile': 'public',
        'Content-Profile': 'public',
      }
    }
  }
)

async function activeChurchIds(userId: string): Promise<string[]> {
  const { data } = await adminClient.from('user_churches').select('church_id').eq('user_id', userId).eq('is_active', true)
  return (data || []).map((l: any) => l.church_id)
}

async function getCallerProfile(request: NextRequest): Promise<Caller | null> {
  const auth = request.headers.get('Authorization')
  if (!auth) return null
  const token = auth.replace('Bearer ', '')
  const { data: { user } } = await adminClient.auth.getUser(token)
  if (!user) return null
  const { data } = await adminClient.from('profiles').select('role, is_active').eq('id', user.id).single()
  if (!data) return null
  return { id: user.id, role: data.role, is_active: data.is_active, churchIds: await activeChurchIds(user.id) }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const caller = await getCallerProfile(request)

    if (!caller) return NextResponse.json({ error: 'Não autenticado' }, { status: 401 })

    const { name, email, church_id } = body
    const role = body.role || 'operator'
    const denied = denyCreate(caller, role, church_id)
    if (denied) return NextResponse.json({ error: denied }, { status: 403 })
    if (!name?.trim() || !email?.trim()) {
      return NextResponse.json({ error: 'Nome e email são obrigatórios' }, { status: 400 })
    }
    // Gerar senha temporaria automatica
    const password = Math.random().toString(36).slice(-8) + Math.random().toString(36).slice(-8).toUpperCase() + '!1'

    const { data: newUser, error: createError } = await adminClient.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name: name },
    })
    console.log('[api POST] newUser:', newUser?.user?.id, 'error:', createError?.message)

    if (createError) return NextResponse.json({ error: createError.message }, { status: 400 })

    const { error: updateError } = await adminClient.from('profiles').update({
      name, role, church_id, email, must_change_password: true,
    }).eq('id', newUser.user.id)
    if (updateError) {
      // sem o perfil configurado a conta ficaria órfã
      await adminClient.auth.admin.deleteUser(newUser.user.id)
      return NextResponse.json({ error: updateError.message }, { status: 500 })
    }

    return NextResponse.json({ success: true, id: newUser.user.id, tempPassword: password })
  } catch (err) {
    console.log('[api POST] catch:', mensagemDeErro(err))
    return NextResponse.json({ error: mensagemDeErro(err, 'erro inesperado') }, { status: 500 })
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const caller = await getCallerProfile(request)
    if (!caller) return NextResponse.json({ error: 'Não autenticado' }, { status: 401 })

    const { userId } = await request.json()
    if (!userId) return NextResponse.json({ error: 'userId obrigatório' }, { status: 400 })

    const { data: target } = await adminClient.from('profiles').select('role, church_id').eq('id', userId).maybeSingle()
    const denied = denyDeactivate(caller, target ? { ...target, churchIds: await activeChurchIds(userId) } : null, userId)
    if (denied) return NextResponse.json({ error: denied }, { status: 403 })

    const { error } = await adminClient.from('profiles').update({ is_active: false }).eq('id', userId)
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    return NextResponse.json({ success: true })
  } catch (err) {
    return NextResponse.json({ error: mensagemDeErro(err, 'erro inesperado') }, { status: 500 })
  }
}
