// Formatação compartilhada pelas abas de Relatórios.
import type { EntradaFornecedor } from '@/lib/fornecedores'

// Formato BR: R$ 1.000,00
export function fmtBRL(v: number | null | undefined): string {
  if (v == null || isNaN(v)) return 'R$ 0,00'
  return v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}

// "2 notas + 3 lançamentos" (ou "—" quando não há nenhum)
export const fornQtd = (g: { notas: number; lancamentos: number }) =>
  [g.notas ? `${g.notas} nota${g.notas > 1 ? 's' : ''}` : '', g.lancamentos ? `${g.lancamentos} lançamento${g.lancamentos > 1 ? 's' : ''}` : ''].filter(Boolean).join(' + ') || '—'

export type CompraFornecedor = EntradaFornecedor & { id: string }
