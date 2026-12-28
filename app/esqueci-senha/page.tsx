'use client'
import { useState } from 'react'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'
import AuthCard, { authInput, authButton } from '@/components/AuthCard'

export default function EsqueciSenhaPage() {
  const [email, setEmail] = useState('')
  const [loading, setLoading] = useState(false)
  const [enviado, setEnviado] = useState(false)
  const [erro, setErro] = useState('')

  async function enviar(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true); setErro('')
    const { error } = await createClient().auth.resetPasswordForEmail(email.trim(), {
      redirectTo: window.location.origin + '/redefinir-senha',
    })
    setLoading(false)
    // Limite de envios: avisa. Qualquer outro caso mostra a mesma resposta, exista o e-mail ou não.
    if (error && error.status === 429) { setErro('Muitas tentativas. Aguarde alguns minutos e tente de novo.'); return }
    setEnviado(true)
  }

  return (
    <AuthCard titulo="Recuperar senha">
      {enviado ? (
        <p style={{ margin: '0 0 20px', fontSize: '14px', color: 'var(--text-2)', lineHeight: 1.5, textAlign: 'center' }}>
          Se este e-mail tiver cadastro, enviamos um link para criar uma nova senha. Confira também a caixa de spam.
        </p>
      ) : (
        <form onSubmit={enviar}>
          <p style={{ margin: '0 0 18px', fontSize: '14px', color: 'var(--text-2)', textAlign: 'center' }}>
            Informe o e-mail da sua conta e enviaremos um link para redefinir a senha.
          </p>
          {erro && <div role="alert" style={{ marginBottom: '14px', fontSize: '13px', color: 'var(--empty)' }}>{erro}</div>}
          <label htmlFor="email" style={{ display: 'block', fontSize: '13px', color: 'var(--text-2)', marginBottom: '7px', fontWeight: 500 }}>E-mail</label>
          <input id="email" type="email" autoComplete="email" required value={email} onChange={e => setEmail(e.target.value)}
            placeholder="seu@email.com" style={{ ...authInput, marginBottom: '20px' }}/>
          <button type="submit" disabled={loading} style={authButton(loading)}>{loading ? 'Enviando...' : 'Enviar link'}</button>
        </form>
      )}
      <div style={{ textAlign: 'center', marginTop: '18px' }}>
        <Link href="/login" style={{ fontSize: '13px', color: 'var(--brand)', padding: '10px 0', display: 'inline-block' }}>Voltar para o login</Link>
      </div>
    </AuthCard>
  )
}
