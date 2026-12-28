'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'
import { problemaSenha } from '@/lib/senha'
import AuthCard, { authInput, authButton } from '@/components/AuthCard'

type Estado = 'verificando' | 'pronto' | 'invalido' | 'concluido'

export default function RedefinirSenhaPage() {
  const [estado, setEstado] = useState<Estado>('verificando')
  const [senha, setSenha] = useState('')
  const [confirma, setConfirma] = useState('')
  const [loading, setLoading] = useState(false)
  const [erro, setErro] = useState('')

  // O link do e-mail traz o token na URL (type=recovery); o cliente troca por uma sessão de recuperação.
  // Quem abre a página sem o link, mesmo logado, não vê o formulário: a troca logada exige a senha atual.
  useEffect(() => {
    const veioDoLink = /type=recovery/.test(window.location.hash + window.location.search)
    const sb = createClient()
    const { data: sub } = sb.auth.onAuthStateChange((evento) => {
      if (evento === 'PASSWORD_RECOVERY') setEstado('pronto')
    })
    const t = setTimeout(async () => {
      const { data } = await sb.auth.getSession()
      setEstado(e => e === 'verificando' ? (veioDoLink && data.session ? 'pronto' : 'invalido') : e)
    }, 1500)
    return () => { sub.subscription.unsubscribe(); clearTimeout(t) }
  }, [])

  async function salvar(e: React.FormEvent) {
    e.preventDefault()
    setErro('')
    const p = problemaSenha(senha)
    if (p) { setErro(p); return }
    if (senha !== confirma) { setErro('As senhas não conferem'); return }
    setLoading(true)
    const sb = createClient()
    const { error } = await sb.auth.updateUser({ password: senha })
    if (error) { setErro('Não foi possível salvar. O link pode ter expirado: peça um novo.'); setLoading(false); return }
    await sb.auth.signOut()
    setEstado('concluido')
    setLoading(false)
  }

  return (
    <AuthCard titulo="Nova senha">
      {estado === 'verificando' && <p style={{ textAlign: 'center', color: 'var(--text-2)', fontSize: '14px' }}>Verificando o link...</p>}

      {estado === 'invalido' && (
        <p style={{ textAlign: 'center', color: 'var(--text-2)', fontSize: '14px', lineHeight: 1.5 }}>
          Este link é inválido ou expirou. <Link href="/esqueci-senha" style={{ color: 'var(--brand)' }}>Peça um novo</Link>.
        </p>
      )}

      {estado === 'concluido' && (
        <div style={{ textAlign: 'center' }}>
          <p style={{ color: 'var(--text-2)', fontSize: '14px', margin: '0 0 18px' }}>Senha alterada. Entre com a nova senha.</p>
          <Link href="/login" style={{ ...authButton(false), display: 'block', textDecoration: 'none', boxSizing: 'border-box' }}>Ir para o login</Link>
        </div>
      )}

      {estado === 'pronto' && (
        <form onSubmit={salvar}>
          {erro && <div role="alert" style={{ marginBottom: '14px', fontSize: '13px', color: 'var(--empty)' }}>{erro}</div>}
          <label htmlFor="nova" style={{ display: 'block', fontSize: '13px', color: 'var(--text-2)', marginBottom: '7px', fontWeight: 500 }}>Nova senha</label>
          <input id="nova" type="password" autoComplete="new-password" required value={senha} onChange={e => setSenha(e.target.value)}
            style={{ ...authInput, marginBottom: '16px' }}/>
          <label htmlFor="confirma" style={{ display: 'block', fontSize: '13px', color: 'var(--text-2)', marginBottom: '7px', fontWeight: 500 }}>Repita a senha</label>
          <input id="confirma" type="password" autoComplete="new-password" required value={confirma} onChange={e => setConfirma(e.target.value)}
            style={{ ...authInput, marginBottom: '20px' }}/>
          <button type="submit" disabled={loading} style={authButton(loading)}>{loading ? 'Salvando...' : 'Salvar senha'}</button>
        </form>
      )}
    </AuthCard>
  )
}
