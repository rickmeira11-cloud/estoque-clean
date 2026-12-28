'use client'
import { useEffect } from 'react'
import Link from 'next/link'

// Erro de renderizacao em qualquer pagina de (app): o TopNav continua no ar (o layout nao e afetado).
// Nao mostramos error.message ao usuario: pode trazer detalhe tecnico. O digest identifica o erro nos logs da Vercel.
export default function AppError({ error, unstable_retry }: { error: Error & { digest?: string }; unstable_retry: () => void }) {
  useEffect(() => {
    console.error(error)
  }, [error])

  return (
    <div role="alert" style={{ maxWidth: '420px', margin: '60px auto', textAlign: 'center', background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: '16px', padding: '36px 28px' }}>
      <div style={{ fontSize: '34px', marginBottom: '12px' }} aria-hidden>⚠️</div>
      <h1 style={{ fontSize: '17px', fontWeight: 600, color: 'var(--text-1)', marginBottom: '10px' }}>Algo deu errado nesta tela</h1>
      <p style={{ fontSize: '13px', color: 'var(--text-3)', lineHeight: 1.6, marginBottom: '22px' }}>
        Seus dados não foram perdidos. Tente de novo; se continuar, avise o administrador{error.digest ? ` (código ${error.digest})` : ''}.
      </p>
      <div style={{ display: 'flex', gap: '10px', justifyContent: 'center', flexWrap: 'wrap' }}>
        <button type="button" onClick={() => unstable_retry()}
          style={{ padding: '9px 18px', borderRadius: '8px', border: 'none', background: 'var(--brand)', color: '#fff', fontSize: '13px', fontWeight: 600, cursor: 'pointer' }}>
          Tentar novamente
        </button>
        <Link href="/dashboard" style={{ padding: '9px 18px', borderRadius: '8px', border: '1px solid var(--border-md)', color: 'var(--text-2)', fontSize: '13px', fontWeight: 600, textDecoration: 'none' }}>
          Ir ao Dashboard
        </Link>
      </div>
    </div>
  )
}
