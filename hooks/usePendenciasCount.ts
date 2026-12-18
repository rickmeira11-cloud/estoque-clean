'use client'
import { useEffect, useState } from 'react'
import { buscarResumo } from '@/lib/pendencias-api'
import { contarMenu, papelVePendencias } from '@/lib/pendencias'

const INTERVALO_MS = 5 * 60 * 1000   // atualiza a cada 5 minutos
const DEBOUNCE_MS = 1000             // ao focar a janela, espera 1 s
const MIN_ENTRE_CARGAS_MS = 60 * 1000 // e não recarrega se a última foi há menos de 1 min

// Número do menu "Pendências" (Vencido + Hoje). Uma chamada à função pendencias_resumo,
// sem realtime. Recebe o perfil já carregado, para não buscar de novo.
export function usePendenciasCount(profile: { church_id: string | null; role: string } | null) {
  const [count, setCount] = useState(0)
  const churchId = profile?.church_id ?? null
  const role = profile?.role ?? null
  const ativo = !!churchId && papelVePendencias(role)

  useEffect(() => {
    if (!ativo || !churchId) return
    let alive = true
    let ultima = 0
    let timer: ReturnType<typeof setTimeout> | null = null

    async function load() {
      ultima = Date.now()
      const { rows, erro } = await buscarResumo(churchId!)
      if (!alive || erro) return
      setCount(contarMenu(rows))
    }

    load()
    const interval = setInterval(load, INTERVALO_MS)
    const onFocus = () => {
      if (timer) clearTimeout(timer)
      timer = setTimeout(() => { if (Date.now() - ultima >= MIN_ENTRE_CARGAS_MS) load() }, DEBOUNCE_MS)
    }
    window.addEventListener('focus', onFocus)

    return () => {
      alive = false
      if (timer) clearTimeout(timer)
      clearInterval(interval)
      window.removeEventListener('focus', onFocus)
    }
  }, [ativo, churchId])

  // Sem acesso (viewer) ou sem igreja: sempre 0, sem chamar o banco
  return ativo ? count : 0
}
