'use client'
// Modal padrão do sistema (criar/editar). Mesmo visual dos modais de Membros/Ministérios:
// fecha no X, clicando fora ou com Esc; não fecha enquanto `busy` (salvando);
// com `dirty` pede confirmação antes de descartar o que foi digitado.
import { useEffect, useRef, type ReactNode } from 'react'
import Card from './Card'
import Button from './Button'
import { confirmDialog } from '@/components/ConfirmDialog'

type Props = {
  title: string
  subtitle?: string
  onClose: () => void
  /** Salvando: bloqueia fechar por X, fora e Esc */
  busy?: boolean
  /** Há alterações não salvas: pede confirmação antes de fechar */
  dirty?: boolean
  maxWidth?: string
  children: ReactNode
  /** Rodapé fixo (botões); sem ele, o conteúdo deve trazer os próprios botões.
   *  Como função, recebe `close`: use no botão Cancelar para passar pela mesma confirmação do X e do Esc */
  footer?: ReactNode | ((close: () => void) => ReactNode)
}

export default function Modal({ title, subtitle, onClose, busy = false, dirty = false, maxWidth, children, footer }: Props) {
  const state = useRef({ busy, dirty, onClose })
  state.current = { busy, dirty, onClose }
  const asking = useRef(false)

  async function requestClose() {
    const { busy, dirty, onClose } = state.current
    if (busy || asking.current) return
    if (dirty) {
      asking.current = true
      const ok = await confirmDialog({ title: 'Alterações não salvas', message: 'Fechar sem salvar? O que foi digitado será perdido.', confirmLabel: 'Descartar' })
      asking.current = false
      if (!ok) return
    }
    onClose()
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') requestClose() }
    window.addEventListener('keydown', onKey)
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = previous }
  }, [])

  return (
    <div className="ui-overlay" style={{ zIndex: 100 }} onMouseDown={e => { if (e.target === e.currentTarget) requestClose() }}>
      <Card className="ui-modal" role="dialog" aria-modal="true" aria-label={title} style={maxWidth ? { maxWidth } : undefined}>
        <div className="ui-modal-head">
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: '16px', fontWeight: 700, color: 'var(--text-1)' }}>{title}</div>
            {subtitle && <div style={{ fontSize: '12px', color: 'var(--text-3)', marginTop: '2px' }}>{subtitle}</div>}
          </div>
          <Button size="sm" icon="close" aria-label="Fechar" onClick={requestClose} disabled={busy} />
        </div>
        <div className="ui-modal-body">{children}</div>
        {footer && <div className="ui-actions ui-modal-foot">{typeof footer === 'function' ? footer(requestClose) : footer}</div>}
      </Card>
    </div>
  )
}
