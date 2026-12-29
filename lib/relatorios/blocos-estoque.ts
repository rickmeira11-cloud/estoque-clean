// Relatório completo da área Estoque: monta os blocos (um por aba) que vão para o mesmo Excel/PDF.
// Relê do banco o que depende só do período/igreja; o que já está na tela (inventário, críticos, movimentações...) vem pronto.
import { createClient } from '@/lib/supabase/client'
import { agruparPorFornecedor, formatarCnpj } from '@/lib/fornecedores'
import { valorAtual } from '@/lib/patrimonio-calc'
import type { ReportBlock } from '@/lib/report-export'
import { fmtBRL } from './formato'
import { buscarComprasFornecedor } from './compras-fornecedor'
import type { ReportTab } from './abas'
import type { EstoqueDerivado } from './agregados'
import type { ItemRankingManutencao } from './patrimonio'

export type ContextoBlocos = {
  churchId: string
  tab: ReportTab
  dateFrom: string
  dateTo: string
  minPeriod: string
  eventosPeriod: string
  auditDateFrom: string
  auditDateTo: string
  patrManutRanking: ItemRankingManutencao[]
  estoque: Pick<EstoqueDerivado, 'getQty' | 'filteredProds' | 'critical' | 'filteredMovs' | 'locMap' | 'prodMap' | 'yoyCompare'>
  consumoChart: HTMLElement | null
  depositosChart: HTMLElement | null
}

const diasAtras = (dias: string) => { const d = new Date(); d.setDate(d.getDate() - parseInt(dias)); return d.toISOString() }

