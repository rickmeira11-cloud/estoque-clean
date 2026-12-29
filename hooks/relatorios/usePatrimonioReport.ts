import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { rankearManutencoes, resumirPatrimonio, type BemRelatorio, type ItemRankingManutencao, type PendenciaPatrimonio } from '@/lib/relatorios/patrimonio'

export type EmprestimoRow = {
  id: string
  patrimonio_id: string
  responsible_person: string | null
  expected_return_date: string | null
  created_at: string
  patrimonio: { name: string; status: string } | null
}
export type ManutencaoRow = { id: string; date: string; description: string; cost: number | null; patrimonio: { name: string } | null }

// Estado e leitura da aba Patrimônio (somente leitura): bens, empréstimos ativos, manutenções do período e ranking.
export function usePatrimonioReport(churchId: string | undefined, ativa: boolean) {
  const [items, setItems] = useState<BemRelatorio[]>([])
  const [emprestimos, setEmprestimos] = useState<EmprestimoRow[]>([])
  const [manut, setManut] = useState<ManutencaoRow[]>([])
  const [loading, setLoading] = useState(false)
  const [manutPeriod, setManutPeriod] = useState('90')
  const [pend, setPend] = useState<PendenciaPatrimonio>('nf')
  const [ranking, setRanking] = useState<ItemRankingManutencao[]>([])

  async function carregarBens() {
    setLoading(true)
    const sb = createClient()
    const { data: bens } = await sb.from('patrimonio')
      .select('*,ministry:ministries(name)')
      .eq('church_id', churchId!)
      .eq('is_active', true)
      .order('name')
    setItems(bens || [])
    const { data: emps } = await sb.from('patrimonio_movimentacoes')
      .select('id,patrimonio_id,responsible_person,expected_return_date,created_at,patrimonio:patrimonio(name,status)')
      .eq('church_id', churchId!)
      .eq('type', 'emprestimo')
      .order('expected_return_date', { ascending: true })
    setEmprestimos((emps || []).filter(e => e.patrimonio?.status === 'emprestado'))
    setLoading(false)
  }

  async function carregarManutencoes() {
    const since = new Date(); since.setDate(since.getDate() - parseInt(manutPeriod))
    const { data } = await createClient().from('patrimonio_manutencoes')
      .select('id,date,description,cost,patrimonio:patrimonio(name)')
      .eq('church_id', churchId!)
      .gte('date', since.toISOString().split('T')[0])
      .order('date', { ascending: false })
    setManut(data || [])
  }

  // Bens com manutenção recorrente — ranking por quantidade de registros (todo o histórico)
  async function carregarRanking() {
    const { data } = await createClient().from('patrimonio_manutencoes')
      .select('patrimonio_id,patrimonio:patrimonio(name,category)')
      .eq('church_id', churchId!)
    setRanking(rankearManutencoes(data || []))
  }

  useEffect(() => { if (churchId && ativa) carregarBens() }, [churchId, ativa])
  useEffect(() => { if (churchId && ativa) carregarManutencoes() }, [churchId, ativa, manutPeriod])
  useEffect(() => { if (churchId && ativa) carregarRanking() }, [churchId, ativa])

  const custoManut = manut.reduce((s, m) => s + (m.cost || 0), 0)
  return { items, emprestimos, manut, loading, manutPeriod, setManutPeriod, pend, setPend, ranking, custoManut, agregados: resumirPatrimonio(items) }
}
