// Formatação compartilhada pelas abas de Relatórios.
import type { EntradaFornecedor } from '@/lib/fornecedores'

// Formato BR: R$ 1.000,00 (definido em lib/formato-moeda.ts, compartilhado com Patrimônio)
export { fmtBRL } from '@/lib/formato-moeda'

// "2 notas + 3 lançamentos" (ou "—" quando não há nenhum)
export const fornQtd = (g: { notas: number; lancamentos: number }) =>
  [g.notas ? `${g.notas} nota${g.notas > 1 ? 's' : ''}` : '', g.lancamentos ? `${g.lancamentos} lançamento${g.lancamentos > 1 ? 's' : ''}` : ''].filter(Boolean).join(' + ') || '—'

export type CompraFornecedor = EntradaFornecedor & { id: string }
