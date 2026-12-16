'use client'
import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { INTEGRACOES, statusIntegracao, type IntegracaoRun } from '@/lib/integracoes'

// Painel simples para admins: o calendário e a planilha de membros estão sincronizando?
// Lê só job/status/horário (função integracoes_status), sem erros nem dados pessoais.
export default function Integracoes() {
  const [runs, setRuns] = useState<IntegracaoRun[] | null>(null)
  const [erro, setErro] = useState(false)

  useEffect(() => {
    let alive = true
    createClient().rpc('integracoes_status').then(({ data, error }) => {
      if (!alive) return
      if (error) setErro(true); else setRuns((data || []) as IntegracaoRun[])
    })
    return () => { alive = false }
  }, [])

  if (erro) return null
  if (!runs) return <div className="skeleton" style={{ height: '80px', borderRadius: '12px', marginBottom: '14px' }} />

  return (
    <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: 'var(--radius)', padding: '20px', marginBottom: '14px' }}>
      <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-1)', marginBottom: '10px' }}>Integrações</div>
      {INTEGRACOES.map(i => {
        const s = statusIntegracao(runs.find(r => r?.job === i.job) || null)
        return (
          <div key={i.job} style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '8px 0', borderTop: '1px solid var(--border)' }}>
            <span aria-hidden style={{ width: 10, height: 10, borderRadius: '50%', background: s.ok ? 'var(--ok)' : 'var(--low)', flexShrink: 0 }} />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: '13px', color: 'var(--text-1)' }}>{i.nome} · <b>{s.titulo}</b></div>
              <div style={{ fontSize: '12px', color: 'var(--text-3)' }}>{s.detalhe}</div>
            </div>
          </div>
        )
      })}
    </div>
  )
}
