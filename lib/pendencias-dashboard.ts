// Mapeamento dos itens de pendencias_itens para o que o Dashboard mostra.
// As regras ficam no banco (pendencias_base); aqui so apresentacao.
import type { PendenciaItem } from '@/lib/pendencias'
import { diaLocal, type PendenciaBem } from '@/lib/patrimonio-pendencias'

// Nomes na ordem em que a funcao devolveu
export const nomesDosItens = (itens: PendenciaItem[]): string[] => itens.map(i => i.titulo)

// Ordem alfabetica em pt-BR, feita no cliente (a ordem do banco depende da collation)
export const nomesPtBr = (itens: PendenciaItem[]): string[] =>
  itens.map(i => i.titulo).sort((a, b) => a.localeCompare(b, 'pt-BR'))

// 'YYYY-MM-DD' -> 'DD/MM'
export const diaMes = (iso: string): string => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`

// Cultos sem presenca: "DD/MM · nome", do mais recente para o mais antigo (como o Dashboard sempre mostrou)
export function linhasCulto(itens: PendenciaItem[]): string[] {
  return [...itens]
    .sort((a, b) => (b.data || '').localeCompare(a.data || '') || a.titulo.localeCompare(b.titulo, 'pt-BR'))
    .map(i => `${i.data ? diaMes(i.data) : '--/--'} · ${i.titulo}`)
}

// Bens com manutenção ou devolução vencida (itens de pat_manutencao e pat_devolucao na faixa "vencido").
// Só o nome do bem e há quantos dias: sem responsável. Dias contados pelo dia local do navegador.
export function bensVencidos(itens: PendenciaItem[], agora: Date = new Date()): PendenciaBem[] {
  const hoje = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate()).getTime()
  return itens
    .filter(i => i.faixa === 'vencido' && (i.tipo === 'pat_manutencao' || i.tipo === 'pat_devolucao'))
    .map(i => ({
      bem: i.titulo || '(sem nome)',
      motivo: i.tipo === 'pat_manutencao' ? 'manutencao' as const : 'devolucao' as const,
      // o banco já disse que venceu; nunca mostra "0 dias"
      dias: i.data ? Math.max(1, Math.round((hoje - diaLocal(i.data)) / 86400000)) : 1,
    }))
    .sort((a, b) => b.dias - a.dias || a.bem.localeCompare(b.bem, 'pt-BR'))
}
