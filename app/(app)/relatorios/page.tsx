'use client'
import { useEffect, useState, useMemo, useRef, Suspense } from 'react'
import { useSearchParams } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { useProfile } from '@/hooks/useProfile'
import { useSyncTheme } from '@/hooks/useSyncTheme'
import { valorAtual, valorAquisicaoTotal } from '@/lib/patrimonio-calc'
import { exportBlocksToExcel, exportBlocksToPDF, todayStamp, type ReportBlock } from '@/lib/report-export'
import dynamic from 'next/dynamic'
const RelatoriosLineChart    = dynamic(() => import('@/components/charts/RelatoriosLineChart'),    { ssr: false })
const RelatoriosBarChart     = dynamic(() => import('@/components/charts/RelatoriosBarChart'),     { ssr: false })
const RelatoriosDepositsChart = dynamic(() => import('@/components/charts/RelatoriosDepositsChart'), { ssr: false })
const IgrejaReports = dynamic(() => import('@/components/relatorios/IgrejaReports'), { ssr: false })
const SistemaReports = dynamic(() => import('@/components/relatorios/SistemaReports'), { ssr: false })

type ReportTab = 'inventario' | 'movimentacoes' | 'criticos' | 'consumo' | 'depositos' | 'auditoria' | 'ministerios' | 'precos' | 'eventos' | 'patrimonio'

const TABS: { id: ReportTab; label: string; icon: string }[] = [
  { id:'inventario',    label:'Inventário',    icon:'M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4' },
  { id:'movimentacoes', label:'Movimentações', icon:'M7 16V4m0 0L3 8m4-4l4 4m6 0v12m0 0l4-4m-4 4l-4-4' },
  { id:'criticos',      label:'Críticos',      icon:'M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z' },
  { id:'consumo',       label:'Consumo',       icon:'M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z' },
  { id:'depositos',     label:'Depósitos',     icon:'M3 9l9-7 9 7v11a2 2 0 01-2 2H5a2 2 0 01-2-2z' },
  { id:'ministerios',   label:'Ministérios',   icon:'M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z' },
  { id:'eventos',       label:'Eventos',       icon:'M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z' },
  { id:'precos',        label:'Preços',        icon:'M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 10v1m0 0c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z' },
  { id:'auditoria',     label:'Auditoria',     icon:'M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z' },
  { id:'patrimonio',    label:'Patrimônio',    icon:'M3 21h18M5 21V10m14 11V10M4 10l8-6 8 6M9 21v-6h6v6' },
]

const COLOR_VARS = ['--brand','--ok','--low','--empty','--brand-light','--ok','--low','--info']


