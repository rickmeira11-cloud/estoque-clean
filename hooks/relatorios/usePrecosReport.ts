import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'

export type PrecoRow = {
  id: string
  unit_cost: number | null
  supplier: string | null
  quantity: number
  created_at: string
  product: { id: string; name: string; category: string | null } | null
}

// Estado e leitura da aba Preços: últimas 200 entradas com valor (de um produto ou de todos) e o total de entradas para o "X de Y".
export function usePrecosReport(churchId: string | undefined, ativa: boolean) {
  const [rows, setRows] = useState<PrecoRow[]>([])
  const [totalEntradas, setTotalEntradas] = useState(0)
  const [loading, setLoading] = useState(false)
  const [produto, setProduto] = useState('all')

  async function carregar() {
    setLoading(true)
    const sb = createClient()
    let q = sb.from('stock_movements')
      .select('id,unit_cost,supplier,quantity,created_at,product:products(id,name,category)')
      .eq('church_id', churchId!)
      .eq('type', 'in')
      .not('unit_cost', 'is', null)
      .order('created_at', { ascending: false })
      .limit(200)
    if (produto !== 'all') q = q.eq('product_id', produto)
    let totalQ = sb.from('stock_movements')
      .select('id', { count: 'exact', head: true })
      .eq('church_id', churchId!)
      .eq('type', 'in')
    if (produto !== 'all') totalQ = totalQ.eq('product_id', produto)
    const [{ data }, { count: total }] = await Promise.all([q, totalQ])
    if (data) setRows(data)
    setTotalEntradas(total || 0)
    setLoading(false)
  }

  useEffect(() => { if (churchId && ativa) carregar() }, [churchId, ativa, produto])

  return { rows, totalEntradas, loading, produto, setProduto }
}