export async function construirBlocosEstoque(c: ContextoBlocos): Promise<ReportBlock[]> {
  const sb = createClient()
  const church_id = c.churchId
  const { getQty, filteredProds, critical, filteredMovs, locMap, prodMap, yoyCompare } = c.estoque

  const [{ data: minData }, { data: evData }, { data: precosData }, { data: auditData }, { data: patrData }] = await Promise.all([
    sb.from('stock_movements').select('quantity,ministry:ministries(id,name),product:products(name,category)')
      .eq('church_id', church_id).eq('type', 'out').not('ministry_id', 'is', null)
      .gte('created_at', diasAtras(c.minPeriod)),
    sb.from('stock_movements').select('quantity,event:events(id,name,event_date),product:products(name,category)')
      .eq('church_id', church_id).eq('type', 'out').not('event_id', 'is', null)
      .gte('created_at', diasAtras(c.eventosPeriod)),
    sb.from('stock_movements').select('id,unit_cost,supplier,quantity,created_at,product:products(id,name,category)')
      .eq('church_id', church_id).eq('type', 'in').not('unit_cost', 'is', null).order('created_at', { ascending: false }).limit(200),
    sb.from('audit_log').select('id,action,entity,description,created_at,user:profiles(name,email)')
      .eq('church_id', church_id).gte('created_at', c.auditDateFrom).lte('created_at', c.auditDateTo + 'T23:59:59.999Z').order('created_at', { ascending: false }).limit(500),
    sb.from('patrimonio').select('*,ministry:ministries(name)').eq('church_id', church_id).eq('is_active', true),
  ])

  const minMap: Record<string, { name: string; produtos: Record<string, number> }> = {}
  ;(minData || []).forEach(m => {
    const key = m.ministry?.id || 'none'
    if (!minMap[key]) minMap[key] = { name: m.ministry?.name || 'Sem ministério', produtos: {} }
    const prod = m.product?.name || 'Desconhecido'
    minMap[key].produtos[prod] = (minMap[key].produtos[prod] || 0) + m.quantity
  })

  const evMap: Record<string, { name: string; date: string | null; produtos: Record<string, number> }> = {}
  ;(evData || []).forEach(m => {
    const key = m.event?.id || 'none'
    if (!evMap[key]) evMap[key] = { name: m.event?.name || 'Sem evento', date: m.event?.event_date || null, produtos: {} }
    const prod = m.product?.name || 'Desconhecido'
    evMap[key].produtos[prod] = (evMap[key].produtos[prod] || 0) + m.quantity
  })

  const patrItemsFresh = patrData || []
  const patrPorCategoriaFresh = Object.values(patrItemsFresh.reduce((acc, p) => {
    const cat = p.category || 'Sem categoria'
    if (!acc[cat]) acc[cat] = { categoria: cat, qtd: 0, atual: 0 }
    acc[cat].qtd++; acc[cat].atual += valorAtual(p)
    return acc
  }, {} as Record<string, { categoria: string; qtd: number; atual: number }>))

  // Fornecedores no período De/Até da tela; falha de leitura interrompe a exportação em vez de sair incompleta
  const forn = await buscarComprasFornecedor(sb, church_id, c.dateFrom, c.dateTo)
  if (forn.error) throw new Error('Fornecedores: ' + forn.error)
  const fornGruposExport = agruparPorFornecedor(forn.rows)

  return [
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
      rows: filteredMovs.map(m => ({ date: new Date(m.created_at).toLocaleDateString('pt-BR'), name: m.product?.name || '—', type: m.type === 'in' ? 'Entrada' : m.type === 'out' ? 'Saída' : 'Ajuste', qty: m.quantity, loc: m.location?.name || '—' })),
    },
    {
      title: 'Depósitos',
      columns: [{ key: 'loc', label: 'Depósito' }, { key: 'entradas', label: 'Entradas' }, { key: 'saidas', label: 'Saídas' }, { key: 'total', label: 'Total' }],
      rows: Object.entries(locMap).map(([loc, d]) => ({ loc, entradas: d.entradas, saidas: d.saidas, total: d.total })),
      chartElement: c.tab === 'depositos' ? c.depositosChart : null,
    },
    {
      title: 'Consumo',
      columns: [{ key: 'name', label: 'Produto' }, { key: 'qty', label: 'Total movimentado' }],
      rows: Object.entries(prodMap).sort(([, a], [, b]) => b - a).map(([name, qty]) => ({ name, qty })),
      chartElement: c.tab === 'consumo' ? c.consumoChart : null,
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
      rows: (precosData || []).map(r => ({ date: new Date(r.created_at).toLocaleDateString('pt-BR'), name: r.product?.name || '—', supplier: r.supplier || '—', qty: r.quantity, unit: 'R$ ' + Number(r.unit_cost).toFixed(2) })),
    },
    {
      title: 'Fornecedores',
      columns: [{ key: 'name', label: 'Fornecedor' }, { key: 'cnpj', label: 'CNPJ/CPF' }, { key: 'origem', label: 'Identificação' }, { key: 'notas', label: 'Notas' }, { key: 'lanc', label: 'Lançamentos' }, { key: 'total', label: 'Total gasto' }],
      rows: fornGruposExport.map(g => ({ name: g.nome, cnpj: g.cnpj ? formatarCnpj(g.cnpj) : '—', origem: g.comCnpj ? 'Com CNPJ (NF-e)' : 'Só nome (manual)', notas: g.notas, lanc: g.lancamentos, total: 'R$ ' + g.total.toFixed(2) })),
      summary: [{ name: 'Total', total: 'R$ ' + fornGruposExport.reduce((a, g) => a + g.total, 0).toFixed(2) }],
    },
    {
      title: 'Auditoria',
      columns: [{ key: 'date', label: 'Data' }, { key: 'action', label: 'Ação' }, { key: 'entity', label: 'Entidade' }, { key: 'desc', label: 'Descrição' }],
      rows: (auditData || []).map(a => ({ date: new Date(a.created_at).toLocaleString('pt-BR'), action: a.action, entity: a.entity, desc: a.description || '—' })),
    },
    {
      title: 'Patrimônio por categoria',
      columns: [{ key: 'categoria', label: 'Categoria' }, { key: 'qtd', label: 'Qtd' }, { key: 'atual', label: 'Valor atual' }],
      rows: patrPorCategoriaFresh.map(cat => ({ categoria: cat.categoria, qtd: cat.qtd, atual: fmtBRL(cat.atual) })),
    },
    {
      title: 'Bens com manutenção recorrente',
      columns: [{ key: 'name', label: 'Bem' }, { key: 'category', label: 'Categoria' }, { key: 'count', label: 'Manutenções' }],
      rows: c.patrManutRanking,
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
}
