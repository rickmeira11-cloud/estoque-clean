import { createClient } from '@supabase/supabase-js'
import { NextRequest, NextResponse } from 'next/server'
import { problemaSenha } from '@/lib/senha'
import type { Database } from '@/lib/supabase/database.types'
import { mensagemDeErro } from '@/lib/erro'

const adminClient = createClient<Database>(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
  { auth: { autoRefreshToken: false, persistSession: false } }
)

export async function POST(request: NextRequest) {
  try {
    const { novaSenha, senhaAtual } = await request.json()
    const auth = request.headers.get('Authorization')
    if (!auth) return NextResponse.json({ error: 'Nao autenticado' }, { status: 401 })
    const token = auth.replace('Bearer ', '')
    const { data: { user }, error: userErr } = await adminClient.auth.getUser(token)
    if (userErr || !user) return NextResponse.json({ error: 'Sessao invalida' }, { status: 401 })

    const problema = problemaSenha(novaSenha)
    if (problema) return NextResponse.json({ error: problema }, { status: 400 })

    // A senha atual só é dispensada na troca obrigatória (primeiro acesso)
    const { data: profile, error: profileErr } = await adminClient.from('profiles').select('must_change_password').eq('id', user.id).single()
    if (profileErr) return NextResponse.json({ error: profileErr.message }, { status: 500 })
    if (!profile.must_change_password) {
      if (!senhaAtual) return NextResponse.json({ error: 'Informe a senha atual' }, { status: 400 })
      const checker = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, { auth: { autoRefreshToken: false, persistSession: false } })
      const { error: senhaErr } = await checker.auth.signInWithPassword({ email: user.email!, password: senhaAtual })
      if (senhaErr) return NextResponse.json({ error: 'Senha atual incorreta' }, { status: 403 })
    }

    const { error: updateErr } = await adminClient.auth.admin.updateUserById(user.id, { password: novaSenha })
    if (updateErr) return NextResponse.json({ error: updateErr.message }, { status: 400 })

    // Marcar must_change_password = false
    await adminClient.from('profiles').update({ must_change_password: false }).eq('id', user.id)

    return NextResponse.json({ success: true })
  } catch (err) {
    return NextResponse.json({ error: mensagemDeErro(err, 'erro inesperado') }, { status: 500 })
  }
}
