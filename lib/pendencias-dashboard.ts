// Mapeamento dos itens de pendencias_itens para o que o Dashboard mostra.
// As regras ficam no banco (pendencias_base); aqui so apresentacao.
import type { PendenciaItem } from '@/lib/pendencias'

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
