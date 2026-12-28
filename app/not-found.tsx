import Link from 'next/link'

// 404 para qualquer endereco inexistente. O link vai para "/", que leva ao dashboard (com sessao) ou ao login.
export default function NotFound() {
  return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--bg)', padding: '20px' }}>
      <div style={{ maxWidth: '420px', textAlign: 'center', background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: '16px', padding: '36px 28px' }}>
        <div style={{ fontSize: '34px', marginBottom: '12px' }} aria-hidden>🧭</div>
        <h1 style={{ fontSize: '17px', fontWeight: 600, color: 'var(--text-1)', marginBottom: '10px' }}>Página não encontrada</h1>
        <p style={{ fontSize: '13px', color: 'var(--text-3)', lineHeight: 1.6, marginBottom: '22px' }}>
          O endereço não existe ou foi movido.
        </p>
        <Link href="/" style={{ fontSize: '13px', fontWeight: 600, color: 'var(--brand-light)', textDecoration: 'none' }}>Voltar ao início →</Link>
      </div>
    </div>
  )
}
