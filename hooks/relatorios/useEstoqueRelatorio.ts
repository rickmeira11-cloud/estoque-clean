import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { derivarEstoque, type Movimento, type MovimentoAnoAnterior, type Produto, type SaldoDeposito } from '@/lib/relatorios/agregados'
import type { ReportTab } from '@/lib/relatorios/abas'

// Dados e filtros compartilhados pelas abas de estoque (Inventário, Movimentações, Críticos, Consumo, Depósitos).
// Carrega a base e as movimentações ao abrir a tela; a variação anual só na aba Movimentações.
export function useEstoqueRelatorio(churchId: string | undefined, tab: ReportTab) {
  const [categories, setCategories] = useState<string[]>([])
  const [locBalanceView, setLocBalanceView] = useState<SaldoDeposito[]>([])
  const [dateFrom, setDateFrom] = useState(() => { const d = new Date(); d.setMonth(d.getMonth() - 3); return d.toISOString().split('T')[0] })
  const [dateTo, setDateTo] = useState(() => new Date().toISOString().split('T')[0])
  const [filterLoc, setFilterLoc] = useState('all')
  const [filterCat, setFilterCat] = useState('all')
  const [locations, setLocations] = useState<{ id: string; name: string }[]>([])
  const [products, setProducts] = useState<Produto[]>([])
  const [movements, setMovements] = useState<Movimento[]>([])
  const [loading, setLoading] = useState(false)
  const [productsByLoc, setProductsByLoc] = useState<Record<string, Set<string>>>({})
  const [yoyMovs, setYoyMovs] = useState<MovimentoAnoAnterior[]>([])

  useEffect(() => { if (churchId) carregarBase() }, [churchId])
  useEffect(() => { if (churchId) carregarMovimentos() }, [churchId, dateFrom, dateTo])
  useEffect(() => { if (churchId && tab === 'movimentacoes') carregarAnoAnterior() }, [churchId, tab, dateFrom, dateTo])
  // A aba Depósitos também lê o saldo por depósito (o resultado hoje não é exibido em lugar nenhum).
  useEffect(() => { if (churchId && tab === 'depositos') carregarSaldos() }, [churchId, tab, filterLoc, filterCat])

  async function carregarBase() {
    const sb = createClient()
    const [{ data: locs }, { data: prods }, { data: balView }, { data: cats }] = await Promise.all([
      sb.from('locations').select('id,name').eq('church_id', churchId!).eq('is_active', true).order('name'),
      sb.from('products').select('*').eq('church_id', churchId!).eq('is_active', true).order('name'),
      sb.from('product_location_balance').select('product_id,location_name,location_quantity').eq('church_id', churchId!),
      sb.from('product_categories').select('name').eq('church_id', churchId!).order('name'),
    ])
    if (locs)    setLocations(locs)
    if (prods)   setProducts(prods)
    if (balView) setLocBalanceView(balView)
    if (cats) setCategories(cats.map(c => c.name))
    // Produtos por depósito
    const { data: movLoc } = await sb.from('stock_movements').select('product_id,location_id').eq('church_id', churchId!).not('location_id', 'is', null)
    if (movLoc && locs) {
      const m: Record<string, Set<string>> = {}
      movLoc.forEach(r => {
        const loc = locs.find(l => l.id === r.location_id)
        if (!loc) return
        if (!m[loc.name]) m[loc.name] = new Set()
        m[loc.name].add(r.product_id)
      })
      setProductsByLoc(m)
    }
  }

  async function carregarSaldos() {
    await createClient()
      .from('product_location_balance')
      .select('product_id,product_name,category,unit,total_quantity,location_id,location_name,location_quantity')
      .eq('church_id', churchId!)
  }

  async function carregarMovimentos() {
    setLoading(true)
    const sb = createClient()
    const [{ data }, { data: locs }] = await Promise.all([
      sb.from('stock_movements')
        .select('id,type,quantity,created_at,note,location_id,product:products(name,category)')
        .eq('church_id', churchId!)
        .gte('created_at', dateFrom)
        .lte('created_at', dateTo + 'T23:59:59')
        .order('created_at', { ascending: false }),
      sb.from('locations').select('id,name').eq('church_id', churchId!),
    ])
    if (data) {
      setMovements(data.map(m => ({ ...m, location: locs?.find(l => l.id === m.location_id) || null })))
    }
    setLoading(false)
  }

  // Variação de movimentação ano a ano — mesmo período (dateFrom-dateTo) do ano anterior
  async function carregarAnoAnterior() {
    const sb = createClient()
    const shiftYear = (d: string, years: number) => {
      const dt = new Date(d + 'T00:00:00'); dt.setFullYear(dt.getFullYear() + years)
      return dt.toISOString().split('T')[0]
    }
    const { data } = await sb.from('stock_movements')
      .select('type,quantity,created_at')
      .eq('church_id', churchId!)
      .gte('created_at', shiftYear(dateFrom, -1))
      .lte('created_at', shiftYear(dateTo, -1) + 'T23:59:59')
    setYoyMovs(data || [])
  }

  const derivado = derivarEstoque({ products, movements, yoyMovs, filterLoc, filterCat, locBalanceView, productsByLoc })
  return { categories, locations, loading, dateFrom, setDateFrom, dateTo, setDateTo, filterLoc, setFilterLoc, filterCat, setFilterCat, ...derivado }
}
