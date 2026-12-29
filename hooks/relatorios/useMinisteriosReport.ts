import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { agruparSaidasPorMinisterio, type GrupoMinisterio } from '@/lib/relatorios/saidas'

// Estado e leitura da aba Ministérios: saídas vinculadas a ministérios no período (em dias).
export function useMinisteriosReport(churchId: string | undefined, ativa: boolean) {
  const [rows, setRows] = useState<GrupoMinisterio[]>([])
  const [loading, setLoading] = useState(false)
  const [period, setPeriod] = useState('30')

  async function carregar() {
    setLoading(true)
    const sb = createClient()
    const since = new Date()
    since.setDate(since.getDate() - parseInt(period))
    const { data } = await sb
      .from('stock_movements')
      .select('quantity,ministry:ministries(id,name),product:products(name,category)')
      .eq('church_id', churchId!)
      .eq('type', 'out')
      .not('ministry_id', 'is', null)
      .gte('created_at', since.toISOString())
    if (data) setRows(agruparSaidasPorMinisterio(data))
    setLoading(false)
  }

  useEffect(() => { if (churchId && ativa) carregar() }, [churchId, ativa, period])

  return { rows, loading, period, setPeriod }
}
