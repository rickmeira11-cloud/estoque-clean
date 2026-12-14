'use client'
import { useEffect, useRef, useState } from 'react'

type Options = { title: string; message: string; confirmLabel?: string; danger?: boolean; hideCancel?: boolean }
type Request = Options & { resolve: (ok: boolean) => void }

let open: ((r: Request) => void) | null = null

// Substitui o confirm() do navegador: `if (!(await confirmDialog({...}))) return`
export function confirmDialog(options: Options): Promise<boolean> {
  return new Promise(resolve => {
    if (open) open({ ...options, resolve })
    else resolve(false) // sem <ConfirmHost/> montado, nunca executa a ação
  })
}

// Substitui o alert(): aviso informativo, só com o botão OK
export function alertDialog({ title, message }: { title: string; message: string }): Promise<void> {
  return confirmDialog({ title, message, confirmLabel: 'OK', danger: false, hideCancel: true }).then(() => {})
}

export function ConfirmHost() {
  const [req, setReq] = useState<Request | null>(null)
  const box = useRef<HTMLDivElement>(null)

  useEffect(() => {
    open = next => setReq(prev => { prev?.resolve(false); return next })
    return () => { open = null }
  }, [])

  function close(ok: boolean) { req?.resolve(ok); setReq(null) }

  useEffect(() => {
    if (!req) return
    const previous = document.activeElement as HTMLElement | null
    box.current?.querySelector('button')?.focus() // foco no 1º botão: Cancelar (ou OK, no aviso)
    // Captura na window: o Esc não pode chegar ao modal que está por baixo
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); close(false) }
      if (e.key === 'Tab') {
        const [a, b] = Array.from(box.current?.querySelectorAll('button') || [])
        e.preventDefault()
        ;(document.activeElement === a ? b : a)?.focus()
      }
    }
    window.addEventListener('keydown', onKey, true)
    return () => { window.removeEventListener('keydown', onKey, true); previous?.focus() }
  }, [req])

  if (!req) return null
  const button: React.CSSProperties = { padding: '9px 16px', borderRadius: 'var(--radius-sm)', fontSize: '13px', fontWeight: 600, cursor: 'pointer' }

  return (
    <div className="fade-in" onClick={() => close(false)} style={{ position: 'fixed', inset: 0, zIndex: 2000, background: 'var(--overlay)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px' }}>
      <div ref={box} role="alertdialog" aria-modal="true" aria-labelledby="confirm-title" aria-describedby="confirm-message" onClick={e => e.stopPropagation()}
        style={{ width: '100%', maxWidth: '400px', background: 'var(--bg-2)', border: '1px solid var(--border-md)', borderRadius: 'var(--radius)', padding: '20px', boxShadow: '0 20px 50px rgba(0,0,0,0.35)' }}>
        <h2 id="confirm-title" style={{ fontSize: '16px', fontWeight: 600, color: 'var(--text-1)', marginBottom: '8px' }}>{req.title}</h2>
        <p id="confirm-message" style={{ fontSize: '13px', color: 'var(--text-2)', lineHeight: 1.5, whiteSpace: 'pre-line', marginBottom: '18px', overflowWrap: 'anywhere' }}>{req.message}</p>
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', flexWrap: 'wrap' }}>
          {!req.hideCancel && <button type="button" onClick={() => close(false)} style={{ ...button, background: 'transparent', border: '1px solid var(--border-md)', color: 'var(--text-2)' }}>Cancelar</button>}
          <button type="button" onClick={() => close(true)} style={{ ...button, border: '1px solid transparent', color: '#fff', background: req.danger === false ? 'var(--brand)' : '#dc2626' }}>{req.confirmLabel || 'Confirmar'}</button>
        </div>
      </div>
    </div>
  )
}
