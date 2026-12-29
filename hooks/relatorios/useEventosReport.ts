import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { agruparSaidasPorEvento, type GrupoEvento } from '@/lib/relatorios/saidas'

// Estado e leitura da aba Eventos: saídas vinculadas a eventos no período (em dias).
export function useEventosReport(churchId: string | undefined, ativa: boolean) {
  const [rows, setRows] = useState<GrupoEvento[]>([])
  const [loading, setLoading] = useState(false)
  const [period, setPeriod] = useState('30')

  async function carregar() {
    setLoading(true)
    const sb = createClient()
    const since = new Date()
    since.setDate(since.getDate() - parseInt(period))
    const { data } = await sb
      .from('stock_movements')
      .select('quantity,event:events(id,name,event_date),product:products(name,category)')
      .eq('church_id', churchId!)
      .eq('type', 'out')
      .not('event_id', 'is', null)
      .gte('created_at', since.toISOString())
    if (data) setRows(agruparSaidasPorEvento(data))
    setLoading(false)
  }

  useEffect(() => { if (churchId && ativa) carregar() }, [churchId, ativa, period])

  return { rows, loading, period, setPeriod }
}
