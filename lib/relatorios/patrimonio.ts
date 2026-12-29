// Agregações da aba Patrimônio dos Relatórios (valores, categorias, ministérios, status e pendências de gestão).
import type { Tables } from '@/lib/supabase/database.types'
import { valorAtual, valorAquisicaoTotal } from '@/lib/patrimonio-calc'
import { semLocalizacao, semNotaFiscal } from '@/lib/patrimonio-pendencias'

export type BemRelatorio = Tables<'patrimonio'> & { ministry: { name: string } | null }

export const PATR_STATUS: { id: string; label: string; color: string; bg: string }[] = [
  { id:'ativo',         label:'Ativo',         color:'var(--ok)',    bg:'var(--ok-dim)' },
  { id:'em_manutencao', label:'Em manutenção', color:'var(--low)',   bg:'var(--low-dim)' },
  { id:'emprestado',    label:'Emprestado',    color:'var(--info)',  bg:'var(--info-dim)' },
  { id:'baixado',       label:'Baixado',       color:'var(--empty)', bg:'var(--empty-dim)' },
]

export type PendenciaPatrimonio = 'nf' | 'ministerio' | 'valor' | 'local'

export type ResumoPatrimonio = ReturnType<typeof resumirPatrimonio>

// Recalculado a cada render (não memoizar): valorAtual depende da data de hoje.
export function resumirPatrimonio(items: BemRelatorio[]) {
  const resumo = {
    total: items.length,
    aquisicao: items.reduce((s, p) => s + valorAquisicaoTotal(p), 0),
    atual: items.reduce((s, p) => s + valorAtual(p), 0),
  }
  const porCategoria = Object.values(items.reduce((acc, p) => {
    const c = p.category || 'Sem categoria'
    if (!acc[c]) acc[c] = { categoria: c, qtd: 0, aquisicao: 0, atual: 0 }
    acc[c].qtd++; acc[c].aquisicao += valorAquisicaoTotal(p); acc[c].atual += valorAtual(p)
    return acc
  }, {} as Record<string, { categoria: string; qtd: number; aquisicao: number; atual: number }>)).sort((a, b) => b.atual - a.atual)
  const porMinisterio = Object.values(items.reduce((acc, p) => {
    const m = p.ministry?.name || 'Sem ministério'
    if (!acc[m]) acc[m] = { ministerio: m, qtd: 0, atual: 0 }
    acc[m].qtd++; acc[m].atual += valorAtual(p)
    return acc
  }, {} as Record<string, { ministerio: string; qtd: number; atual: number }>)).sort((a, b) => b.atual - a.atual)
  const porStatus = PATR_STATUS.map(s => {
    const list = items.filter(p => p.status === s.id)
    return { ...s, qtd: list.length, atual: list.reduce((a, p) => a + valorAtual(p), 0) }
  })
  const top = [...items].sort((a, b) => valorAtual(b) - valorAtual(a)).slice(0, 10)
  const comValor = items.filter(p => p.acquisition_value != null).length
  const pendencias: Record<PendenciaPatrimonio, BemRelatorio[]> = {
    nf:         items.filter(semNotaFiscal),
    ministerio: items.filter(p => !p.ministry_id),
    valor:      items.filter(p => p.acquisition_value == null),
    local:      items.filter(semLocalizacao),
  }
  return { resumo, porCategoria, porMinisterio, porStatus, top, comValor, pendencias }
}

export type ItemRankingManutencao = { name: string; category: string; count: number }

/** Bens com manutenção recorrente: quantidade de registros por bem (todo o histórico), do mais frequente ao menos. */
export function rankearManutencoes(data: { patrimonio_id: string | null; patrimonio: { name: string; category: string | null } | null }[]): ItemRankingManutencao[] {
  const map: Record<string, ItemRankingManutencao> = {}
  data.forEach(m => {
    const key = m.patrimonio_id || 'none'
    if (!map[key]) map[key] = { name: m.patrimonio?.name || 'Bem removido', category: m.patrimonio?.category || 'Sem categoria', count: 0 }
    map[key].count++
  })
  return Object.values(map).sort((a, b) => b.count - a.count)
}
