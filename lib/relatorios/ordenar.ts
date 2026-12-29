// Ordenação das tabelas de Inventário, Movimentações e Críticos (mesma coluna e sentido para as três).
export type SentidoOrdem = 'asc' | 'desc'

/** Sem coluna escolhida, devolve a lista como veio. Números pela diferença; o resto como texto (pt-BR). */
export function ordenarPor<T extends Record<string, unknown>>(data: T[], col: string, dir: SentidoOrdem | string): T[] {
  if (!col) return data
  return [...data].sort((a, b) => {
    const va = a[col] ?? ''
    const vb = b[col] ?? ''
    const cmp = typeof va === 'number' ? va - (vb as number) : String(va).localeCompare(String(vb))
    return dir === 'asc' ? cmp : -cmp
  })
}
