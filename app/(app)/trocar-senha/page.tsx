'use client'
import { useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { useRouter } from 'next/navigation'
import { useProfile } from '@/hooks/useProfile'
import { useUnsavedGuard } from '@/hooks/useUnsavedGuard'
import { problemaSenha, SENHA_MINIMA } from '@/lib/senha'

export default function TrocarSenhaPage() {
  const { profile, loading } = useProfile()
  const router = useRouter()
  const [senhaAtual, setSenhaAtual] = useState('')
  const [feito, setFeito] = useState(false)
  const [novaSenha, setNovaSenha] = useState('')
  const [confirmar, setConfirmar] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string|null>(null)
  useUnsavedGuard(!!(senhaAtual || novaSenha || confirmar))

  const obrigatoria = !!profile?.must_change_password

  async function handleSubmit() {
    if (!obrigatoria && !senhaAtual) { setError('Informe a senha atual'); return }
    const problema = problemaSenha(novaSenha)
    if (problema) { setError(problema); return }
    if (novaSenha !== confirmar) { setError('As senhas não coincidem'); return }
    setSaving(true); setError(null)
    const sb = createClient()
    const { data: { session } } = await sb.auth.getSession()
    const token = session?.access_token || ''
    const res = await fetch('/api/trocar-senha', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + token },
      body: JSON.stringify({ novaSenha, senhaAtual: obrigatoria ? undefined : senhaAtual })
    })
    const data = await res.json()
    if (!res.ok) { setError(data.error || 'Erro ao trocar senha'); setSaving(false); return }
    // a troca pode invalidar a sessão atual: entra de novo com a senha nova
    const { error: loginErr } = await sb.auth.signInWithPassword({ email: session!.user.email!, password: novaSenha })
    if (obrigatoria) { window.location.href = loginErr ? '/login' : '/dashboard'; return }
    setFeito(true); setSaving(false); setSenhaAtual(''); setNovaSenha(''); setConfirmar('')
  }

  if (loading) return null

  const L = { display:'block' as const, fontSize:'12px', color:'var(--text-3)', marginBottom:'6px' }

  return (
    <div style={{ minHeight:'100vh', display:'flex', alignItems:'center', justifyContent:'center', background:'var(--bg-1)', padding:'20px' }}>
      <div style={{ width:'100%', maxWidth:'400px' }}>
        <div style={{ textAlign:'center', marginBottom:'32px' }}>
          <div style={{ fontSize:'32px', marginBottom:'12px' }}>🔐</div>
          <h1 style={{ fontSize:'22px', fontWeight:'700', color:'var(--text-1)', marginBottom:'8px' }}>{obrigatoria ? 'Troque sua senha' : 'Trocar senha'}</h1>
          <p style={{ fontSize:'14px', color:'var(--text-3)', lineHeight:'1.5' }}>
            {obrigatoria ? 'Por segurança, defina uma nova senha antes de continuar.' : 'Informe a senha atual e escolha uma nova.'}
          </p>
        </div>

        <div style={{ background:'var(--bg-card)', border:'1px solid var(--border-md)', borderRadius:'16px', padding:'28px' }}>
          {error && (
            <div style={{ marginBottom:'16px', padding:'10px 14px', borderRadius:'8px', background:'var(--empty-dim)', fontSize:'13px', color:'var(--empty)' }}>{error}</div>
          )}
          {feito && (
            <div style={{ marginBottom:'16px', fontSize:'13px', color:'var(--text-1)' }}>Senha alterada.</div>
          )}
          <div style={{ display:'flex', flexDirection:'column', gap:'16px' }}>
            {!obrigatoria && (
              <div>
                <label style={L}>Senha atual</label>
                <input type="password" autoComplete="current-password" value={senhaAtual} onChange={e => setSenhaAtual(e.target.value)} />
              </div>
            )}
<div>
              <label style={L}>Nova senha</label>
              <input
                type="password"
                value={novaSenha}
                onChange={e => setNovaSenha(e.target.value)}
                placeholder={`Mínimo ${SENHA_MINIMA} caracteres`}
                autoComplete="new-password"
              />
            </div>
            <div>
              <label style={L}>Confirmar senha</label>
              <input
                type="password"
                value={confirmar}
                onChange={e => setConfirmar(e.target.value)}
                placeholder="Digite a senha novamente"
                onKeyDown={e => e.key === 'Enter' && handleSubmit()}
              />
            </div>
          </div>
          <button
            onClick={handleSubmit}
            disabled={saving}
            style={{ width:'100%', marginTop:'20px', padding:'12px', background:'var(--brand)', color:'#fff', border:'none', borderRadius:'8px', fontSize:'14px', fontWeight:'600', cursor:saving?'not-allowed':'pointer', opacity:saving?0.7:1 }}>
            {saving ? 'Salvando...' : 'Definir nova senha'}
          </button>
          {!obrigatoria && (
            <button type="button" onClick={() => router.push('/dashboard')} style={{ width:'100%', marginTop:'10px', padding:'10px', background:'transparent', color:'var(--text-3)', border:'none', fontSize:'13px', cursor:'pointer' }}>
              Voltar
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
