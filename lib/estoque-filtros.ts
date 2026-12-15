// Filtros de estoque por depósito e categoria usados em Relatórios (Inventário, Críticos, Movimentações).
// Extraídos da tela sem mudar a regra, para poderem ser testados.

type ProdutoSaldo = { id: string; quantity?: number | null }
type SaldoDeposito = { product_id: string; location_name: string; location_quantity?: number | null }

/** Saldo do produto: total geral, ou o do depósito escolhido ('all' = sem filtro). Sem linha no depósito = 0. */
export function saldoDoProduto(
  productId: string,
  filterLoc: string,
  products: ProdutoSaldo[],
  saldosPorDeposito: SaldoDeposito[],
): number {
  if (filterLoc === 'all') return products.find(p => p.id === productId)?.quantity || 0
  const row = saldosPorDeposito.find(r => r.product_id === productId && r.location_name === filterLoc)
  return row?.location_quantity || 0
}

/** Movimentações: com depósito escolhido, entram as dele e as sem depósito (location === null). */
export function filtrarMovimentacoes<M extends { location?: { name?: string } | null; product?: { category?: string | null } | null }>(
  movements: M[],
  filterLoc: string,
  filterCat: string,
): M[] {
  return movements.filter(m => {
    const locOk = filterLoc === 'all' || m.location?.name === filterLoc || m.location === null
    const catOk = filterCat === 'all' || m.product?.category === filterCat
    return locOk && catOk
  })
}

/** Produtos: com depósito escolhido, só os que têm saldo naquele depósito (productsByLoc[nome] = ids). */
export function filtrarProdutos<P extends { id: string; category?: string | null }>(
  products: P[],
  filterCat: string,
  filterLoc: string,
  productsByLoc: Record<string, Set<string> | undefined>,
): P[] {
  return products.filter(p =>
    (filterCat === 'all' || p.category === filterCat) &&
    (filterLoc === 'all' || !!productsByLoc[filterLoc]?.has(p.id)),
  )
}
