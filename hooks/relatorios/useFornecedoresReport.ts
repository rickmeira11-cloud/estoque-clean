import { useEffect, useMemo, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { agruparPorFornecedor } from '@/lib/fornecedores'
import { buscarComprasFornecedor } from '@/lib/relatorios/compras-fornecedor'
import type { CompraFornecedor } from '@/lib/relatorios/formato'

// Estado e leitura da aba Fornecedores. Fica na página (não no componente da aba) para sobreviver à troca de aba, como antes.
export function useFornecedoresReport(churchId: string | undefined, ativa: boolean, dateFrom: string, dateTo: string) {
  const [rows, setRows] = useState<CompraFornecedor[]>([])
  const [loading, setLoading] = useState(false)
  const [erro, setErro] = useState('')

  async function carregar() {
    setLoading(true); setErro('')
    const r = await buscarComprasFornecedor(createClient(), churchId!, dateFrom, dateTo)
    if (r.error) setErro('Não foi possível carregar os fornecedores: ' + r.error)
    setRows(r.rows)
    setLoading(false)
  }

  useEffect(() => { if (churchId && ativa) carregar() }, [churchId, ativa, dateFrom, dateTo])

  const grupos = useMemo(() => agruparPorFornecedor(rows), [rows])
  const comCnpj = grupos.filter(g => g.comCnpj)
  const semCnpj = grupos.filter(g => !g.comCnpj)
  const total = grupos.reduce((a, g) => a + g.total, 0)
  return { loading, erro, grupos, comCnpj, semCnpj, total }
}