function Icon({ d, size=15 }: { d:string; size?:number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round"><path d={d}/></svg>
}

// ── Patrimônio: helpers replicados de app/(app)/patrimonio/page.tsx (não exportáveis lá) ──
// Formato BR: R$ 1.000,00
function fmtBRL(v: number | null | undefined): string {
  if (v == null || isNaN(v)) return 'R$ 0,00'
  return v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}
// Depreciação (linear por vida útil) importada de lib/patrimonio-calc.ts — mesma fonte da tela.

const PATR_STATUS: { id: string; label: string; color: string; bg: string }[] = [
  { id:'ativo',         label:'Ativo',         color:'var(--ok)',    bg:'var(--ok-dim)' },
  { id:'em_manutencao', label:'Em manutenção', color:'var(--low)',   bg:'var(--low-dim)' },
  { id:'emprestado',    label:'Emprestado',    color:'var(--info)',  bg:'var(--info-dim)' },
  { id:'baixado',       label:'Baixado',       color:'var(--empty)', bg:'var(--empty-dim)' },
]

function RelatoriosPage() {
  const { profile, isAdmin } = useProfile()
  const theme = useSyncTheme()
  // A área vem da URL (?area=), para o menu lateral apontar direto para cada uma
  const area = useSearchParams().get('area')
  const setView = (v: string) => window.history.replaceState(null, '', '?area=' + v)
  const isSuperAdmin = profile?.role === 'super_admin'
  // Área sem permissão (ex.: URL digitada) cai em Estoque
  const view: 'estoque' | 'igreja' | 'sistema' =
    area === 'sistema' && isSuperAdmin ? 'sistema' : area === 'igreja' && isAdmin ? 'igreja' : 'estoque'
  const COLORS = useMemo(() => {
    if (typeof document === 'undefined') return COLOR_VARS.map(() => '')
    const s = getComputedStyle(document.documentElement)
    return COLOR_VARS.map(v => s.getPropertyValue(v).trim())
  }, [theme])
  const [tab,        setTab]        = useState<ReportTab>('inventario')
  const [categories,  setCategories]  = useState<string[]>([])
  const [locBalanceView, setLocBalanceView] = useState<any[]>([])
  const [auditRows,    setAuditRows]    = useState<any[]>([])
  const [minRows,      setMinRows]      = useState<any[]>([])
  const [precosRows,   setPrecosRows]   = useState<any[]>([])
  const [precosTotalEntradas, setPrecosTotalEntradas] = useState(0)
  const [eventosRows,  setEventosRows]  = useState<any[]>([])
  const [eventosLoading,setEventosLoading] = useState(false)
  const [eventosPeriod,setEventosPeriod] = useState('30')
  const [precosLoading,setPrecosLoading] = useState(false)
  const [precosProd,   setPrecosProd]   = useState('all')
  const [minLoading,   setMinLoading]   = useState(false)
  const [minPeriod,    setMinPeriod]    = useState('30')
  const [auditLoading, setAuditLoading] = useState(false)
  const [auditPage,    setAuditPage]    = useState(0)
  const [auditUser,    setAuditUser]    = useState('all')
  const [auditDateFrom,setAuditDateFrom] = useState(() => { const d = new Date(); d.setDate(d.getDate()-30); return d.toISOString().split('T')[0] })
  const [auditDateTo,  setAuditDateTo]  = useState(() => new Date().toISOString().split('T')[0])
  const [dateFrom,   setDateFrom]   = useState(() => { const d=new Date(); d.setMonth(d.getMonth()-3); return d.toISOString().split('T')[0] })
  const [dateTo,     setDateTo]     = useState(() => new Date().toISOString().split('T')[0])
  const [filterLoc,  setFilterLoc]  = useState('all')
  const [filterCat,  setFilterCat]  = useState('all')
  const [locations,  setLocations]  = useState<{id:string,name:string}[]>([])
  const [products,   setProducts]   = useState<any[]>([])
  const [movements,  setMovements]  = useState<any[]>([])
  const [loading,    setLoading]    = useState(false)
  const consumoChartRef = useRef<HTMLDivElement>(null)
  const depositosChartRef = useRef<HTMLDivElement>(null)
  const [sortCol,    setSortCol]    = useState('')
  const [sortDir,    setSortDir]    = useState('asc')
  const [balances,   setBalances]   = useState<any[]>([])
  const [productsByLoc, setProductsByLoc] = useState<Record<string,Set<string>>>({})
  const [patrItems,      setPatrItems]      = useState<any[]>([])
  const [patrEmprestimos, setPatrEmprestimos] = useState<any[]>([])
  const [patrManut,      setPatrManut]      = useState<any[]>([])
  const [patrLoading,    setPatrLoading]    = useState(false)
  const [patrManutPeriod, setPatrManutPeriod] = useState('90')
  const [patrPend,       setPatrPend]       = useState<'nf'|'ministerio'|'valor'|'local'>('nf')
  const [patrManutRanking, setPatrManutRanking] = useState<{ name: string; category: string; count: number }[]>([])
  const [yoyMovs, setYoyMovs] = useState<any[]>([])

  useEffect(() => { if (profile?.church_id) loadBase() }, [profile?.church_id])
  useEffect(() => { if (profile?.church_id) loadMovements() }, [profile?.church_id, dateFrom, dateTo])
  useEffect(() => { if (profile?.church_id && tab === 'movimentacoes') loadYoyMovs() }, [profile?.church_id, tab, dateFrom, dateTo])
  useEffect(() => { if (profile?.church_id && tab === 'depositos') loadBalances() }, [profile?.church_id, tab, filterLoc, filterCat])
  useEffect(() => { if (profile?.church_id && tab === 'auditoria') loadAuditoria() }, [profile?.church_id, tab, auditPage, auditUser, auditDateFrom, auditDateTo])
  useEffect(() => { if (profile?.church_id && tab === 'ministerios') loadMinisterios() }, [profile?.church_id, tab, minPeriod])
  useEffect(() => { if (profile?.church_id && tab === 'precos') loadPrecos() }, [profile?.church_id, tab, precosProd])
  useEffect(() => { if (profile?.church_id && tab === 'eventos') loadEventos() }, [profile?.church_id, tab, eventosPeriod])
  useEffect(() => { if (profile?.church_id && tab === 'patrimonio') loadPatrimonio() }, [profile?.church_id, tab])
  useEffect(() => { if (profile?.church_id && tab === 'patrimonio') loadPatrManut() }, [profile?.church_id, tab, patrManutPeriod])
  useEffect(() => { if (profile?.church_id && tab === 'patrimonio') loadPatrManutRanking() }, [profile?.church_id, tab])

  async function loadBase() {
    const sb = createClient()
    const [{ data: locs }, { data: prods }, { data: balView }, { data: cats }] = await Promise.all([
      sb.from('locations').select('id,name').eq('church_id', profile!.church_id).eq('is_active', true).order('name'),
      sb.from('products').select('*').eq('church_id', profile!.church_id).eq('is_active', true).order('name'),
      sb.from('product_location_balance').select('product_id,location_name,location_quantity').eq('church_id', profile!.church_id),
      sb.from('product_categories').select('name').eq('church_id', profile!.church_id).order('name'),
    ])
    if (locs)    setLocations(locs)
    if (prods)   setProducts(prods)
    if (balView) setLocBalanceView(balView)
    if (cats) setCategories(cats.map((c: any) => c.name))
    // Carregar produtos por deposito
    const { data: movLoc } = await sb.from('stock_movements').select('product_id,location_id').eq('church_id', profile!.church_id).not('location_id', 'is', null)
    if (movLoc && locs) {
      const m: Record<string,Set<string>> = {}
      movLoc.forEach((r: any) => {
        const loc = locs.find((l: any) => l.id === r.location_id)
        if (!loc) return
        if (!m[loc.name]) m[loc.name] = new Set()
        m[loc.name].add(r.product_id)
      })
      setProductsByLoc(m)
    }
  }

  function toggleSort(col) {
    if (sortCol === col) setSortDir(d => d === 'asc' ? 'desc' : 'asc')
    else { setSortCol(col); setSortDir('asc') }
  }

  function sortData(data, col, dir) {
    if (!col) return data
    return [...data].sort((a, b) => {
      const va = a[col] ?? ''
      const vb = b[col] ?? ''
      const cmp = typeof va === 'number' ? va - vb : String(va).localeCompare(String(vb))
      return dir === 'asc' ? cmp : -cmp
    })
  }


  async function loadEventos() {
    setEventosLoading(true)
    const sb = createClient()
    const since = new Date()
    since.setDate(since.getDate() - parseInt(eventosPeriod))
    const { data } = await sb
      .from('stock_movements')
      .select('quantity,event:events(id,name,event_date),product:products(name,category)')
      .eq('church_id', profile!.church_id)
      .eq('type', 'out')
      .not('event_id', 'is', null)
      .gte('created_at', since.toISOString())
    if (data) {
      const map: Record<string, { name:string; date:string|null; total:number; produtos: Record<string,number> }> = {}
      data.forEach((m: any) => {
        const ev = m.event?.name || 'Sem evento'
        const ev_id = m.event?.id || 'none'
        if (!map[ev_id]) map[ev_id] = { name: ev, date: m.event?.event_date || null, total: 0, produtos: {} }
        map[ev_id].total += m.quantity
        const prod = m.product?.name || 'Desconhecido'
        map[ev_id].produtos[prod] = (map[ev_id].produtos[prod] || 0) + m.quantity
      })
      setEventosRows(Object.values(map).sort((a,b) => b.total - a.total))
    }
    setEventosLoading(false)
  }

  async function loadPrecos() {
    setPrecosLoading(true)
    const sb = createClient()
    let q = sb.from('stock_movements')
      .select('id,unit_cost,supplier,quantity,created_at,product:products(id,name,category)')
      .eq('church_id', profile!.church_id)
      .eq('type', 'in')
      .not('unit_cost', 'is', null)
      .order('created_at', { ascending: false })
      .limit(200)
    if (precosProd !== 'all') q = q.eq('product_id', precosProd)
    let totalQ = sb.from('stock_movements')
      .select('id', { count: 'exact', head: true })
      .eq('church_id', profile!.church_id)
      .eq('type', 'in')
    if (precosProd !== 'all') totalQ = totalQ.eq('product_id', precosProd)
    const [{ data }, { count: totalEntradas }] = await Promise.all([q, totalQ])
    if (data) setPrecosRows(data)
    setPrecosTotalEntradas(totalEntradas || 0)
    setPrecosLoading(false)
  }

  async function loadMinisterios() {
    setMinLoading(true)
    const sb = createClient()
    const since = new Date()
    since.setDate(since.getDate() - parseInt(minPeriod))
    const { data } = await sb
      .from('stock_movements')
      .select('quantity,ministry:ministries(id,name),product:products(name,category)')
      .eq('church_id', profile!.church_id)
      .eq('type', 'out')
      .not('ministry_id', 'is', null)
      .gte('created_at', since.toISOString())
    console.log('[Ministerios] data:', data?.length, 'error from query above')
    if (data) {
      const map: Record<string, { name:string; total:number; produtos: Record<string,number> }> = {}
      data.forEach((m: any) => {
        const mn = m.ministry?.name || 'Sem ministério'
        const mn_id = m.ministry?.id || 'none'
        if (!map[mn_id]) map[mn_id] = { name: mn, total: 0, produtos: {} }
        map[mn_id].total += m.quantity
        const prod = m.product?.name || 'Desconhecido'
        map[mn_id].produtos[prod] = (map[mn_id].produtos[prod] || 0) + m.quantity
      })
      setMinRows(Object.values(map).sort((a,b) => b.total - a.total))
    }
    setMinLoading(false)
  }

  async function loadAuditoria() {
    setAuditLoading(true)
    const sb = createClient()
    const pageSize = 20
    let q = sb.from('audit_log')
      .select('id,action,entity,description,created_at,user_id,user:profiles(name,email)', { count: 'exact' })
      .eq('church_id', profile!.church_id)
      .gte('created_at', auditDateFrom)
      .lte('created_at', auditDateTo + 'T23:59:59.999Z')
      .order('created_at', { ascending: false })
      .range(auditPage * pageSize, (auditPage + 1) * pageSize - 1)
    if (auditUser !== 'all') q = q.eq('user_id', auditUser)
    const { data } = await q
    if (data) setAuditRows(data)
    setAuditLoading(false)
  }

  async function loadBalances() {
    const { data } = await createClient()
      .from('product_location_balance')
      .select('product_id,product_name,category,unit,total_quantity,location_id,location_name,location_quantity')
      .eq('church_id', profile!.church_id)
    if (!data) return
    let result = (data as any[])
      .sort((a, b) => a.location_name.localeCompare(b.location_name) || a.product_name.localeCompare(b.product_name))
    if (filterCat !== 'all') result = result.filter((b: any) => b.category === filterCat)
    if (filterLoc !== 'all') result = result.filter((b: any) => b.location_name === filterLoc)
    setBalances(result)
  }

  async function loadMovements() {
    setLoading(true)
    const sb = createClient()
    const [{ data }, { data: locs }] = await Promise.all([
      sb.from('stock_movements')
        .select('id,type,quantity,created_at,note,location_id,product:products(name,category)')
        .eq('church_id', profile!.church_id)
        .gte('created_at', dateFrom)
        .lte('created_at', dateTo + 'T23:59:59')
        .order('created_at', { ascending: false }),
      sb.from('locations').select('id,name').eq('church_id', profile!.church_id),
    ])
    if (data) {
      const withLoc = data.map((m: any) => ({
        ...m,
        location: locs?.find((l: any) => l.id === m.location_id) || null
      }))
      setMovements(withLoc)
    }
    setLoading(false)
  }


  // Helper — retorna saldo correto conforme filtro de deposito
  function getQty(productId: string): number {
    if (filterLoc === 'all') {
      return products.find(p => p.id === productId)?.quantity || 0
    }
    const row = locBalanceView.find((r: any) => r.product_id === productId && r.location_name === filterLoc)
    return row?.location_quantity || 0
  }

  // ── filtros aplicados ──────────────────────────────────────────
  const filteredMovs = movements.filter(m => {
    const locOk  = filterLoc === 'all' || m.location?.name === filterLoc || m.location === null
    const catOk  = filterCat === 'all' || m.product?.category === filterCat
    return locOk && catOk
  })
  const filteredProds = products.filter(p =>
    (filterCat === 'all' || p.category === filterCat) &&
    (filterLoc === 'all' || productsByLoc[filterLoc]?.has(p.id))
  )
  // categorias carregadas da tabela product_categories
  const critical   = filteredProds.filter(p => getQty(p.id) <= p.min_stock).sort((a:any,b:any) => getQty(a.id) - getQty(b.id))

  // ── dados para gráficos ────────────────────────────────────────
  // Consumo por dia
  const dayMap: Record<string,{entradas:number;saidas:number}> = {}
  filteredMovs.forEach(m => {
    const d = m.created_at.split('T')[0]
    if (!dayMap[d]) dayMap[d] = { entradas:0, saidas:0 }
    if (m.type === 'in')  dayMap[d].entradas += m.quantity
    if (m.type === 'out') dayMap[d].saidas   += m.quantity
  })
  const lineData = Object.entries(dayMap).sort(([a],[b])=>a.localeCompare(b)).slice(-30).map(([date,v])=>({
    label: new Date(date).toLocaleDateString('pt-BR',{day:'2-digit',month:'2-digit'}),
    ...v
  }))

  // Ranking produtos
  const prodMap: Record<string,number> = {}
  filteredMovs.forEach(m => {
    if (m.type !== 'in' && m.type !== 'out') return
    const n = m.product?.name || 'Desconhecido'
    prodMap[n] = (prodMap[n]||0) + m.quantity
  })
  const rankingData = Object.entries(prodMap).sort(([,a],[,b])=>b-a).slice(0,10).map(([name,total])=>({
    name: name.length>18 ? name.slice(0,16)+'…' : name, total
  }))

  // Por depósito
  const locMap: Record<string,{entradas:number;saidas:number;total:number}> = {}
  filteredMovs.forEach(m => {
    const loc = m.location?.name || 'Sem depósito'
    if (!locMap[loc]) locMap[loc] = { entradas:0, saidas:0, total:0 }
    if (m.type==='in')  locMap[loc].entradas += m.quantity
    if (m.type==='out') locMap[loc].saidas   += m.quantity
    if (m.type === 'in' || m.type === 'out') locMap[loc].total += m.quantity
  })
  const locData = Object.entries(locMap).sort(([,a],[,b])=>b.total-a.total).map(([name,v])=>({ name: name.length>14?name.slice(0,12)+'…':name, ...v }))

  // ── Patrimônio: carregamento (somente leitura) ──
  async function loadPatrimonio() {
    setPatrLoading(true)
    const sb = createClient()
    const { data: bens } = await sb.from('patrimonio')
      .select('*,ministry:ministries(name)')
      .eq('church_id', profile!.church_id)
      .eq('is_active', true)
      .order('name')
    setPatrItems(bens || [])
    const { data: emps } = await sb.from('patrimonio_movimentacoes')
      .select('id,patrimonio_id,responsible_person,expected_return_date,created_at,patrimonio:patrimonio(name,status)')
      .eq('church_id', profile!.church_id)
      .eq('type', 'emprestimo')
      .order('expected_return_date', { ascending: true })
    setPatrEmprestimos((emps || []).filter((e: any) => e.patrimonio?.status === 'emprestado'))
    setPatrLoading(false)
  }

  async function loadPatrManut() {
    const sb = createClient()
    const since = new Date(); since.setDate(since.getDate() - parseInt(patrManutPeriod))
    const { data } = await sb.from('patrimonio_manutencoes')
      .select('id,date,description,cost,patrimonio:patrimonio(name)')
      .eq('church_id', profile!.church_id)
      .gte('date', since.toISOString().split('T')[0])
      .order('date', { ascending: false })
    setPatrManut(data || [])
  }

  // 7. Bens com manutenção recorrente — ranking por quantidade de registros (todo o histórico)
  async function loadPatrManutRanking() {
    const sb = createClient()
    const { data } = await sb.from('patrimonio_manutencoes')
      .select('patrimonio_id,patrimonio:patrimonio(name,category)')
      .eq('church_id', profile!.church_id)
    const map: Record<string, { name: string; category: string; count: number }> = {}
    ;(data || []).forEach((m: any) => {
      const key = m.patrimonio_id || 'none'
      if (!map[key]) map[key] = { name: m.patrimonio?.name || 'Bem removido', category: m.patrimonio?.category || 'Sem categoria', count: 0 }
      map[key].count++
    })
    setPatrManutRanking(Object.values(map).sort((a, b) => b.count - a.count))
  }

  // 8. Variação de movimentação ano a ano — mesmo período (dateFrom-dateTo) do ano atual vs ano anterior
  async function loadYoyMovs() {
    const sb = createClient()
    const shiftYear = (d: string, years: number) => {
      const dt = new Date(d + 'T00:00:00'); dt.setFullYear(dt.getFullYear() + years)
      return dt.toISOString().split('T')[0]
    }
    const { data } = await sb.from('stock_movements')
      .select('type,quantity,created_at')
      .eq('church_id', profile!.church_id)
      .gte('created_at', shiftYear(dateFrom, -1))
      .lte('created_at', shiftYear(dateTo, -1) + 'T23:59:59')
    setYoyMovs(data || [])
  }

  // ── Patrimônio: agregações derivadas ──
  const patrResumo = {
    total: patrItems.length,
    aquisicao: patrItems.reduce((s, p) => s + valorAquisicaoTotal(p), 0),
    atual: patrItems.reduce((s, p) => s + valorAtual(p), 0),
  }
  const patrPorCategoria = Object.values(patrItems.reduce((acc: any, p: any) => {
    const c = p.category || 'Sem categoria'
    if (!acc[c]) acc[c] = { categoria: c, qtd: 0, aquisicao: 0, atual: 0 }
    acc[c].qtd++; acc[c].aquisicao += valorAquisicaoTotal(p); acc[c].atual += valorAtual(p)
    return acc
  }, {})).sort((a: any, b: any) => b.atual - a.atual)
  const patrPorMinisterio = Object.values(patrItems.reduce((acc: any, p: any) => {
    const m = p.ministry?.name || 'Sem ministério'
    if (!acc[m]) acc[m] = { ministerio: m, qtd: 0, atual: 0 }
    acc[m].qtd++; acc[m].atual += valorAtual(p)
    return acc
  }, {})).sort((a: any, b: any) => b.atual - a.atual)
  const patrPorStatus = PATR_STATUS.map(s => {
    const list = patrItems.filter((p: any) => p.status === s.id)
    return { ...s, qtd: list.length, atual: list.reduce((a, p) => a + valorAtual(p), 0) }
  })
  const patrTop = [...patrItems].sort((a, b) => valorAtual(b) - valorAtual(a)).slice(0, 10)
  const patrCustoManut = patrManut.reduce((s, m: any) => s + (m.cost || 0), 0)
  const yoyCompare = (() => {
    const atualEntradas = filteredMovs.filter(m => m.type === 'in').reduce((s: number, m: any) => s + m.quantity, 0)
    const atualSaidas = filteredMovs.filter(m => m.type === 'out').reduce((s: number, m: any) => s + m.quantity, 0)
    const anteriorEntradas = yoyMovs.filter((m: any) => m.type === 'in').reduce((s: number, m: any) => s + m.quantity, 0)
    const anteriorSaidas = yoyMovs.filter((m: any) => m.type === 'out').reduce((s: number, m: any) => s + m.quantity, 0)
    const pct = (atual: number, anterior: number) => anterior === 0 ? (atual === 0 ? 0 : null) : ((atual - anterior) / anterior) * 100
    return { atualEntradas, atualSaidas, anteriorEntradas, anteriorSaidas, pctEntradas: pct(atualEntradas, anteriorEntradas), pctSaidas: pct(atualSaidas, anteriorSaidas) }
  })()
  const patrComValor = patrItems.filter((p: any) => p.acquisition_value != null).length
  const patrPendencias = {
    nf:         patrItems.filter((p: any) => !p.nfe_key && !p.nfe_file_url),
    ministerio: patrItems.filter((p: any) => !p.ministry_id),
    valor:      patrItems.filter((p: any) => p.acquisition_value == null),
    local:      patrItems.filter((p: any) => !p.physical_location),
  }

  async function exportPatrimonioExcel() {
    const { utils, writeFile } = await import('xlsx')
    const wb = utils.book_new()
    const addSheet = (name: string, rows: any[]) => {
      const ws = utils.json_to_sheet(rows.length ? rows : [{}])
      ws['!cols'] = Object.keys(rows[0] || {}).map(k => ({ wch: Math.max(k.length, 14) }))
      utils.book_append_sheet(wb, ws, name)
    }
    addSheet('Resumo', [
      { Indicador: 'Total de bens', Valor: patrResumo.total },
      { Indicador: 'Valor de aquisição', Valor: fmtBRL(patrResumo.aquisicao) },
      { Indicador: 'Valor atual', Valor: fmtBRL(patrResumo.atual) },
      { Indicador: 'Depreciação acumulada', Valor: fmtBRL(patrResumo.aquisicao - patrResumo.atual) },
    ])
    addSheet('Por categoria', patrPorCategoria.map((c: any) => ({ Categoria: c.categoria, 'Qtd bens': c.qtd, 'Valor aquisição': fmtBRL(c.aquisicao), 'Valor atual': fmtBRL(c.atual) })))
    addSheet('Por ministério', patrPorMinisterio.map((m: any) => ({ Ministério: m.ministerio, 'Qtd bens': m.qtd, 'Valor atual': fmtBRL(m.atual) })))
    addSheet('Por status', patrPorStatus.map((s: any) => ({ Status: s.label, Qtd: s.qtd, 'Valor atual': fmtBRL(s.atual) })))
    addSheet('Pendências', [
      { Pendência: 'Sem nota fiscal', Qtd: patrPendencias.nf.length },
      { Pendência: 'Sem ministério', Qtd: patrPendencias.ministerio.length },
      { Pendência: 'Sem valor de aquisição', Qtd: patrPendencias.valor.length },
      { Pendência: 'Sem localização física', Qtd: patrPendencias.local.length },
    ])
    writeFile(wb, 'patrimonio-' + new Date().toISOString().split('T')[0] + '.xlsx')
  }

  async function exportPatrimonioPDF() {
    const { default: jsPDF } = await import('jspdf')
    const { default: autoTable } = await import('jspdf-autotable')
    const doc = new jsPDF({ orientation: 'landscape', format: 'a4' })
    const church = profile?.church?.name || 'Poiema'
    const today = new Date().toLocaleDateString('pt-BR', { day: '2-digit', month: 'long', year: 'numeric' })
    doc.setFillColor(17, 17, 19); doc.rect(0, 0, 297, 30, 'F')
    doc.setTextColor(250, 250, 250); doc.setFontSize(16); doc.setFont('helvetica', 'bold')
    doc.text('Poiema · Relatório de Patrimônio', 14, 12)
    doc.setFontSize(10); doc.setFont('helvetica', 'normal'); doc.setTextColor(161, 161, 170)
    doc.text(church + ' · Gerado em ' + today, 14, 20)
    doc.text('Bens: ' + patrResumo.total + '  ·  Aquisição: ' + fmtBRL(patrResumo.aquisicao) + '  ·  Atual: ' + fmtBRL(patrResumo.atual) + '  ·  Depreciação: ' + fmtBRL(patrResumo.aquisicao - patrResumo.atual), 14, 26)
    let y = 36
    const section = (title: string, head: string[], body: any[][]) => {
      doc.setFontSize(11); doc.setTextColor(30, 30, 34); doc.setFont('helvetica', 'bold')
      doc.text(title, 14, y)
      autoTable(doc, {
        head: [head], body, startY: y + 2,
        styles: { fontSize: 8, cellPadding: 3 },
        headStyles: { fillColor: [99, 102, 241], textColor: [255, 255, 255], fontStyle: 'bold' },
        alternateRowStyles: { fillColor: [248, 248, 250] },
      })
      y = (doc as any).lastAutoTable.finalY + 10
    }
    section('Bens por categoria', ['Categoria', 'Qtd', 'Valor aquisição', 'Valor atual'], patrPorCategoria.map((c: any) => [c.categoria, c.qtd, fmtBRL(c.aquisicao), fmtBRL(c.atual)]))
    section('Bens por ministério', ['Ministério', 'Qtd', 'Valor atual'], patrPorMinisterio.map((m: any) => [m.ministerio, m.qtd, fmtBRL(m.atual)]))
    section('Bens por status', ['Status', 'Qtd', 'Valor atual'], patrPorStatus.map((s: any) => [s.label, s.qtd, fmtBRL(s.atual)]))
    section('Pendências de gestão', ['Pendência', 'Qtd'], [
      ['Sem nota fiscal', patrPendencias.nf.length],
      ['Sem ministério', patrPendencias.ministerio.length],
      ['Sem valor de aquisição', patrPendencias.valor.length],
      ['Sem localização física', patrPendencias.local.length],
    ])
    doc.save('patrimonio-' + new Date().toISOString().split('T')[0] + '.pdf')
  }

  // ── exportações ────────────────────────────────────────────────
  async function exportExcel() {
    if (tab === 'patrimonio') { await exportPatrimonioExcel(); return }
    const { utils, writeFile } = await import('xlsx')
    let rows: any[] = []; let sheet = ''

    if (tab === 'inventario') {
      sheet = 'Inventário'
      rows = filteredProds.map(p => ({
        'Produto':p.name, 'Categoria':p.category||'—', 'Quantidade':getQty(p.id),
        'Mínimo':p.min_stock, 'Status':getQty(p.id)===0?'Zerado':getQty(p.id)<=p.min_stock?'Baixo':'OK',
        'Unidade':p.unit||'un', 'Tipo':p.type==='perishable'?'Perecível':'Não perecível',
        'Validade':p.expiration_date?new Date(p.expiration_date).toLocaleDateString('pt-BR'):'—',
        'Último preço': p.last_purchase_value ? 'R$ ' + Number(p.last_purchase_value).toFixed(2) : '—',
        'Valor total': p.last_purchase_value ? 'R$ ' + (getQty(p.id) * Number(p.last_purchase_value)).toFixed(2) : '—',
      }))
    } else if (tab === 'criticos') {
      sheet = 'Críticos'
      rows = critical.map(p => ({
        'Produto':p.name, 'Categoria':p.category||'—',
        'Quantidade atual':getQty(p.id), 'Mínimo':p.min_stock,
        'Diferença':getQty(p.id)-p.min_stock, 'Status':getQty(p.id)===0?'Zerado':'Baixo',
      }))
    } else if (tab === 'depositos') {
      sheet = 'Depósitos'
      rows = Object.entries(locMap).map(([loc,d]) => ({
        'Depósito':loc, 'Entradas':d.entradas, 'Saídas':d.saidas, 'Total':d.total,
      }))
    } else if (tab === 'consumo') {
      sheet = 'Ranking'
      rows = Object.entries(prodMap).sort(([,a],[,b])=>b-a).map(([nome,qtd],i) => ({
        'Posição':i+1, 'Produto':nome, 'Total movimentado':qtd,
      }))
    } else if (tab === 'ministerios') {
      sheet = 'Ministérios'
      rows = minRows.flatMap((m: any) =>
        Object.entries(m.produtos).map(([prod, qty]) => ({
          'Ministério': m.name,
          'Produto': prod,
          'Total consumido': qty,
        }))
      )
    } else if (tab === 'eventos') {
      sheet = 'Eventos'
      rows = eventosRows.flatMap((ev: any) =>
        Object.entries(ev.produtos).map(([prod, qty]) => ({
          'Evento': ev.name,
          'Data': ev.date ? new Date(ev.date + 'T12:00:00').toLocaleDateString('pt-BR') : '—',
          'Produto': prod,
          'Total consumido': qty,
        }))
      )
    } else if (tab === 'precos') {
      sheet = 'Preços'
      rows = precosRows.map((r: any) => ({
        'Data': new Date(r.created_at).toLocaleDateString('pt-BR'),
        'Produto': r.product?.name || '—',
        'Fornecedor': r.supplier || '—',
        'Quantidade': r.quantity,
        'Valor unitário': 'R$ ' + Number(r.unit_cost).toFixed(2),
        'Total': 'R$ ' + (r.quantity * Number(r.unit_cost)).toFixed(2),
      }))
    } else if (tab === 'auditoria') {
      sheet = 'Auditoria'
      rows = auditRows.map((a: any) => ({
        'Data': new Date(a.created_at).toLocaleString('pt-BR'),
        'Ação': a.action,
        'Entidade': a.entity,
        'Descrição': a.description || '—',
      }))
    } else {
      sheet = 'Movimentações'
      rows = filteredMovs.map(m => ({
        'Data':new Date(m.created_at).toLocaleString('pt-BR'),
        'Produto':m.product?.name||'—', 'Categoria':m.product?.category||'—',
        'Tipo':m.type==='in'?'Entrada':m.type==='out'?'Saída':'Ajuste',
        'Quantidade':m.quantity, 'Depósito':m.location?.name||'—', 'Observação':m.note||'—',
      }))
    }

    const ws = utils.json_to_sheet(rows)
    const wb = utils.book_new()
    utils.book_append_sheet(wb, ws, sheet)
    ws['!cols'] = Object.keys(rows[0]||{}).map(k=>({wch:Math.max(k.length,14)}))
    writeFile(wb, `${sheet.toLowerCase()}-${dateFrom}-${dateTo}.xlsx`)
  }

  async function exportPDF() {
    if (tab === 'patrimonio') { await exportPatrimonioPDF(); return }
    const { default: jsPDF } = await import('jspdf')
    const { default: autoTable } = await import('jspdf-autotable')
    const doc = new jsPDF({ orientation:'landscape', format:'a4' })
    const church = profile?.church?.name || 'Poiema'
    const today  = new Date().toLocaleDateString('pt-BR',{day:'2-digit',month:'long',year:'numeric'})
    const tabLabel = TABS.find(t=>t.id===tab)?.label||''

    doc.setFillColor(17,17,19); doc.rect(0,0,297,30,'F')
    doc.setTextColor(250,250,250); doc.setFontSize(16); doc.setFont('helvetica','bold')
    doc.text('Gestão Poiema Bnu', 14, 12)
    doc.setFontSize(10); doc.setFont('helvetica','normal'); doc.setTextColor(161,161,170)
    doc.text(`${tabLabel} · ${church} · ${dateFrom} a ${dateTo}`, 14, 20)
    doc.text(`Gerado em ${today}`, 14, 26)

    let head: string[][] = []; let body: any[][] = []

    if (tab === 'inventario') {
      head = [['Produto','Categoria','Qtd','Mínimo','Status','Unidade']]
      body = filteredProds.map(p=>[p.name,p.category||'—',getQty(p.id),p.min_stock,getQty(p.id)===0?'Zerado':getQty(p.id)<=p.min_stock?'Baixo':'OK',p.unit||'un'])
    } else if (tab === 'criticos') {
      head = [['Produto','Categoria','Qtd atual','Mínimo','Diferença','Status']]
      body = critical.map(p=>[p.name,p.category||'—',getQty(p.id),p.min_stock,getQty(p.id)-p.min_stock,getQty(p.id)===0?'Zerado':'Baixo'])
    } else if (tab === 'depositos') {
      head = [['Depósito','Entradas','Saídas','Total']]
      body = Object.entries(locMap).sort(([,a],[,b])=>b.total-a.total).map(([loc,d])=>[loc,d.entradas,d.saidas,d.total])
    } else if (tab === 'consumo') {
      head = [['#','Produto','Total movimentado']]
      body = Object.entries(prodMap).sort(([,a],[,b])=>b-a).map(([nome,qtd],i)=>[i+1,nome,qtd])
    } else if (tab === 'ministerios') {
      head = [['Ministério','Produto','Total consumido']]
      body = minRows.flatMap((m: any) =>
        Object.entries(m.produtos).map(([prod, qty]) => [m.name, prod, qty])
      )
    } else if (tab === 'eventos') {
      head = [['Evento','Data','Produto','Total consumido']]
      body = eventosRows.flatMap((ev: any) =>
        Object.entries(ev.produtos).map(([prod, qty]) => [ev.name, ev.date ? new Date(ev.date + 'T12:00:00').toLocaleDateString('pt-BR') : '—', prod, qty])
      )
    } else if (tab === 'precos') {
      head = [['Data','Produto','Fornecedor','Qtd','Valor unit.','Total']]
      body = precosRows.map((r: any) => [
        new Date(r.created_at).toLocaleDateString('pt-BR'), r.product?.name || '—', r.supplier || '—',
        r.quantity, 'R$ ' + Number(r.unit_cost).toFixed(2), 'R$ ' + (r.quantity * Number(r.unit_cost)).toFixed(2),
      ])
    } else if (tab === 'auditoria') {
      head = [['Data','Ação','Entidade','Descrição']]
      body = auditRows.map((a: any) => [
        new Date(a.created_at).toLocaleString('pt-BR'),
        a.action, a.entity, a.description || '—'
      ])
    } else {
      head = [['Data','Produto','Tipo','Qtd','Depósito','Obs.']]
      body = filteredMovs.map(m=>[new Date(m.created_at).toLocaleString('pt-BR'),m.product?.name||'—',m.type==='in'?'Entrada':m.type==='out'?'Saída':'Ajuste',m.quantity,m.location?.name||'—',m.note||'—'])
    }

    autoTable(doc, {
      head, body, startY: 34,
      styles: { fontSize:9, cellPadding:4 },
      headStyles: { fillColor:[99,102,241], textColor:[255,255,255], fontStyle:'bold' },
      alternateRowStyles: { fillColor:[248,248,250] },
    })

    const pages = (doc as any).internal.getNumberOfPages()
    for (let i=1; i<=pages; i++) {
      doc.setPage(i); doc.setFontSize(8); doc.setTextColor(161,161,170)
      doc.text(`Página ${i} de ${pages}`, 14, doc.internal.pageSize.height-8)
      doc.text(church, doc.internal.pageSize.width-14, doc.internal.pageSize.height-8, {align:'right'})
    }
    doc.save(`${tabLabel.toLowerCase()}-${dateFrom}-${dateTo}.pdf`)
  }

  // ── Exportar relatório completo da aba Estoque (todos os blocos, um arquivo só) ──
  const [exportingAll, setExportingAll] = useState(false)
  async function buildEstoqueBlocks(): Promise<ReportBlock[]> {
    const sb = createClient()
    const church_id = profile!.church_id

    const [{ data: minData }, { data: evData }, { data: precosData }, { data: auditData }, { data: patrData }] = await Promise.all([
      sb.from('stock_movements').select('quantity,ministry:ministries(id,name),product:products(name,category)')
        .eq('church_id', church_id).eq('type', 'out').not('ministry_id', 'is', null)
        .gte('created_at', (() => { const d = new Date(); d.setDate(d.getDate() - parseInt(minPeriod)); return d.toISOString() })()),
      sb.from('stock_movements').select('quantity,event:events(id,name,event_date),product:products(name,category)')
        .eq('church_id', church_id).eq('type', 'out').not('event_id', 'is', null)
        .gte('created_at', (() => { const d = new Date(); d.setDate(d.getDate() - parseInt(eventosPeriod)); return d.toISOString() })()),
      sb.from('stock_movements').select('id,unit_cost,supplier,quantity,created_at,product:products(id,name,category)')
        .eq('church_id', church_id).eq('type', 'in').not('unit_cost', 'is', null).order('created_at', { ascending: false }).limit(200),
      sb.from('audit_log').select('id,action,entity,description,created_at,user:profiles(name,email)')
        .eq('church_id', church_id).gte('created_at', auditDateFrom).lte('created_at', auditDateTo + 'T23:59:59.999Z').order('created_at', { ascending: false }).limit(500),
      sb.from('patrimonio').select('*,ministry:ministries(name)').eq('church_id', church_id).eq('is_active', true),
    ])

    const minMap: Record<string, { name: string; produtos: Record<string, number> }> = {}
    ;(minData || []).forEach((m: any) => {
      const key = m.ministry?.id || 'none'
      if (!minMap[key]) minMap[key] = { name: m.ministry?.name || 'Sem ministério', produtos: {} }
      const prod = m.product?.name || 'Desconhecido'
      minMap[key].produtos[prod] = (minMap[key].produtos[prod] || 0) + m.quantity
    })

    const evMap: Record<string, { name: string; date: string | null; produtos: Record<string, number> }> = {}
    ;(evData || []).forEach((m: any) => {
      const key = m.event?.id || 'none'
      if (!evMap[key]) evMap[key] = { name: m.event?.name || 'Sem evento', date: m.event?.event_date || null, produtos: {} }
      const prod = m.product?.name || 'Desconhecido'
      evMap[key].produtos[prod] = (evMap[key].produtos[prod] || 0) + m.quantity
    })

    const patrItemsFresh = patrData || []
    const patrPorCategoriaFresh = Object.values(patrItemsFresh.reduce((acc: any, p: any) => {
      const c = p.category || 'Sem categoria'
      if (!acc[c]) acc[c] = { categoria: c, qtd: 0, atual: 0 }
      acc[c].qtd++; acc[c].atual += valorAtual(p)
      return acc
    }, {} as Record<string, any>))

    const blocks: ReportBlock[] = [
      {
        title: 'Inventário',
        columns: [{ key: 'name', label: 'Produto' }, { key: 'category', label: 'Categoria' }, { key: 'qty', label: 'Quantidade' }, { key: 'min', label: 'Mínimo' }, { key: 'status', label: 'Status' }],
        rows: filteredProds.map(p => ({ name: p.name, category: p.category || '—', qty: getQty(p.id), min: p.min_stock, status: getQty(p.id) === 0 ? 'Zerado' : getQty(p.id) <= p.min_stock ? 'Baixo' : 'OK' })),
      },
      {
        title: 'Críticos',
        columns: [{ key: 'name', label: 'Produto' }, { key: 'category', label: 'Categoria' }, { key: 'qty', label: 'Qtd atual' }, { key: 'min', label: 'Mínimo' }],
        rows: critical.map(p => ({ name: p.name, category: p.category || '—', qty: getQty(p.id), min: p.min_stock })),
      },
      {
        title: 'Movimentações',
        columns: [{ key: 'date', label: 'Data' }, { key: 'name', label: 'Produto' }, { key: 'type', label: 'Tipo' }, { key: 'qty', label: 'Qtd' }, { key: 'loc', label: 'Depósito' }],
        rows: filteredMovs.map((m: any) => ({ date: new Date(m.created_at).toLocaleDateString('pt-BR'), name: m.product?.name || '—', type: m.type === 'in' ? 'Entrada' : m.type === 'out' ? 'Saída' : 'Ajuste', qty: m.quantity, loc: m.location?.name || '—' })),
      },
      {
        title: 'Depósitos',
        columns: [{ key: 'loc', label: 'Depósito' }, { key: 'entradas', label: 'Entradas' }, { key: 'saidas', label: 'Saídas' }, { key: 'total', label: 'Total' }],
        rows: Object.entries(locMap).map(([loc, d]) => ({ loc, entradas: d.entradas, saidas: d.saidas, total: d.total })),
        chartElement: tab === 'depositos' ? depositosChartRef.current : null,
      },
      {
        title: 'Consumo',
        columns: [{ key: 'name', label: 'Produto' }, { key: 'qty', label: 'Total movimentado' }],
        rows: Object.entries(prodMap).sort(([, a], [, b]) => b - a).map(([name, qty]) => ({ name, qty })),
        chartElement: tab === 'consumo' ? consumoChartRef.current : null,
      },
      {
        title: 'Ministérios',
        columns: [{ key: 'ministry', label: 'Ministério' }, { key: 'product', label: 'Produto' }, { key: 'qty', label: 'Total consumido' }],
        rows: Object.values(minMap).flatMap(m => Object.entries(m.produtos).map(([product, qty]) => ({ ministry: m.name, product, qty }))),
      },
      {
        title: 'Eventos',
        columns: [{ key: 'event', label: 'Evento' }, { key: 'date', label: 'Data' }, { key: 'product', label: 'Produto' }, { key: 'qty', label: 'Total consumido' }],
        rows: Object.values(evMap).flatMap(ev => Object.entries(ev.produtos).map(([product, qty]) => ({ event: ev.name, date: ev.date ? new Date(ev.date + 'T12:00:00').toLocaleDateString('pt-BR') : '—', product, qty }))),
      },
      {
        title: 'Preços',
        columns: [{ key: 'date', label: 'Data' }, { key: 'name', label: 'Produto' }, { key: 'supplier', label: 'Fornecedor' }, { key: 'qty', label: 'Qtd' }, { key: 'unit', label: 'Valor unit.' }],
        rows: (precosData || []).map((r: any) => ({ date: new Date(r.created_at).toLocaleDateString('pt-BR'), name: r.product?.name || '—', supplier: r.supplier || '—', qty: r.quantity, unit: 'R$ ' + Number(r.unit_cost).toFixed(2) })),
      },
      {
        title: 'Auditoria',
        columns: [{ key: 'date', label: 'Data' }, { key: 'action', label: 'Ação' }, { key: 'entity', label: 'Entidade' }, { key: 'desc', label: 'Descrição' }],
        rows: (auditData || []).map((a: any) => ({ date: new Date(a.created_at).toLocaleString('pt-BR'), action: a.action, entity: a.entity, desc: a.description || '—' })),
      },
      {
        title: 'Patrimônio por categoria',
        columns: [{ key: 'categoria', label: 'Categoria' }, { key: 'qtd', label: 'Qtd' }, { key: 'atual', label: 'Valor atual' }],
        rows: patrPorCategoriaFresh.map((c: any) => ({ categoria: c.categoria, qtd: c.qtd, atual: fmtBRL(c.atual) })),
      },
      {
        title: 'Bens com manutenção recorrente',
        columns: [{ key: 'name', label: 'Bem' }, { key: 'category', label: 'Categoria' }, { key: 'count', label: 'Manutenções' }],
        rows: patrManutRanking,
      },
      {
        title: 'Variação de movimentação ano a ano',
        columns: [{ key: 'tipo', label: 'Tipo' }, { key: 'atual', label: 'Período atual' }, { key: 'anterior', label: 'Ano anterior' }, { key: 'variacao', label: 'Variação' }],
        rows: [
          { tipo: 'Entradas', atual: yoyCompare.atualEntradas, anterior: yoyCompare.anteriorEntradas, variacao: yoyCompare.pctEntradas == null ? '—' : `${yoyCompare.pctEntradas >= 0 ? '+' : ''}${yoyCompare.pctEntradas.toFixed(0)}%` },
          { tipo: 'Saídas', atual: yoyCompare.atualSaidas, anterior: yoyCompare.anteriorSaidas, variacao: yoyCompare.pctSaidas == null ? '—' : `${yoyCompare.pctSaidas >= 0 ? '+' : ''}${yoyCompare.pctSaidas.toFixed(0)}%` },
        ],
      },
    ]
    return blocks
  }

  async function exportEstoqueCompletoExcel() {
    setExportingAll(true)
    try {
      const blocks = await buildEstoqueBlocks()
      await exportBlocksToExcel(blocks, `relatorio-estoque-completo-${todayStamp()}.xlsx`)
    } finally { setExportingAll(false) }
  }
  async function exportEstoqueCompletoPDF() {
    setExportingAll(true)
    try {
      const blocks = await buildEstoqueBlocks()
      await exportBlocksToPDF(blocks, { filename: `relatorio-estoque-completo-${todayStamp()}.pdf`, reportTitle: 'Relatório completo — Estoque', churchName: profile?.church?.name || 'Poiema', period: `${dateFrom} a ${dateTo}` })
    } finally { setExportingAll(false) }
  }

  const L = { display:'block' as const, fontSize:'11px', color:'var(--text-3)', marginBottom:'5px' }
  const count = tab==='patrimonio'?patrItems.length:tab==='inventario'?filteredProds.length:tab==='criticos'?critical.length:tab==='depositos'?Object.keys(locMap).length:filteredMovs.length

  // Padrão visual Dashboard
  const panelStyle: React.CSSProperties = { background:'var(--bg-card)', border:'1px solid var(--border)', borderRadius:'var(--radius)', padding:'20px', display:'flex', flexDirection:'column' }
  const panelHeader: React.CSSProperties = { display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:'14px' }
  const panelTitle: React.CSSProperties = { fontSize:'13px', fontWeight:'600', color:'var(--text-1)' }


  function SortTh({ label, col, style = {} }: { label: string; col: string; style?: any }) {
    const active = sortCol === col
    return (
      <th onClick={() => toggleSort(col)} style={{ padding:'10px 14px', textAlign:'left', fontSize:'11px', color: active ? 'var(--brand-light)' : 'var(--text-3)', fontWeight:'500', textTransform:'uppercase', letterSpacing:'0.04em', cursor:'pointer', userSelect:'none', whiteSpace:'nowrap', ...style }}>
        {label}{active ? (sortDir === 'asc' ? ' ↑' : ' ↓') : ''}
      </th>
    )
  }

  return (
    <div style={{ maxWidth:'1100px' }}>
      {/* Header */}
      <div style={{ marginBottom:'24px', display:'flex', justifyContent:'space-between', alignItems:'flex-start', flexWrap:'wrap', gap:'12px' }}>
        <div>
          <h1 style={{ fontSize:'22px', fontWeight:'600' }}>Relatórios</h1>
          <p style={{ fontSize:'13px', color:'var(--text-3)', marginTop:'4px' }}>{view === 'estoque' ? 'Analise e exporte dados do estoque' : view === 'igreja' ? 'Relatórios da igreja: membros, ministérios, grupos e eventos' : 'Uso do próprio sistema — visível apenas para super_admin'}</p>
        </div>
        <div style={{ display:'flex', gap:'10px', alignItems:'center', flexWrap:'wrap' }}>
          {view === 'estoque' && (
            <div style={{ display:'flex', gap:'8px' }}>
              <button onClick={exportEstoqueCompletoExcel} disabled={exportingAll} style={{ padding:'8px 16px', borderRadius:'var(--radius-sm)', background:'var(--bg-card)', border:'1px solid var(--border)', color:'var(--text-2)', fontSize:'13px', cursor: exportingAll ? 'not-allowed' : 'pointer', opacity: exportingAll ? 0.6 : 1 }}>
                {exportingAll ? 'Gerando...' : 'Exportar relatório completo (Excel)'}
              </button>
              <button onClick={exportEstoqueCompletoPDF} disabled={exportingAll} style={{ padding:'8px 16px', borderRadius:'var(--radius-sm)', background:'var(--bg-card)', border:'1px solid var(--border)', color:'var(--text-2)', fontSize:'13px', cursor: exportingAll ? 'not-allowed' : 'pointer', opacity: exportingAll ? 0.6 : 1 }}>
                {exportingAll ? 'Gerando...' : 'Exportar relatório completo (PDF)'}
              </button>
            </div>
          )}
          {isAdmin && (
            <div style={{ display:'flex', gap:'4px', background:'var(--bg-card)', border:'1px solid var(--border)', borderRadius:'var(--radius-sm)', padding:'3px' }}>
              {(['estoque','igreja', ...(isSuperAdmin ? ['sistema'] as const : [])] as const).map(v => (
                <button key={v} onClick={() => setView(v)} style={{
                  padding:'7px 16px', borderRadius:'6px', cursor:'pointer', fontSize:'13px', fontWeight:'500',
                  background: view===v ? 'var(--brand)' : 'transparent',
                  color: view===v ? '#fff' : 'var(--text-2)', border:'none',
                }}>{v === 'estoque' ? 'Estoque' : v === 'igreja' ? 'Igreja' : 'Sistema'}</button>
              ))}
            </div>
          )}
        </div>
      </div>

      {view === 'sistema' && isSuperAdmin ? (
        <SistemaReports />
      ) : view === 'igreja' && isAdmin ? (
        <IgrejaReports />
      ) : (
      <>
      {/* Tabs */}
      <div className='report-tabs' style={{ display:'flex', gap:'6px', marginBottom:'20px', flexWrap:'wrap' }}>
        {TABS.map(t => (
          <button key={t.id} onClick={() => setTab(t.id)} style={{
            display:'flex', alignItems:'center', gap:'6px',
            padding:'8px 14px', borderRadius:'var(--radius-sm)', cursor:'pointer',
            background: tab===t.id ? 'var(--brand)' : 'var(--bg-card)',
            color: tab===t.id ? '#fff' : 'var(--text-2)',
            border: tab===t.id ? '1px solid var(--brand)' : '1px solid var(--border)',
            fontSize:'13px', fontWeight: tab===t.id ? '500' : '400', transition:'all 0.15s',
          }}>
            <Icon d={t.icon} size={13}/>
            {t.label}
          </button>
        ))}
      </div>

      {/* Filtros — só aparece nas abas que têm filtros externos */}
      {(tab==='inventario'||tab==='movimentacoes'||tab==='criticos'||tab==='consumo'||tab==='depositos') && (
        <div style={{ background:'var(--bg-card)', border:'1px solid var(--border)', borderRadius:'var(--radius)', padding:'16px', marginBottom:'16px' }}>
          <div className='report-filters' style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit, minmax(160px, 1fr))', gap:'10px', alignItems:'flex-end' }}>
            {(tab==='movimentacoes'||tab==='consumo'||tab==='depositos') && (
              <>
                <div><label style={L}>De</label><input type="date" value={dateFrom} onChange={e=>setDateFrom(e.target.value)}/></div>
                <div><label style={L}>Até</label><input type="date" value={dateTo} onChange={e=>setDateTo(e.target.value)}/></div>
              </>
            )}
            <div><label style={L}>Categoria</label>
              <select value={filterCat} onChange={e=>setFilterCat(e.target.value)}>
                <option value="all">Todas as categorias</option>
                {categories.map(c=><option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            <div><label style={L}>Depósito</label>
              <select value={filterLoc} onChange={e=>setFilterLoc(e.target.value)}>
                <option value="all">Todos os depósitos</option>
                {locations.map(l=><option key={l.id} value={l.name}>{l.name}</option>)}
              </select>
            </div>
            <div style={{ display:'flex', flexDirection:'column', justifyContent:'flex-end' }}>
              <label style={L}>&nbsp;</label>
              <div style={{ fontSize:'12px', color:'var(--text-3)', padding:'10px 0' }}>{count} registro(s)</div>
            </div>
          </div>
        </div>
      )}

      {/* Botões exportar */}
      <div style={{ display:'flex', gap:'10px', marginBottom:'20px' }}>
        <button onClick={exportExcel} disabled={count===0} style={{ display:'flex', alignItems:'center', gap:'8px', padding:'9px 18px', background:'#1a6e3c', color:'#fff', border:'none', borderRadius:'var(--radius-sm)', fontSize:'13px', fontWeight:'500', cursor:count===0?'not-allowed':'pointer', opacity:count===0?0.5:1, transition:'all 0.15s' }}
          onMouseEnter={e=>count>0&&(e.currentTarget.style.background='#1d7d44')}
          onMouseLeave={e=>(e.currentTarget.style.background='#1a6e3c')}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>
          Exportar Excel
        </button>
        <button onClick={exportPDF} disabled={count===0} style={{ display:'flex', alignItems:'center', gap:'8px', padding:'9px 18px', background:'#b91c1c', color:'#fff', border:'none', borderRadius:'var(--radius-sm)', fontSize:'13px', fontWeight:'500', cursor:count===0?'not-allowed':'pointer', opacity:count===0?0.5:1, transition:'all 0.15s' }}
          onMouseEnter={e=>count>0&&(e.currentTarget.style.background='#c41e1e')}
          onMouseLeave={e=>(e.currentTarget.style.background='#b91c1c')}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>
          Exportar PDF
        </button>
      </div>

      {loading ? (
        <div style={{ display:'flex', flexDirection:'column', gap:'10px' }}>
          {[1,2,3].map(i=><div key={i} className="skeleton" style={{ height:'48px', borderRadius:'8px' }}/>)}
        </div>
      ) : (
        <>
          {/* ── TAB: INVENTÁRIO ── */}
          {tab==='inventario' && (
            <div style={{ ...panelStyle, padding:0, overflow:'hidden' }}>
              <div style={{ ...panelHeader, padding:'16px 20px', borderBottom:'1px solid var(--border)', marginBottom:0 }}>
                <span style={panelTitle}>Inventário completo — {filteredProds.length} produto(s)</span>
              </div>
              <div style={{ overflowX:'auto' }}>
                <table style={{ width:'100%', borderCollapse:'collapse' }}>
                  <thead>
                    <tr style={{ borderBottom:'1px solid var(--border)' }}>
                      {([{l:'Produto',c:'name'},{l:'Categoria',c:'category'},{l:'Qtd',c:'quantity'},{l:'Mínimo',c:'min_stock'},{l:'Status',c:''},{l:'Unidade',c:'unit'},{l:'Tipo',c:'type'},{l:'Último preço',c:'last_purchase_value'},{l:'Valor total',c:''}]).map(({l,c:col})=>(
                        <th key={l} onClick={col?()=>toggleSort(col):undefined} style={{ padding:'10px 14px', textAlign:'left', fontSize:'11px', color:sortCol===col&&col?'var(--brand-light)':'var(--text-3)', fontWeight:'500', textTransform:'uppercase', letterSpacing:'0.04em', whiteSpace:'nowrap', cursor:col?'pointer':'default' }}>{l}{col&&sortCol===col?(sortDir==='asc'?' ↑':' ↓'):''}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {sortData(filteredProds, sortCol, sortDir).map((p:any) => {
                      const s = getQty(p.id)===0?'empty':getQty(p.id)<=p.min_stock?'low':'ok'
                      const sc = {ok:{l:'OK',c:'var(--ok)',b:'var(--ok-dim)'},low:{l:'Baixo',c:'var(--low)',b:'var(--low-dim)'},empty:{l:'Zerado',c:'var(--empty)',b:'var(--empty-dim)'}}[s]
                      return (
                        <tr key={p.id} style={{ borderBottom:'1px solid var(--border)' }}
                          onMouseEnter={e=>(e.currentTarget.style.background='var(--bg-3)')}
                          onMouseLeave={e=>(e.currentTarget.style.background='transparent')}>
                          <td style={{ padding:'10px 14px', fontSize:'13px', fontWeight:'500', color:'var(--text-1)' }}>{p.name}</td>
                          <td style={{ padding:'10px 14px', fontSize:'12px', color:'var(--text-2)' }}>{p.category||'—'}</td>
                          <td style={{ padding:'10px 14px', fontSize:'15px', fontWeight:'700', color:sc.c, fontFamily:'var(--font-mono)' }}>{getQty(p.id)}</td>
                          <td style={{ padding:'10px 14px', fontSize:'12px', color:'var(--text-3)' }}>{p.min_stock}</td>
                          <td style={{ padding:'10px 14px' }}><span style={{ fontSize:'11px', fontWeight:'500', padding:'3px 10px', borderRadius:'99px', background:sc.b, color:sc.c }}>{sc.l}</span></td>
                          <td style={{ padding:'10px 14px', fontSize:'12px', color:'var(--text-3)' }}>{p.unit||'un'}</td>
                          <td style={{ padding:'10px 14px', fontSize:'12px', color:'var(--text-3)' }}>{p.type==='perishable'?'Perecível':'Não perecível'}</td>
                          <td style={{ padding:'10px 14px', fontSize:'12px', color:'var(--text-2)', fontFamily:'var(--font-mono)' }}>{p.last_purchase_value?`R$ ${Number(p.last_purchase_value).toFixed(2)}`:'—'}</td>
                          <td style={{ padding:'10px 14px', fontSize:'12px', fontWeight:'600', color:'var(--text-2)', fontFamily:'var(--font-mono)' }}>{p.last_purchase_value ? `R$ ${(getQty(p.id) * Number(p.last_purchase_value)).toFixed(2)}` : '—'}</td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* ── TAB: MOVIMENTAÇÕES ── */}
          {tab==='movimentacoes' && (
            <div style={{ ...panelStyle, padding:0, overflow:'hidden' }}>
              <div style={{ ...panelHeader, padding:'16px 20px', borderBottom:'1px solid var(--border)', marginBottom:0 }}>
                <span style={panelTitle}>Movimentações — {filteredMovs.length} registro(s)</span>
                <div style={{ display:'flex', gap:'16px', fontSize:'12px' }}>
                  <span style={{ color:'var(--ok)' }}>↑ {filteredMovs.filter(m=>m.type==='in').reduce((a:number,m:any)=>a+m.quantity,0)} entradas</span>
                  <span style={{ color:'var(--empty)' }}>↓ {filteredMovs.filter(m=>m.type==='out').reduce((a:number,m:any)=>a+m.quantity,0)} saídas</span>
                </div>
              </div>
              <div style={{ overflowX:'auto' }}>
                <table style={{ width:'100%', borderCollapse:'collapse' }}>
                  <thead>
                    <tr style={{ borderBottom:'1px solid var(--border)' }}>
                      {['Data','Produto','Categoria','Tipo','Qtd','Depósito','Observação'].map(h=>(
                        <th key={h} style={{ padding:'10px 14px', textAlign:'left', fontSize:'11px', color:'var(--text-3)', fontWeight:'500', textTransform:'uppercase', letterSpacing:'0.04em', whiteSpace:'nowrap' }}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {sortData(filteredMovs, sortCol, sortDir).map((m:any) => {
                      const tc = {in:{l:'Entrada',c:'var(--ok)',b:'var(--ok-dim)'},out:{l:'Saída',c:'var(--empty)',b:'var(--empty-dim)'},adjustment:{l:'Ajuste',c:'var(--info)',b:'var(--info-dim)'}}[m.type as string]||{l:'—',c:'var(--text-2)',b:'transparent'}
                      return (
                        <tr key={m.id} style={{ borderBottom:'1px solid var(--border)' }}
                          onMouseEnter={e=>(e.currentTarget.style.background='var(--bg-3)')}
                          onMouseLeave={e=>(e.currentTarget.style.background='transparent')}>
                          <td style={{ padding:'10px 14px', fontSize:'12px', color:'var(--text-3)', fontFamily:'var(--font-mono)', whiteSpace:'nowrap' }}>{new Date(m.created_at).toLocaleString('pt-BR',{day:'2-digit',month:'2-digit',year:'2-digit',hour:'2-digit',minute:'2-digit'})}</td>
                          <td style={{ padding:'10px 14px', fontSize:'13px', fontWeight:'500', color:'var(--text-1)' }}>{m.product?.name||'—'}</td>
                          <td style={{ padding:'10px 14px', fontSize:'12px', color:'var(--text-2)' }}>{m.product?.category||'—'}</td>
                          <td style={{ padding:'10px 14px' }}><span style={{ fontSize:'11px', fontWeight:'500', padding:'3px 10px', borderRadius:'99px', background:tc.b, color:tc.c }}>{tc.l}</span></td>
                          <td style={{ padding:'10px 14px', fontSize:'14px', fontWeight:'700', color:tc.c, fontFamily:'var(--font-mono)' }}>{m.type==='in'?'+':m.type==='out'?'-':''}{m.quantity}</td>
                          <td style={{ padding:'10px 14px', fontSize:'12px', color:'var(--text-2)' }}>{m.location?.name||'—'}</td>
                          <td style={{ padding:'10px 14px', fontSize:'12px', color:'var(--text-3)', maxWidth:'180px', overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>{m.note||'—'}</td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 8. Variação de movimentação ano a ano */}
          {tab==='movimentacoes' && (
            <div style={{ ...panelStyle, padding:0, overflow:'hidden' }}>
              <div style={{ ...panelHeader, padding:'16px 20px', borderBottom:'1px solid var(--border)', marginBottom:0 }}>
                <span style={panelTitle}>Variação ano a ano — mesmo período ({dateFrom} a {dateTo}) vs ano anterior</span>
              </div>
              <div style={{ overflowX:'auto' }}>
                <table style={{ width:'100%', borderCollapse:'collapse' }}>
                  <thead><tr style={{ background:'var(--bg-3)' }}>
                    {['Tipo','Período atual','Mesmo período ano anterior','Variação'].map((h,i) => <th key={h} style={{ padding:'10px 14px', textAlign:i>=1?'right':'left', fontSize:'11px', color:'var(--text-3)', fontWeight:'500', textTransform:'uppercase', letterSpacing:'0.04em' }}>{h}</th>)}
                  </tr></thead>
                  <tbody>
                    <tr style={{ borderTop:'1px solid var(--border)' }}>
                      <td style={{ padding:'10px 14px', fontSize:'13px', color:'var(--text-1)' }}>Entradas</td>
                      <td style={{ padding:'10px 14px', fontSize:'13px', textAlign:'right', fontFamily:'var(--font-mono)' }}>{yoyCompare.atualEntradas}</td>
                      <td style={{ padding:'10px 14px', fontSize:'13px', textAlign:'right', fontFamily:'var(--font-mono)', color:'var(--text-3)' }}>{yoyCompare.anteriorEntradas}</td>
                      <td style={{ padding:'10px 14px', fontSize:'13px', textAlign:'right', fontWeight:'700', fontFamily:'var(--font-mono)', color: yoyCompare.pctEntradas == null ? 'var(--text-3)' : yoyCompare.pctEntradas >= 0 ? 'var(--ok)' : 'var(--empty)' }}>
                        {yoyCompare.pctEntradas == null ? '—' : `${yoyCompare.pctEntradas >= 0 ? '+' : ''}${yoyCompare.pctEntradas.toFixed(0)}%`}
                      </td>
                    </tr>
                    <tr style={{ borderTop:'1px solid var(--border)' }}>
                      <td style={{ padding:'10px 14px', fontSize:'13px', color:'var(--text-1)' }}>Saídas</td>
                      <td style={{ padding:'10px 14px', fontSize:'13px', textAlign:'right', fontFamily:'var(--font-mono)' }}>{yoyCompare.atualSaidas}</td>
                      <td style={{ padding:'10px 14px', fontSize:'13px', textAlign:'right', fontFamily:'var(--font-mono)', color:'var(--text-3)' }}>{yoyCompare.anteriorSaidas}</td>
                      <td style={{ padding:'10px 14px', fontSize:'13px', textAlign:'right', fontWeight:'700', fontFamily:'var(--font-mono)', color: yoyCompare.pctSaidas == null ? 'var(--text-3)' : yoyCompare.pctSaidas >= 0 ? 'var(--ok)' : 'var(--empty)' }}>
                        {yoyCompare.pctSaidas == null ? '—' : `${yoyCompare.pctSaidas >= 0 ? '+' : ''}${yoyCompare.pctSaidas.toFixed(0)}%`}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* ── TAB: CRÍTICOS ── */}
          {tab==='criticos' && (
            <div style={{ ...panelStyle, padding:0, overflow:'hidden' }}>
              <div style={{ ...panelHeader, padding:'16px 20px', borderBottom:'1px solid var(--border)', marginBottom:0 }}>
                <span style={panelTitle}>Itens críticos — {critical.length} produto(s)</span>
                <span style={{ fontSize:'12px', color:'var(--empty)' }}>{critical.filter((p:any)=>getQty(p.id)===0).length} zerado(s)</span>
              </div>
              {critical.length === 0 ? (
                <div style={{ padding:'40px', textAlign:'center', fontSize:'13px', color:'var(--text-3)' }}>Nenhum item crítico — estoque em ordem ✓</div>
              ) : (
                <div style={{ overflowX:'auto' }}>
                  <table style={{ width:'100%', borderCollapse:'collapse' }}>
                    <thead>
                      <tr style={{ borderBottom:'1px solid var(--border)' }}>
                        {['Produto','Categoria','Qtd atual','Mínimo','Diferença','Status'].map(h=>(
                          <th key={h} style={{ padding:'10px 14px', textAlign:'left', fontSize:'11px', color:'var(--text-3)', fontWeight:'500', textTransform:'uppercase', letterSpacing:'0.04em' }}>{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {sortData(critical, sortCol, sortDir).map((p:any) => {
                        const s = getQty(p.id)===0?'empty':'low'
                        const sc = {low:{l:'Baixo',c:'var(--low)',b:'var(--low-dim)'},empty:{l:'Zerado',c:'var(--empty)',b:'var(--empty-dim)'}}[s]
                        return (
                          <tr key={p.id} style={{ borderBottom:'1px solid var(--border)' }}
                            onMouseEnter={e=>(e.currentTarget.style.background='var(--bg-3)')}
                            onMouseLeave={e=>(e.currentTarget.style.background='transparent')}>
                            <td style={{ padding:'10px 14px', fontSize:'13px', fontWeight:'500', color:'var(--text-1)' }}>{p.name}</td>
                            <td style={{ padding:'10px 14px', fontSize:'12px', color:'var(--text-2)' }}>{p.category||'—'}</td>
                            <td style={{ padding:'10px 14px', fontSize:'15px', fontWeight:'700', color:sc.c, fontFamily:'var(--font-mono)' }}>{getQty(p.id)}</td>
                            <td style={{ padding:'10px 14px', fontSize:'12px', color:'var(--text-3)' }}>{p.min_stock}</td>
                            <td style={{ padding:'10px 14px', fontSize:'13px', fontWeight:'600', color:sc.c, fontFamily:'var(--font-mono)' }}>{getQty(p.id)-p.min_stock}</td>
                            <td style={{ padding:'10px 14px' }}><span style={{ fontSize:'11px', fontWeight:'500', padding:'3px 10px', borderRadius:'99px', background:sc.b, color:sc.c }}>{sc.l}</span></td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* ── TAB: CONSUMO / RANKING ── */}
          {tab==='consumo' && (
            <div style={{ display:'flex', flexDirection:'column', gap:'14px' }}>
              {/* Gráfico de linha */}
              {lineData.length > 0 && (
                <div style={{ background:'var(--bg-card)', border:'1px solid var(--border)', borderRadius:'var(--radius)', padding:'18px' }}>
                  <div style={{ ...panelTitle, marginBottom:'16px' }}>Entradas vs Saídas por dia</div>
                  <div style={{ height: 220 }}>
                    <RelatoriosLineChart data={lineData}/>
                  </div>
                </div>
              )}
              {/* Ranking */}
              {rankingData.length > 0 && (
                <div style={{ background:'var(--bg-card)', border:'1px solid var(--border)', borderRadius:'var(--radius)', padding:'18px' }}>
                  <div style={{ ...panelTitle, marginBottom:'16px' }}>Ranking — produtos mais movimentados</div>
                  <div ref={consumoChartRef} style={{ height: 280 }}>
                    <RelatoriosBarChart
                      data={rankingData.map((r: any, i: number) => ({ ...r, value: r.total, fill: COLORS[i % COLORS.length] }))}
                      layout="vertical"
                      barSize={20}
                    />
                  </div>
                  {/* Tabela ranking */}
                  <div style={{ marginTop:'14px', overflowX:'auto' }}>
                    <table style={{ width:'100%', borderCollapse:'collapse' }}>
                      <thead>
                        <tr style={{ borderBottom:'1px solid var(--border)' }}>
                          {['#','Produto','Total movimentado'].map(h=>(
                            <th key={h} style={{ padding:'8px 14px', textAlign:'left', fontSize:'11px', color:'var(--text-3)', fontWeight:'500', textTransform:'uppercase', letterSpacing:'0.04em' }}>{h}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {Object.entries(prodMap).sort(([,a],[,b])=>b-a).map(([nome,qtd],i)=>(
                          <tr key={nome} style={{ borderBottom:'1px solid var(--border)' }}>
                            <td style={{ padding:'8px 14px', fontSize:'12px', color:'var(--text-3)', fontFamily:'var(--font-mono)', width:'40px' }}>#{i+1}</td>
                            <td style={{ padding:'8px 14px', fontSize:'13px', fontWeight:'500', color:'var(--text-1)' }}>{nome}</td>
                            <td style={{ padding:'8px 14px', fontSize:'15px', fontWeight:'700', color:COLORS[i%COLORS.length], fontFamily:'var(--font-mono)' }}>{qtd}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ── TAB: DEPÓSITOS ── */}
          {tab==='depositos' && (
            <div style={{ display:'flex', flexDirection:'column', gap:'14px' }}>
              {locData.length > 0 && (
                <div style={{ background:'var(--bg-card)', border:'1px solid var(--border)', borderRadius:'var(--radius)', padding:'18px' }}>
                  <div style={{ ...panelTitle, marginBottom:'16px' }}>Movimentações por depósito</div>
                  <div ref={depositosChartRef} style={{ height: 240 }}>
                    <RelatoriosDepositsChart data={locData}/>
                  </div>
                </div>
              )}
              <div style={{ ...panelStyle, padding:0, overflow:'hidden' }}>
                <div style={{ ...panelHeader, padding:'16px 20px', borderBottom:'1px solid var(--border)', marginBottom:0 }}>
                  <span style={panelTitle}>Resumo por depósito</span>
                </div>
                {Object.keys(locMap).length === 0 ? (
                  <div style={{ padding:'40px', textAlign:'center', fontSize:'13px', color:'var(--text-3)' }}>Nenhuma movimentação com depósito no período</div>
                ) : (
                  <table style={{ width:'100%', borderCollapse:'collapse' }}>
                    <thead>
                      <tr style={{ borderBottom:'1px solid var(--border)' }}>
                        {['Depósito','Entradas','Saídas','Total'].map(h=>(
                          <th key={h} style={{ padding:'10px 14px', textAlign:'left', fontSize:'11px', color:'var(--text-3)', fontWeight:'500', textTransform:'uppercase', letterSpacing:'0.04em' }}>{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {Object.entries(locMap).sort(([,a],[,b])=>b.total-a.total).map(([loc,d])=>(
                        <tr key={loc} style={{ borderBottom:'1px solid var(--border)' }}
                          onMouseEnter={e=>(e.currentTarget.style.background='var(--bg-3)')}
                          onMouseLeave={e=>(e.currentTarget.style.background='transparent')}>
                          <td style={{ padding:'10px 14px', fontSize:'13px', fontWeight:'500', color:'var(--text-1)' }}>{loc}</td>
                          <td style={{ padding:'10px 14px', fontSize:'14px', fontWeight:'700', color:'var(--ok)', fontFamily:'var(--font-mono)' }}>+{d.entradas}</td>
                          <td style={{ padding:'10px 14px', fontSize:'14px', fontWeight:'700', color:'var(--empty)', fontFamily:'var(--font-mono)' }}>-{d.saidas}</td>
                          <td style={{ padding:'10px 14px', fontSize:'14px', fontWeight:'700', color:'var(--brand-light)', fontFamily:'var(--font-mono)' }}>{d.total}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          )}
          {tab === 'ministerios' && (
            <div>
              <div style={{ display:'flex', gap:'8px', marginBottom:'16px', flexWrap:'wrap', alignItems:'center' }}>
                <span style={{ fontSize:'13px', color:'var(--text-2)' }}>Período:</span>
                {[{v:'7',l:'7 dias'},{v:'30',l:'30 dias'},{v:'90',l:'3 meses'}].map(o => (
                  <button key={o.v} onClick={() => setMinPeriod(o.v)}
                    style={{ padding:'5px 14px', borderRadius:'99px', border:'1px solid', fontSize:'12px', cursor:'pointer',
                      background: minPeriod===o.v ? 'var(--brand)' : 'transparent',
                      color: minPeriod===o.v ? '#fff' : 'var(--text-3)',
                      borderColor: minPeriod===o.v ? 'var(--brand)' : 'var(--border)' }}>
                    {o.l}
                  </button>
                ))}
              </div>
              {minLoading ? (
                <div style={{ textAlign:'center', padding:'40px', color:'var(--text-3)' }}>Carregando...</div>
              ) : minRows.length === 0 ? (
                <div style={{ textAlign:'center', padding:'40px', color:'var(--text-3)' }}>
                  <div style={{ fontSize:'32px', marginBottom:'12px' }}>🏛️</div>
                  <div>Nenhuma saída vinculada a ministérios neste período.</div>
                  <div style={{ fontSize:'12px', color:'var(--text-3)', marginTop:'6px' }}>Vincule saídas a ministérios na tela de Movimentação.</div>
                </div>
              ) : (
                <div style={{ display:'flex', flexDirection:'column', gap:'12px' }}>
                  {minRows.map((m, i) => (
                    <div key={i} style={{ background:'var(--bg-card)', border:'1px solid var(--border)', borderRadius:'var(--radius)', padding:'16px' }}>
                      <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:'12px' }}>
                        <div style={{ display:'flex', alignItems:'center', gap:'10px' }}>
                          <div style={{ width:'36px', height:'36px', borderRadius:'8px', background:'var(--brand-dim)', display:'flex', alignItems:'center', justifyContent:'center' }}>
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--brand-light)" strokeWidth="2"><path d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z"/></svg>
                          </div>
                          <div>
                            <div style={{ fontSize:'14px', fontWeight:'600', color:'var(--text-1)' }}>{m.name}</div>
                            <div style={{ fontSize:'11px', color:'var(--text-3)' }}>{Object.keys(m.produtos).length} produto(s) consumido(s)</div>
                          </div>
                        </div>
                        <div style={{ textAlign:'right' }}>
                          <div style={{ fontSize:'22px', fontWeight:'700', color:'var(--empty)', fontFamily:'var(--font-mono)' }}>{m.total}</div>
                          <div style={{ fontSize:'10px', color:'var(--text-3)' }}>unidades</div>
                        </div>
                      </div>
                      <div style={{ display:'flex', flexWrap:'wrap', gap:'6px' }}>
                        {Object.entries(m.produtos).sort(([,a],[,b]) => (b as number)-(a as number)).map(([prod, qty]) => (
                          <div key={prod} style={{ display:'flex', alignItems:'center', gap:'5px', padding:'3px 10px', borderRadius:'99px', background:'var(--bg-3)', border:'1px solid var(--border)', fontSize:'11px' }}>
                            <span style={{ color:'var(--text-1)', fontWeight:'500' }}>{prod}</span>
                            <span style={{ color:'var(--empty)', fontWeight:'700', fontFamily:'var(--font-mono)' }}>-{qty as number}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'eventos' && (
            <div>
              <div style={{ display:'flex', gap:'8px', marginBottom:'16px', flexWrap:'wrap', alignItems:'center' }}>
                <span style={{ fontSize:'13px', color:'var(--text-2)' }}>Período:</span>
                {[{v:'30',l:'30 dias'},{v:'90',l:'3 meses'},{v:'365',l:'1 ano'}].map(o => (
                  <button key={o.v} onClick={() => setEventosPeriod(o.v)}
                    style={{ padding:'5px 14px', borderRadius:'99px', border:'1px solid', fontSize:'12px', cursor:'pointer',
                      background: eventosPeriod===o.v ? 'var(--brand)' : 'transparent',
                      color: eventosPeriod===o.v ? '#fff' : 'var(--text-3)',
                      borderColor: eventosPeriod===o.v ? 'var(--brand)' : 'var(--border)' }}>
                    {o.l}
                  </button>
                ))}
              </div>
              {eventosLoading ? (
                <div style={{ textAlign:'center', padding:'40px', color:'var(--text-3)' }}>Carregando...</div>
              ) : eventosRows.length === 0 ? (
                <div style={{ textAlign:'center', padding:'40px', color:'var(--text-3)' }}>
                  <div style={{ fontSize:'32px', marginBottom:'12px' }}>📅</div>
                  <div>Nenhuma saída vinculada a eventos neste período.</div>
                  <div style={{ fontSize:'12px', color:'var(--text-3)', marginTop:'6px' }}>Vincule saídas a eventos na tela de Movimentação.</div>
                </div>
              ) : (
                <div style={{ display:'flex', flexDirection:'column', gap:'12px' }}>
                  {eventosRows.map((ev, i) => (
                    <div key={i} style={{ background:'var(--bg-card)', border:'1px solid var(--border)', borderRadius:'var(--radius)', padding:'16px' }}>
                      <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:'12px' }}>
                        <div style={{ display:'flex', alignItems:'center', gap:'10px' }}>
                          <div style={{ width:'36px', height:'36px', borderRadius:'8px', background:'var(--brand-dim)', display:'flex', alignItems:'center', justifyContent:'center' }}>
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--brand-light)" strokeWidth="2"><path d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"/></svg>
                          </div>
                          <div>
                            <div style={{ fontSize:'14px', fontWeight:'600', color:'var(--text-1)' }}>{ev.name}</div>
                            <div style={{ fontSize:'11px', color:'var(--text-3)' }}>
                              {ev.date ? new Date(ev.date + 'T12:00:00').toLocaleDateString('pt-BR', {day:'2-digit',month:'long',year:'numeric'}) : ''}
                              {' · '}{Object.keys(ev.produtos).length} produto(s)
                            </div>
                          </div>
                        </div>
                        <div style={{ textAlign:'right' }}>
                          <div style={{ fontSize:'22px', fontWeight:'700', color:'var(--empty)', fontFamily:'var(--font-mono)' }}>{ev.total}</div>
                          <div style={{ fontSize:'10px', color:'var(--text-3)' }}>unidades</div>
                        </div>
                      </div>
                      <div style={{ display:'flex', flexWrap:'wrap', gap:'6px' }}>
                        {Object.entries(ev.produtos).sort(([,a],[,b]) => (b as number)-(a as number)).map(([prod, qty]) => (
                          <div key={prod} style={{ display:'flex', alignItems:'center', gap:'5px', padding:'3px 10px', borderRadius:'99px', background:'var(--bg-3)', border:'1px solid var(--border)', fontSize:'11px' }}>
                            <span style={{ color:'var(--text-1)', fontWeight:'500' }}>{prod}</span>
                            <span style={{ color:'var(--empty)', fontWeight:'700', fontFamily:'var(--font-mono)' }}>-{qty as number}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'precos' && (
            <div>
              <div style={{ display:'flex', gap:'10px', marginBottom:'16px', flexWrap:'wrap', alignItems:'center' }}>
                <div>
                  <label style={{ display:'block', fontSize:'11px', color:'var(--text-3)', marginBottom:'4px' }}>Produto</label>
                  <select value={precosProd} onChange={e=>{ setPrecosProd(e.target.value) }} style={{ padding:'6px 10px', borderRadius:'6px', border:'1px solid var(--border)', background:'var(--bg-3)', color:'var(--text-1)', fontSize:'13px' }}>
                    <option value="all">Todos os produtos</option>
                    {[...new Set(precosRows.map((r:any) => r.product?.id).filter(Boolean))].map(id => {
                      const name = precosRows.find((r:any) => r.product?.id === id)?.product?.name || id
                      return <option key={id} value={id}>{name}</option>
                    })}
                  </select>
                </div>
              </div>
              {precosLoading ? (
                <div style={{ textAlign:'center', padding:'40px', color:'var(--text-3)' }}>Carregando...</div>
              ) : precosRows.length === 0 ? (
                <div style={{ textAlign:'center', padding:'40px', color:'var(--text-3)' }}>
                  <div style={{ fontSize:'32px', marginBottom:'12px' }}>💰</div>
                  <div>Nenhuma entrada com valor registrado.</div>
                  <div style={{ fontSize:'12px', color:'var(--text-3)', marginTop:'6px' }}>Informe o valor unitário ao registrar entradas.</div>
                </div>
              ) : (
                <div style={{ ...panelStyle, padding:0, overflow:'hidden' }}>
                  <div style={{ padding:'10px 16px', fontSize:'12px', color:'var(--text-3)', borderBottom:'1px solid var(--border)', background:'var(--bg-3)' }}>
                    Baseado em {precosRows.length} de {precosTotalEntradas} entrada{precosTotalEntradas !== 1 ? 's' : ''} com preço informado ({precosTotalEntradas ? ((precosRows.length / precosTotalEntradas) * 100).toFixed(0) : 0}%)
                  </div>
                  <table style={{ width:'100%', borderCollapse:'collapse' }}>
                    <thead>
                      <tr style={{ borderBottom:'1px solid var(--border)', background:'var(--bg-3)' }}>
                        {['Data','Produto','Fornecedor','Qtd','Valor unit.','Total'].map(h => (
                          <th key={h} style={{ padding:'10px 14px', textAlign:'left', fontSize:'10px', fontWeight:'600', color:'var(--text-3)', textTransform:'uppercase', letterSpacing:'0.05em' }}>{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {precosRows.map((r:any) => (
                        <tr key={r.id} style={{ borderBottom:'1px solid var(--border)' }}
                          onMouseEnter={e=>(e.currentTarget.style.background='var(--bg-3)')}
                          onMouseLeave={e=>(e.currentTarget.style.background='transparent')}>
                          <td style={{ padding:'10px 14px', fontSize:'12px', color:'var(--text-3)' }}>
                            {new Date(r.created_at).toLocaleDateString('pt-BR',{day:'2-digit',month:'2-digit',year:'2-digit'})}
                          </td>
                          <td style={{ padding:'10px 14px', fontSize:'13px', fontWeight:'500', color:'var(--text-1)' }}>{r.product?.name || '—'}</td>
                          <td style={{ padding:'10px 14px', fontSize:'12px', color:'var(--text-2)' }}>{r.supplier || '—'}</td>
                          <td style={{ padding:'10px 14px', fontSize:'13px', color:'var(--text-2)', fontFamily:'var(--font-mono)' }}>{r.quantity}</td>
                          <td style={{ padding:'10px 14px', fontSize:'13px', fontWeight:'600', color:'var(--ok)', fontFamily:'var(--font-mono)' }}>
                            R$ {Number(r.unit_cost).toFixed(2)}
                          </td>
                          <td style={{ padding:'10px 14px', fontSize:'13px', fontWeight:'700', color:'var(--brand-light)', fontFamily:'var(--font-mono)' }}>
                            R$ {(r.quantity * Number(r.unit_cost)).toFixed(2)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr style={{ borderTop:'2px solid var(--border)', background:'var(--bg-3)' }}>
                        <td colSpan={4} style={{ padding:'10px 14px', fontSize:'12px', fontWeight:'600', color:'var(--text-2)' }}>
                          Total de {precosRows.length} compra(s)
                        </td>
                        <td style={{ padding:'10px 14px', fontSize:'13px', fontWeight:'700', color:'var(--ok)', fontFamily:'var(--font-mono)' }}>
                          R$ {(precosRows.reduce((s:number,r:any)=>s+Number(r.unit_cost),0)/precosRows.length).toFixed(2)} (média)
                        </td>
                        <td style={{ padding:'10px 14px', fontSize:'13px', fontWeight:'700', color:'var(--brand-light)', fontFamily:'var(--font-mono)' }}>
                          R$ {precosRows.reduce((s:number,r:any)=>s+(r.quantity*Number(r.unit_cost)),0).toFixed(2)}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              )}
            </div>
          )}

          {tab === 'auditoria' && (
            <div>
              <div style={{ display:'flex', gap:'10px', marginBottom:'16px', flexWrap:'wrap', alignItems:'flex-end' }}>
                <div>
                  <label style={{ display:'block', fontSize:'11px', color:'var(--text-3)', marginBottom:'4px' }}>De</label>
                  <input type="date" value={auditDateFrom} onChange={e=>{ setAuditDateFrom(e.target.value); setAuditPage(0) }} style={{ padding:'6px 10px', borderRadius:'6px', border:'1px solid var(--border)', background:'var(--bg-3)', color:'var(--text-1)', fontSize:'13px' }}/>
                </div>
                <div>
                  <label style={{ display:'block', fontSize:'11px', color:'var(--text-3)', marginBottom:'4px' }}>Até</label>
                  <input type="date" value={auditDateTo} onChange={e=>{ setAuditDateTo(e.target.value); setAuditPage(0) }} style={{ padding:'6px 10px', borderRadius:'6px', border:'1px solid var(--border)', background:'var(--bg-3)', color:'var(--text-1)', fontSize:'13px' }}/>
                </div>
              </div>
              {auditLoading ? (
                <div style={{ textAlign:'center', padding:'40px', color:'var(--text-3)' }}>Carregando...</div>
              ) : auditRows.length === 0 ? (
                <div style={{ textAlign:'center', padding:'40px', color:'var(--text-3)' }}>Nenhum registro encontrado.</div>
              ) : (
                <div style={{ display:'flex', flexDirection:'column', gap:'6px' }}>
                  {auditRows.map(a => (
                    <div key={a.id} style={{ display:'flex', alignItems:'center', gap:'12px', padding:'10px 14px', borderRadius:'8px', background:'var(--bg-card)', border:'1px solid var(--border)' }}>
                      <div style={{ width:'32px', height:'32px', borderRadius:'8px', flexShrink:0, display:'flex', alignItems:'center', justifyContent:'center', background:'var(--brand-dim)' }}>
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="var(--brand-light)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z"/></svg>
                      </div>
                      <div style={{ flex:1, minWidth:0 }}>
                        <div style={{ fontSize:'13px', fontWeight:'500', color:'var(--text-1)', overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>{a.description || a.action}</div>
                        <div style={{ fontSize:'11px', color:'var(--text-3)', marginTop:'2px', display:'flex', gap:'8px' }}>
                          <span>{new Date(a.created_at).toLocaleString('pt-BR',{day:'2-digit',month:'2-digit',year:'2-digit',hour:'2-digit',minute:'2-digit'})}</span>
                          {a.user && <span>· {a.user.name || a.user.email}</span>}
                        </div>
                      </div>
                      <span style={{ fontSize:'10px', padding:'2px 8px', borderRadius:'99px', background:'var(--brand-dim)', color:'var(--brand-light)', fontWeight:'500', flexShrink:0 }}>{a.entity}</span>
                    </div>
                  ))}
                </div>
              )}
              <div style={{ display:'flex', justifyContent:'center', gap:'8px', marginTop:'16px' }}>
                <button onClick={() => setAuditPage(p => Math.max(0, p-1))} disabled={auditPage===0}
                  style={{ padding:'6px 16px', borderRadius:'6px', border:'1px solid var(--border)', background:'transparent', color:'var(--text-2)', cursor:auditPage===0?'not-allowed':'pointer', opacity:auditPage===0?0.5:1 }}>
                  ← Anterior
                </button>
                <span style={{ padding:'6px 12px', fontSize:'12px', color:'var(--text-3)' }}>Pág. {auditPage+1}</span>
                <button onClick={() => setAuditPage(p => p+1)} disabled={auditRows.length < 20}
                  style={{ padding:'6px 16px', borderRadius:'6px', border:'1px solid var(--border)', background:'transparent', color:'var(--text-2)', cursor:auditRows.length<20?'not-allowed':'pointer', opacity:auditRows.length<20?0.5:1 }}>
                  Próximo →
                </button>
              </div>
            </div>
          )}
          {/* ── TAB: PATRIMÔNIO ── */}
          {tab==='patrimonio' && (
            patrLoading ? (
              <div style={{ textAlign:'center', padding:'40px', color:'var(--text-3)' }}>Carregando...</div>
            ) : patrItems.length === 0 ? (
              <div style={{ textAlign:'center', padding:'40px', color:'var(--text-3)' }}>
                <div style={{ fontSize:'32px', marginBottom:'12px' }}>🏛️</div>
                <div>Nenhum bem cadastrado no patrimônio.</div>
              </div>
            ) : (
            <div style={{ display:'flex', flexDirection:'column', gap:'24px' }}>

              {/* 1. Resumo geral */}
              {patrComValor < patrResumo.total && (
                <div style={{ padding:'10px 16px', fontSize:'12px', color:'var(--text-3)', borderRadius:'var(--radius-sm)', background:'var(--bg-3)', border:'1px solid var(--border)' }}>
                  Valores de aquisição/atual/depreciação baseados em {patrComValor} de {patrResumo.total} bens com valor de aquisição informado ({patrResumo.total ? ((patrComValor / patrResumo.total) * 100).toFixed(0) : 0}%)
                </div>
              )}
              <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit, minmax(180px, 1fr))', gap:'12px' }}>
                {[
                  { l:'Total de bens', v: String(patrResumo.total), c:'var(--brand)' },
                  { l:'Valor de aquisição', v: fmtBRL(patrResumo.aquisicao), c:'var(--ok)' },
                  { l:'Valor atual (depreciado)', v: fmtBRL(patrResumo.atual), c:'var(--low)' },
                  { l:'Depreciação acumulada', v: fmtBRL(patrResumo.aquisicao - patrResumo.atual), c:'var(--empty)' },
                ].map(card => (
                  <div key={card.l} style={{ background:'var(--bg-card)', border:'1px solid var(--border)', borderRadius:'var(--radius)', padding:'16px', borderTop:'2px solid '+card.c }}>
                    <div style={{ fontSize:'10px', color:'var(--text-3)', textTransform:'uppercase', letterSpacing:'0.06em', fontWeight:'600' }}>{card.l}</div>
                    <div style={{ fontSize:'20px', fontWeight:'700', color:card.c, fontFamily:'var(--font-mono)', marginTop:'6px' }}>{card.v}</div>
                  </div>
                ))}
              </div>

              {/* 2. Bens por categoria */}
              <div style={{ ...panelStyle, padding:0, overflow:'hidden' }}>
                <div style={{ ...panelHeader, padding:'16px 20px', borderBottom:'1px solid var(--border)', marginBottom:0 }}><span style={panelTitle}>Bens por categoria</span></div>
                <div style={{ overflowX:'auto' }}>
                  <table style={{ width:'100%', borderCollapse:'collapse' }}>
                    <thead><tr style={{ background:'var(--bg-3)' }}>
                      {['Categoria','Qtd','Valor aquisição','Valor atual'].map((h,i) => <th key={h} style={{ padding:'10px 14px', textAlign:i>0?'right':'left', fontSize:'11px', color:'var(--text-3)', fontWeight:'500', textTransform:'uppercase', letterSpacing:'0.04em', whiteSpace:'nowrap' }}>{h}</th>)}
                    </tr></thead>
                    <tbody>
                      {patrPorCategoria.map((c:any) => (
                        <tr key={c.categoria} style={{ borderTop:'1px solid var(--border)' }}>
                          <td style={{ padding:'10px 14px', fontSize:'13px', color:'var(--text-1)' }}>{c.categoria}</td>
                          <td style={{ padding:'10px 14px', fontSize:'13px', color:'var(--text-2)', textAlign:'right', fontFamily:'var(--font-mono)' }}>{c.qtd}</td>
                          <td style={{ padding:'10px 14px', fontSize:'13px', color:'var(--ok)', textAlign:'right', fontFamily:'var(--font-mono)' }}>{fmtBRL(c.aquisicao)}</td>
                          <td style={{ padding:'10px 14px', fontSize:'13px', color:'var(--low)', textAlign:'right', fontFamily:'var(--font-mono)', fontWeight:'600' }}>{fmtBRL(c.atual)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* 3. Bens por ministério */}
              <div style={{ ...panelStyle, padding:0, overflow:'hidden' }}>
                <div style={{ ...panelHeader, padding:'16px 20px', borderBottom:'1px solid var(--border)', marginBottom:0 }}><span style={panelTitle}>Bens por ministério</span></div>
                <div style={{ overflowX:'auto' }}>
                  <table style={{ width:'100%', borderCollapse:'collapse' }}>
                    <thead><tr style={{ background:'var(--bg-3)' }}>
                      {['Ministério','Qtd','Valor atual'].map((h,i) => <th key={h} style={{ padding:'10px 14px', textAlign:i>0?'right':'left', fontSize:'11px', color:'var(--text-3)', fontWeight:'500', textTransform:'uppercase', letterSpacing:'0.04em', whiteSpace:'nowrap' }}>{h}</th>)}
                    </tr></thead>
                    <tbody>
                      {patrPorMinisterio.map((m:any) => (
                        <tr key={m.ministerio} style={{ borderTop:'1px solid var(--border)' }}>
                          <td style={{ padding:'10px 14px', fontSize:'13px', color:'var(--text-1)' }}>{m.ministerio}</td>
                          <td style={{ padding:'10px 14px', fontSize:'13px', color:'var(--text-2)', textAlign:'right', fontFamily:'var(--font-mono)' }}>{m.qtd}</td>
                          <td style={{ padding:'10px 14px', fontSize:'13px', color:'var(--low)', textAlign:'right', fontFamily:'var(--font-mono)', fontWeight:'600' }}>{fmtBRL(m.atual)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* 4. Bens por status */}
              <div style={{ ...panelStyle, padding:0, overflow:'hidden' }}>
                <div style={{ ...panelHeader, padding:'16px 20px', borderBottom:'1px solid var(--border)', marginBottom:0 }}><span style={panelTitle}>Bens por status</span></div>
                <div style={{ overflowX:'auto' }}>
                  <table style={{ width:'100%', borderCollapse:'collapse' }}>
                    <thead><tr style={{ background:'var(--bg-3)' }}>
                      {['Status','Qtd','Valor atual'].map((h,i) => <th key={h} style={{ padding:'10px 14px', textAlign:i>0?'right':'left', fontSize:'11px', color:'var(--text-3)', fontWeight:'500', textTransform:'uppercase', letterSpacing:'0.04em', whiteSpace:'nowrap' }}>{h}</th>)}
                    </tr></thead>
                    <tbody>
                      {patrPorStatus.map((s:any) => (
                        <tr key={s.id} style={{ borderTop:'1px solid var(--border)' }}>
                          <td style={{ padding:'10px 14px' }}><span style={{ fontSize:'11px', fontWeight:'500', padding:'3px 10px', borderRadius:'99px', background:s.bg, color:s.color }}>{s.label}</span></td>
                          <td style={{ padding:'10px 14px', fontSize:'13px', color:'var(--text-2)', textAlign:'right', fontFamily:'var(--font-mono)' }}>{s.qtd}</td>
                          <td style={{ padding:'10px 14px', fontSize:'13px', color:'var(--low)', textAlign:'right', fontFamily:'var(--font-mono)', fontWeight:'600' }}>{fmtBRL(s.atual)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* 5. Empréstimos ativos / devoluções pendentes */}
              {(() => {
                const hoje = new Date(); hoje.setHours(0,0,0,0)
                return (
                  <div style={{ ...panelStyle, padding:0, overflow:'hidden' }}>
                    <div style={{ ...panelHeader, padding:'16px 20px', borderBottom:'1px solid var(--border)', marginBottom:0 }}><span style={panelTitle}>Empréstimos ativos / devoluções pendentes — {patrEmprestimos.length}</span></div>
                    {patrEmprestimos.length === 0 ? (
                      <div style={{ padding:'20px', textAlign:'center', color:'var(--text-3)', fontSize:'13px' }}>Nenhum empréstimo ativo.</div>
                    ) : (
                      <div style={{ overflowX:'auto' }}>
                        <table style={{ width:'100%', borderCollapse:'collapse' }}>
                          <thead><tr style={{ background:'var(--bg-3)' }}>
                            {['Bem','Responsável','Empréstimo','Devolução prevista','Situação'].map(h => <th key={h} style={{ padding:'10px 14px', textAlign:'left', fontSize:'11px', color:'var(--text-3)', fontWeight:'500', textTransform:'uppercase', letterSpacing:'0.04em', whiteSpace:'nowrap' }}>{h}</th>)}
                          </tr></thead>
                          <tbody>
                            {patrEmprestimos.map((e:any) => {
                              const venc = e.expected_return_date && new Date(e.expected_return_date) < hoje
                              return (
                                <tr key={e.id} style={{ borderTop:'1px solid var(--border)' }}>
                                  <td style={{ padding:'10px 14px', fontSize:'13px', color:'var(--text-1)' }}>{e.patrimonio?.name || '—'}</td>
                                  <td style={{ padding:'10px 14px', fontSize:'13px', color:'var(--text-2)' }}>{e.responsible_person || '—'}</td>
                                  <td style={{ padding:'10px 14px', fontSize:'12px', color:'var(--text-3)', fontFamily:'var(--font-mono)' }}>{new Date(e.created_at).toLocaleDateString('pt-BR')}</td>
                                  <td style={{ padding:'10px 14px', fontSize:'12px', color: venc?'var(--empty)':'var(--text-3)', fontFamily:'var(--font-mono)' }}>{e.expected_return_date ? new Date(e.expected_return_date+'T12:00:00').toLocaleDateString('pt-BR') : '—'}</td>
                                  <td style={{ padding:'10px 14px' }}>{venc
                                    ? <span style={{ fontSize:'11px', fontWeight:'600', padding:'3px 10px', borderRadius:'99px', background:'var(--empty-dim)', color:'var(--empty)' }}>Vencido</span>
                                    : <span style={{ fontSize:'11px', fontWeight:'500', padding:'3px 10px', borderRadius:'99px', background:'var(--ok-dim)', color:'var(--ok)' }}>No prazo</span>}</td>
                                </tr>
                              )
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                )
              })()}

              {/* 6. Top 10 bens de maior valor */}
              <div style={{ ...panelStyle, padding:0, overflow:'hidden' }}>
                <div style={{ ...panelHeader, padding:'16px 20px', borderBottom:'1px solid var(--border)', marginBottom:0 }}><span style={panelTitle}>Top 10 bens de maior valor atual</span></div>
                <div style={{ overflowX:'auto' }}>
                  <table style={{ width:'100%', borderCollapse:'collapse' }}>
                    <thead><tr style={{ background:'var(--bg-3)' }}>
                      {['#','Bem','Categoria','Ministério','Valor atual'].map((h,i) => <th key={h} style={{ padding:'10px 14px', textAlign:i===4?'right':'left', fontSize:'11px', color:'var(--text-3)', fontWeight:'500', textTransform:'uppercase', letterSpacing:'0.04em', whiteSpace:'nowrap' }}>{h}</th>)}
                    </tr></thead>
                    <tbody>
                      {patrTop.map((p:any,i:number) => (
                        <tr key={p.id} style={{ borderTop:'1px solid var(--border)' }}>
                          <td style={{ padding:'10px 14px', fontSize:'12px', color:'var(--text-3)', fontFamily:'var(--font-mono)' }}>{i+1}</td>
                          <td style={{ padding:'10px 14px', fontSize:'13px', color:'var(--text-1)' }}>{p.name}{p.quantity>1 && <span style={{ fontSize:'11px', color:'var(--text-3)' }}> ×{p.quantity}</span>}</td>
                          <td style={{ padding:'10px 14px', fontSize:'12px', color:'var(--text-2)' }}>{p.category || '—'}</td>
                          <td style={{ padding:'10px 14px', fontSize:'12px', color:'var(--text-2)' }}>{p.ministry?.name || '—'}</td>
                          <td style={{ padding:'10px 14px', fontSize:'13px', color:'var(--low)', textAlign:'right', fontFamily:'var(--font-mono)', fontWeight:'600' }}>{fmtBRL(valorAtual(p))}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* 7. Manutenções e custos */}
              <div style={{ ...panelStyle, padding:0, overflow:'hidden' }}>
                <div style={{ ...panelHeader, padding:'16px 20px', borderBottom:'1px solid var(--border)', marginBottom:0, flexWrap:'wrap', gap:'8px' }}>
                  <span style={panelTitle}>Manutenções e custos</span>
                  <div style={{ display:'flex', gap:'6px', alignItems:'center' }}>
                    {[{v:'30',l:'30 dias'},{v:'90',l:'90 dias'},{v:'365',l:'12 meses'}].map(o => (
                      <button key={o.v} onClick={() => setPatrManutPeriod(o.v)} style={{ padding:'5px 12px', borderRadius:'99px', border:'1px solid', fontSize:'12px', cursor:'pointer', background: patrManutPeriod===o.v?'var(--brand)':'transparent', color: patrManutPeriod===o.v?'#fff':'var(--text-3)', borderColor: patrManutPeriod===o.v?'var(--brand)':'var(--border)' }}>{o.l}</button>
                    ))}
                  </div>
                </div>
                {patrManut.length === 0 ? (
                  <div style={{ padding:'20px', textAlign:'center', color:'var(--text-3)', fontSize:'13px' }}>Nenhuma manutenção registrada no período.</div>
                ) : (
                  <>
                    <div style={{ overflowX:'auto' }}>
                      <table style={{ width:'100%', borderCollapse:'collapse' }}>
                        <thead><tr style={{ background:'var(--bg-3)' }}>
                          {['Bem','Data','Descrição','Custo'].map((h,i) => <th key={h} style={{ padding:'10px 14px', textAlign:i===3?'right':'left', fontSize:'11px', color:'var(--text-3)', fontWeight:'500', textTransform:'uppercase', letterSpacing:'0.04em', whiteSpace:'nowrap' }}>{h}</th>)}
                        </tr></thead>
                        <tbody>
                          {patrManut.map((m:any) => (
                            <tr key={m.id} style={{ borderTop:'1px solid var(--border)' }}>
                              <td style={{ padding:'10px 14px', fontSize:'13px', color:'var(--text-1)' }}>{m.patrimonio?.name || '—'}</td>
                              <td style={{ padding:'10px 14px', fontSize:'12px', color:'var(--text-3)', fontFamily:'var(--font-mono)' }}>{new Date(m.date+'T12:00:00').toLocaleDateString('pt-BR')}</td>
                              <td style={{ padding:'10px 14px', fontSize:'12px', color:'var(--text-2)' }}>{m.description}</td>
                              <td style={{ padding:'10px 14px', fontSize:'13px', color:'var(--empty)', textAlign:'right', fontFamily:'var(--font-mono)' }}>{m.cost != null ? fmtBRL(m.cost) : '—'}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    <div style={{ padding:'12px 16px', borderTop:'1px solid var(--border)', display:'flex', justifyContent:'space-between', fontSize:'13px' }}>
                      <span style={{ color:'var(--text-3)' }}>Total de custos no período</span>
                      <span style={{ fontWeight:'700', color:'var(--empty)', fontFamily:'var(--font-mono)' }}>{fmtBRL(patrCustoManut)}</span>
                    </div>
                  </>
                )}
              </div>

              {/* 7b. Bens com manutenção recorrente */}
              <div style={{ ...panelStyle, padding:0, overflow:'hidden' }}>
                <div style={{ ...panelHeader, padding:'16px 20px', borderBottom:'1px solid var(--border)', marginBottom:0 }}>
                  <span style={panelTitle}>Bens com manutenção recorrente</span>
                </div>
                {patrManutRanking.length === 0 ? (
                  <div style={{ padding:'20px', textAlign:'center', color:'var(--text-3)', fontSize:'13px' }}>Nenhum registro de manutenção encontrado.</div>
                ) : (
                  <div style={{ overflowX:'auto' }}>
                    <table style={{ width:'100%', borderCollapse:'collapse' }}>
                      <thead><tr style={{ background:'var(--bg-3)' }}>
                        {['Bem','Categoria','Manutenções'].map((h,i) => <th key={h} style={{ padding:'10px 14px', textAlign:i===2?'right':'left', fontSize:'11px', color:'var(--text-3)', fontWeight:'500', textTransform:'uppercase', letterSpacing:'0.04em' }}>{h}</th>)}
                      </tr></thead>
                      <tbody>
                        {patrManutRanking.map((r, i) => (
                          <tr key={i} style={{ borderTop:'1px solid var(--border)' }}>
                            <td style={{ padding:'10px 14px', fontSize:'13px', color:'var(--text-1)' }}>{r.name}</td>
                            <td style={{ padding:'10px 14px', fontSize:'12px', color:'var(--text-2)' }}>{r.category}</td>
                            <td style={{ padding:'10px 14px', fontSize:'13px', fontWeight:'700', color:'var(--text-1)', textAlign:'right', fontFamily:'var(--font-mono)' }}>{r.count}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* 8. Pendências de gestão */}
              <div style={{ ...panelStyle, padding:0, overflow:'hidden' }}>
                <div style={{ ...panelHeader, padding:'16px 20px', borderBottom:'1px solid var(--border)', marginBottom:0 }}><span style={panelTitle}>Pendências de gestão — bens que precisam de atenção</span></div>
                <div style={{ display:'flex', gap:'6px', padding:'12px 16px', flexWrap:'wrap', borderBottom:'1px solid var(--border)' }}>
                  {[
                    {k:'nf', l:'Sem nota fiscal', n:patrPendencias.nf.length},
                    {k:'ministerio', l:'Sem ministério', n:patrPendencias.ministerio.length},
                    {k:'valor', l:'Sem valor', n:patrPendencias.valor.length},
                    {k:'local', l:'Sem localização', n:patrPendencias.local.length},
                  ].map(o => (
                    <button key={o.k} onClick={() => setPatrPend(o.k as any)} style={{ padding:'6px 12px', borderRadius:'99px', border:'1px solid', fontSize:'12px', cursor:'pointer', background: patrPend===o.k?'var(--brand)':'transparent', color: patrPend===o.k?'#fff':'var(--text-2)', borderColor: patrPend===o.k?'var(--brand)':'var(--border)' }}>{o.l} ({o.n})</button>
                  ))}
                </div>
                {(() => {
                  const list: any[] = patrPendencias[patrPend]
                  if (list.length === 0) return <div style={{ padding:'20px', textAlign:'center', color:'var(--ok)', fontSize:'13px' }}>Nenhum bem nesta pendência. ✓</div>
                  return (
                    <div style={{ overflowX:'auto' }}>
                      <table style={{ width:'100%', borderCollapse:'collapse' }}>
                        <thead><tr style={{ background:'var(--bg-3)' }}>
                          {['Bem','Categoria','Ministério','Valor atual'].map((h,i) => <th key={h} style={{ padding:'10px 14px', textAlign:i===3?'right':'left', fontSize:'11px', color:'var(--text-3)', fontWeight:'500', textTransform:'uppercase', letterSpacing:'0.04em', whiteSpace:'nowrap' }}>{h}</th>)}
                        </tr></thead>
                        <tbody>
                          {list.map((p:any) => (
                            <tr key={p.id} style={{ borderTop:'1px solid var(--border)' }}>
                              <td style={{ padding:'10px 14px', fontSize:'13px', color:'var(--text-1)' }}>{p.name}</td>
                              <td style={{ padding:'10px 14px', fontSize:'12px', color:'var(--text-2)' }}>{p.category || '—'}</td>
                              <td style={{ padding:'10px 14px', fontSize:'12px', color:'var(--text-2)' }}>{p.ministry?.name || '—'}</td>
                              <td style={{ padding:'10px 14px', fontSize:'13px', color:'var(--low)', textAlign:'right', fontFamily:'var(--font-mono)' }}>{p.acquisition_value != null ? fmtBRL(valorAtual(p)) : '—'}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )
                })()}
              </div>

            </div>
            )
          )}
        </>
      )}
      </>
      )}
    </div>
  )
}

export default function Page() {
  return <Suspense fallback={null}><RelatoriosPage /></Suspense>
}
