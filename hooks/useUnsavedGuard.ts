'use client'
import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { confirmDialog } from '@/components/ConfirmDialog'

// Para páginas inteiras de preenchimento (sem modal). Enquanto `dirty`:
//  - recarregar, fechar a aba ou sair por endereço mostra o aviso do navegador (texto fixo, não personalizável);
//  - clicar num link interno (menu, logo) pede confirmação com o mesmo diálogo dos modais.
// O botão Voltar do navegador não pode ser interceptado de forma confiável no App Router.
export function useUnsavedGuard(dirty: boolean) {
  const router = useRouter()

  useEffect(() => {
    if (!dirty) return

    const onBeforeUnload = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = '' }

    const onClick = async (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
      const a = (e.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null
      if (!a || (a.target && a.target !== '_self') || a.hasAttribute('download')) return
      const url = new URL(a.href, window.location.href)
      if (url.origin !== window.location.origin) return // sair do site: o beforeunload cuida
      if (url.pathname === window.location.pathname && url.search === window.location.search) return
      e.preventDefault(); e.stopPropagation()
      const ok = await confirmDialog({ title: 'Alterações não salvas', message: 'Sair desta página sem salvar? O que foi digitado será perdido.', confirmLabel: 'Sair sem salvar' })
      if (ok) router.push(url.pathname + url.search + url.hash)
    }

    window.addEventListener('beforeunload', onBeforeUnload)
    document.addEventListener('click', onClick, true) // captura: roda antes do roteador do Next
    return () => {
      window.removeEventListener('beforeunload', onBeforeUnload)
      document.removeEventListener('click', onClick, true)
    }
  }, [dirty, router])
}
