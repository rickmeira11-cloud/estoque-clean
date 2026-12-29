import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'

export type AuditoriaRow = {
  id: string
  action: string
  entity: string
  description: string | null
  created_at: string
  user_id: string | null
  user: { name: string | null; email: string | null } | null
}

const TAMANHO_PAGINA = 20

// Estado e leitura da aba Auditoria: registros do período, 20 por página.
export function useAuditoriaReport(churchId: string | undefined, ativa: boolean) {
  const [rows, setRows] = useState<AuditoriaRow[]>([])
  const [loading, setLoading] = useState(false)
  const [page, setPage] = useState(0)
  const [dateFrom, setDateFrom] = useState(() => { const d = new Date(); d.setDate(d.getDate()-30); return d.toISOString().split('T')[0] })
  const [dateTo, setDateTo] = useState(() => new Date().toISOString().split('T')[0])

  async function carregar() {
    setLoading(true)
    const { data } = await createClient().from('audit_log')
      .select('id,action,entity,description,created_at,user_id,user:profiles(name,email)', { count: 'exact' })
      .eq('church_id', churchId!)
      .gte('created_at', dateFrom)
      .lte('created_at', dateTo + 'T23:59:59.999Z')
      .order('created_at', { ascending: false })
      .range(page * TAMANHO_PAGINA, (page + 1) * TAMANHO_PAGINA - 1)
    if (data) setRows(data)
    setLoading(false)
  }

  useEffect(() => { if (churchId && ativa) carregar() }, [churchId, ativa, page, dateFrom, dateTo])

  return { rows, loading, page, setPage, dateFrom, setDateFrom, dateTo, setDateTo, tamanhoPagina: TAMANHO_PAGINA }
}
