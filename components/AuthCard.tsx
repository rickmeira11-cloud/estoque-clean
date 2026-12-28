import Image from 'next/image'

export const authInput: React.CSSProperties = {
  width: '100%', padding: '11px 14px', background: 'var(--bg-2)', border: '1px solid var(--border-md)',
  borderRadius: '10px', fontSize: '14px', color: 'var(--text-1)', outline: 'none', boxSizing: 'border-box',
  fontFamily: 'var(--font-sans)',
}

export const authButton = (disabled: boolean): React.CSSProperties => ({
  width: '100%', padding: '12px', border: 'none', borderRadius: '10px', color: '#fff',
  background: disabled ? 'rgba(99,102,241,0.5)' : 'linear-gradient(135deg, #4f46e5 0%, #6366f1 100%)',
  fontSize: '14px', fontWeight: 600, cursor: disabled ? 'not-allowed' : 'pointer', fontFamily: 'var(--font-sans)',
})

// Moldura das telas públicas de recuperação de senha (mesmo visual do login)
export default function AuthCard({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <div style={{
      minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px',
      background: 'radial-gradient(ellipse at 60% 0%, var(--brand-dim) 0%, transparent 60%), var(--bg)',
      fontFamily: 'var(--font-sans)',
    }}>
      <div style={{
        width: '100%', maxWidth: '380px', background: 'var(--bg-card)', border: '1px solid var(--border-md)',
        borderRadius: '20px', padding: 'clamp(28px, 8vw, 40px) clamp(20px, 7vw, 36px)',
        boxShadow: '0 24px 64px rgba(0,0,0,0.15)',
      }}>
        <div style={{ textAlign: 'center', marginBottom: '24px' }}>
          <div style={{
            width: '56px', height: '56px', borderRadius: '14px', background: '#111827', border: '1px solid var(--border-md)',
            display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 14px',
          }}>
            <Image src="/logo.png" alt="Poiema" width={34} height={34}
              style={{ objectFit: 'contain', filter: 'brightness(0) invert(1) opacity(0.9)' }}/>
          </div>
          <h1 style={{ margin: 0, fontSize: '20px', fontWeight: 700, color: 'var(--text-1)', letterSpacing: '-0.02em' }}>{titulo}</h1>
        </div>
        {children}
      </div>
    </div>
  )
}
