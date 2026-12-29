import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import type { AvisoManutencao, EmprestimoAberto, Opcao, Patrimonio, Proposta } from '@/lib/patrimonio/tipos'

// Tudo que a lista de Patrimônio lê ao abrir: bens, locais, ministérios, empréstimos em aberto,
// avisos de manutenção e propostas pendentes da planilha. `recarregar` refaz a leitura e devolve os bens.
export function usePatrimonioBase(churchId: string | undefined) {
  const [items, setItems] = useState<Patrimonio[]>([])
  const [locations, setLocations] = useState<Opcao[]>([])
  const [ministries, setMinistries] = useState<Opcao[]>([])
  const [loading, setLoading] = useState(true)
  const [emprestimos, setEmprestimos] = useState<EmprestimoAberto[]>([])
  const [manutAvisos, setManutAvisos] = useState<AvisoManutencao[]>([])
  const [pendingChanges, setPendingChanges] = useState<Proposta[]>([])

  // "Carregando..." só na primeira leitura de cada igreja: ao recarregar depois de salvar, a tela
  // continua montada (ficha e modais abertos não somem).
  useEffect(() => { if (churchId) { setLoading(true); recarregar() } }, [churchId])

  async function recarregar(): Promise<Patrimonio[]> {
    const sb = createClient()
    const [{ data: pats }, { data: locs }, { data: mins }] = await Promise.all([
      sb.from('patrimonio')
        .select('*,ministry:ministries(name),location:locations(name)')
        .eq('church_id', churchId!)
        .eq('is_active', true)
        .order('name'),
      sb.from('locations').select('id,name').eq('church_id', churchId!).eq('is_active', true).order('name'),
      sb.from('ministries').select('id,name').eq('church_id', churchId!).order('name'),
    ])
    if (pats) setItems(pats as Patrimonio[])
    if (locs) setLocations(locs)
    if (mins) setMinistries(mins)

    // Empréstimo em aberto: a movimentação mais recente do bem é um empréstimo
    // (os de ciclos anteriores já foram seguidos de uma devolução)
    const { data: emps } = await sb
      .from('patrimonio_movimentacoes')
      .select('id,patrimonio_id,type,responsible_person,expected_return_date,created_at,patrimonio:patrimonio(name,status)')
      .eq('church_id', churchId!)
      .in('type', ['emprestimo', 'devolucao'])
      .order('created_at', { ascending: false })
    if (emps) {
      const ultimaPorBem = new Map<string, EmprestimoAberto>()
      for (const e of emps as EmprestimoAberto[]) if (!ultimaPorBem.has(e.patrimonio_id)) ultimaPorBem.set(e.patrimonio_id, e)
      setEmprestimos(Array.from(ultimaPorBem.values())
        .filter(e => e.type === 'emprestimo' && e.patrimonio?.status === 'emprestado')
        .sort((a, b) => (a.expected_return_date || '9999').localeCompare(b.expected_return_date || '9999')))
    }

    // Carregar propostas de alteração pendentes (sync planilha)
    const { data: pend } = await sb
      .from('patrimonio_pending_changes')
      .select('*')
      .eq('church_id', churchId!)
      .eq('status', 'pendente')
      .order('created_at', { ascending: false })
    setPendingChanges((pend || []) as Proposta[])

    // Carregar manutenções (mais recente por bem) para o alerta de next_maintenance_date
    const { data: manuts } = await sb
      .from('patrimonio_manutencoes')
      .select('patrimonio_id,date,next_maintenance_date,patrimonio:patrimonio(name,is_active)')
      .eq('church_id', churchId!)
      .order('date', { ascending: false })
    const recentePorBem = new Map<string, AvisoManutencao>()
    for (const m of (manuts || []) as AvisoManutencao[]) {
      if (!recentePorBem.has(m.patrimonio_id)) recentePorBem.set(m.patrimonio_id, m) // desc → 1ª é a mais recente
    }
    setManutAvisos(Array.from(recentePorBem.values()).filter(m => m.next_maintenance_date && m.patrimonio?.is_active))

    setLoading(false)
    return (pats as Patrimonio[]) || []
  }

  return { items, locations, ministries, loading, emprestimos, manutAvisos, pendingChanges, recarregar }
}
