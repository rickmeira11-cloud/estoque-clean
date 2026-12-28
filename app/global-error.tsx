'use client'
import { useEffect } from 'react'

// Erro no layout raiz: este arquivo substitui o layout, entao traz o proprio <html>/<body>
// e estilos inline (globals.css nao esta carregado aqui).
export default function GlobalError({ error, unstable_retry }: { error: Error & { digest?: string }; unstable_retry: () => void }) {
  useEffect(() => {
    console.error(error)
  }, [error])

  return (
    <html lang="pt-BR">
      <body style={{ margin: 0, minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#09090b', color: '#fafafa', fontFamily: 'system-ui, Arial, sans-serif' }}>
        <div role="alert" style={{ maxWidth: '420px', textAlign: 'center', padding: '28px' }}>
          <h1 style={{ fontSize: '18px', fontWeight: 600, marginBottom: '10px' }}>Gestão Poiema não conseguiu carregar</h1>
          <p style={{ fontSize: '14px', color: '#a1a1aa', lineHeight: 1.6, marginBottom: '22px' }}>
            Tente de novo. Se continuar, avise o administrador{error.digest ? ` (código ${error.digest})` : ''}.
          </p>
          <button type="button" onClick={() => unstable_retry()}
            style={{ padding: '10px 20px', borderRadius: '8px', border: 'none', background: '#6366f1', color: '#fff', fontSize: '14px', fontWeight: 600, cursor: 'pointer' }}>
            Tentar novamente
          </button>
        </div>
      </body>
    </html>
  )
}
