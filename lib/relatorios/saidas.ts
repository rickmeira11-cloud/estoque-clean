// Agrupamentos das saídas de estoque por evento e por ministério (abas Eventos e Ministérios).

type ProdutoRef = { name: string } | null
type SaidaEvento = { quantity: number; event: { id: string; name: string; event_date: string | null } | null; product: ProdutoRef }

export type GrupoEvento = { name: string; date: string | null; total: number; produtos: Record<string, number> }

/** Soma as saídas por evento (sem evento → "Sem evento") e por produto dentro do evento; maiores totais primeiro. */
export function agruparSaidasPorEvento(data: SaidaEvento[]): GrupoEvento[] {
  const map: Record<string, GrupoEvento> = {}
  data.forEach(m => {
    const ev = m.event?.name || 'Sem evento'
    const ev_id = m.event?.id || 'none'
    if (!map[ev_id]) map[ev_id] = { name: ev, date: m.event?.event_date || null, total: 0, produtos: {} }
    map[ev_id].total += m.quantity
    const prod = m.product?.name || 'Desconhecido'
    map[ev_id].produtos[prod] = (map[ev_id].produtos[prod] || 0) + m.quantity
  })
  return Object.values(map).sort((a, b) => b.total - a.total)
}

type SaidaMinisterio = { quantity: number; ministry: { id: string; name: string } | null; product: ProdutoRef }

export type GrupoMinisterio = { name: string; total: number; produtos: Record<string, number> }

/** Soma as saídas por ministério (sem ministério → "Sem ministério") e por produto; maiores totais primeiro. */
export function agruparSaidasPorMinisterio(data: SaidaMinisterio[]): GrupoMinisterio[] {
  const map: Record<string, GrupoMinisterio> = {}
  data.forEach(m => {
    const mn = m.ministry?.name || 'Sem ministério'
    const mn_id = m.ministry?.id || 'none'
    if (!map[mn_id]) map[mn_id] = { name: mn, total: 0, produtos: {} }
    map[mn_id].total += m.quantity
    const prod = m.product?.name || 'Desconhecido'
    map[mn_id].produtos[prod] = (map[mn_id].produtos[prod] || 0) + m.quantity
  })
  return Object.values(map).sort((a, b) => b.total - a.total)
}
