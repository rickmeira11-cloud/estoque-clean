import Link from 'next/link'

export default function SemPermissaoPage() {
  return (
    <div style={{ maxWidth: '420px', margin: '60px auto', textAlign: 'center', background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: '16px', padding: '36px 28px' }}>
      <div style={{ fontSize: '34px', marginBottom: '12px' }} aria-hidden>🔒</div>
      <h1 style={{ fontSize: '17px', fontWeight: 600, color: 'var(--text-1)', marginBottom: '10px' }}>Você não tem permissão para acessar esta área</h1>
      <p style={{ fontSize: '13px', color: 'var(--text-3)', lineHeight: 1.6, marginBottom: '22px' }}>
        Esta área (dados de membros, ministérios e cadastros) fica restrita a quem administra a igreja. Se você precisa deste acesso, fale com um administrador.
      </p>
      <Link href="/dashboard" style={{ fontSize: '13px', fontWeight: 600, color: 'var(--brand-light)', textDecoration: 'none' }}>Voltar ao Dashboard →</Link>
    </div>
  )
}
