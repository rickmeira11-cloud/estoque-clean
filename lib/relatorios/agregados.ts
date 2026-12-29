// Números da área Estoque de Relatórios derivados dos produtos e movimentações já carregados:
// filtros por depósito/categoria, itens críticos, séries dos gráficos e variação ano a ano.
import { saldoDoProduto, filtrarMovimentacoes, filtrarProdutos } from '@/lib/estoque-filtros'
import type { Tables } from '@/lib/supabase/database.types'

export type Produto = Tables<'products'>
export type SaldoDeposito = { product_id: string; location_name: string; location_quantity?: number | null }
export type Movimento = {
  id: string; type: string; quantity: number; created_at: string; note: string | null; location_id: string | null
  product: { name: string; category: string | null } | null
  location: { id: string; name: string } | null
}
export type MovimentoAnoAnterior = { type: string; quantity: number; created_at: string }

type Entrada = {
  products: Produto[]
  movements: Movimento[]
  yoyMovs: MovimentoAnoAnterior[]
  filterLoc: string
  filterCat: string
  locBalanceView: SaldoDeposito[]
  productsByLoc: Record<string, Set<string>>
}

export function derivarEstoque({ products, movements, yoyMovs, filterLoc, filterCat, locBalanceView, productsByLoc }: Entrada) {
  // Saldo correto conforme o filtro de depósito
  const getQty = (productId: string): number => saldoDoProduto(productId, filterLoc, products, locBalanceView)

  const filteredMovs = filtrarMovimentacoes(movements, filterLoc, filterCat)
  const filteredProds = filtrarProdutos(products, filterCat, filterLoc, productsByLoc)
  const critical = filteredProds.filter(p => getQty(p.id) <= p.min_stock).sort((a, b) => getQty(a.id) - getQty(b.id))

  // Entradas e saídas por dia (últimos 30 dias com movimento)
  const dayMap: Record<string, { entradas: number; saidas: number }> = {}
  filteredMovs.forEach(m => {
    const d = m.created_at.split('T')[0]
    if (!dayMap[d]) dayMap[d] = { entradas: 0, saidas: 0 }
    if (m.type === 'in')  dayMap[d].entradas += m.quantity
    if (m.type === 'out') dayMap[d].saidas   += m.quantity
  })
  const lineData = Object.entries(dayMap).sort(([a], [b]) => a.localeCompare(b)).slice(-30).map(([date, v]) => ({
    label: new Date(date).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }),
    ...v,
  }))

  // Ranking de produtos (entradas + saídas)
  const prodMap: Record<string, number> = {}
  filteredMovs.forEach(m => {
    if (m.type !== 'in' && m.type !== 'out') return
    const n = m.product?.name || 'Desconhecido'
    prodMap[n] = (prodMap[n] || 0) + m.quantity
  })
  const rankingData = Object.entries(prodMap).sort(([, a], [, b]) => b - a).slice(0, 10).map(([name, total]) => ({
    name: name.length > 18 ? name.slice(0, 16) + '…' : name, total,
  }))

  // Por depósito
  const locMap: Record<string, { entradas: number; saidas: number; total: number }> = {}
  filteredMovs.forEach(m => {
    const loc = m.location?.name || 'Sem depósito'
    if (!locMap[loc]) locMap[loc] = { entradas: 0, saidas: 0, total: 0 }
    if (m.type === 'in')  locMap[loc].entradas += m.quantity
    if (m.type === 'out') locMap[loc].saidas   += m.quantity
    if (m.type === 'in' || m.type === 'out') locMap[loc].total += m.quantity
  })
  const locData = Object.entries(locMap).sort(([, a], [, b]) => b.total - a.total).map(([name, v]) => ({ name: name.length > 14 ? name.slice(0, 12) + '…' : name, ...v }))

  // Variação ano a ano — mesmo período do ano atual vs ano anterior
  const soma = (lista: { type: string; quantity: number }[], tipo: string) => lista.filter(m => m.type === tipo).reduce((s, m) => s + m.quantity, 0)
  const pct = (atual: number, anterior: number) => anterior === 0 ? (atual === 0 ? 0 : null) : ((atual - anterior) / anterior) * 100
  const atualEntradas = soma(filteredMovs, 'in'), atualSaidas = soma(filteredMovs, 'out')
  const anteriorEntradas = soma(yoyMovs, 'in'), anteriorSaidas = soma(yoyMovs, 'out')
  const yoyCompare = { atualEntradas, atualSaidas, anteriorEntradas, anteriorSaidas, pctEntradas: pct(atualEntradas, anteriorEntradas), pctSaidas: pct(atualSaidas, anteriorSaidas) }

  return { getQty, filteredMovs, filteredProds, critical, lineData, prodMap, rankingData, locMap, locData, yoyCompare }
}

export type EstoqueDerivado = ReturnType<typeof derivarEstoque>
