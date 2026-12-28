'use client'
import { useCallback, useEffect, useRef } from 'react'
import { confirmDialog } from '@/components/ConfirmDialog'

type Options = {
  /** Há algo digitado e não salvo: pede confirmação antes de fechar */
  dirty: boolean
  /** Salvando: bloqueia o fechamento */
  busy?: boolean
  /** Esc só fecha enquanto o modal estiver aberto */
  active?: boolean
  onClose: () => void
}

// Para modais escritos à mão (os de components/ui/Modal já fazem isso sozinhos).
// Use o retorno em fundo, X, Cancelar e Esc: só pergunta quando `dirty` é verdadeiro.
export function useConfirmClose({ dirty, busy = false, active = true, onClose }: Options) {
  const state = useRef({ dirty, busy, onClose })
  state.current = { dirty, busy, onClose }
  const asking = useRef(false)

  const requestClose = useCallback(async () => {
    const { dirty, busy, onClose } = state.current
    if (busy || asking.current) return
    if (dirty) {
      asking.current = true
      const ok = await confirmDialog({ title: 'Alterações não salvas', message: 'Fechar sem salvar? O que foi digitado será perdido.', confirmLabel: 'Descartar' })
      asking.current = false
      if (!ok) return
    }
    onClose()
  }, [])

  useEffect(() => {
    if (!active) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') requestClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [active, requestClose])

  return requestClose
}
