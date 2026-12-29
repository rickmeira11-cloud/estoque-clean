'use client'
import Card from '@/components/ui/Card'
import type { ReportTab } from '@/lib/relatorios/abas'

const COM_FILTROS: ReportTab[] = ['inventario', 'movimentacoes', 'criticos', 'consumo', 'depositos', 'fornecedores']
const COM_PERIODO: ReportTab[] = ['movimentacoes', 'consumo', 'depositos', 'fornecedores']

type Props = {
  tab: ReportTab
  dateFrom: string; setDateFrom: (v: string) => void
  dateTo: string; setDateTo: (v: string) => void
  filterCat: string; setFilterCat: (v: string) => void
  filterLoc: string; setFilterLoc: (v: string) => void
  categories: string[]
  locations: { id: string; name: string }[]
  count: number
}

// Filtros externos (período, categoria, depósito) — só aparecem nas abas que os usam
export default function FiltrosEstoque({ tab, dateFrom, setDateFrom, dateTo, setDateTo, filterCat, setFilterCat, filterLoc, setFilterLoc, categories, locations, count }: Props) {
  if (!COM_FILTROS.includes(tab)) return null
  return (
    <Card className="ui-mb">
      <div className="ui-filters report-filters" style={{ alignItems:'flex-end', marginBottom:0 }}>
        {COM_PERIODO.includes(tab) && (
          <>
            <div><label className="ui-label">De</label><input type="date" value={dateFrom} onChange={e=>setDateFrom(e.target.value)}/></div>
            <div><label className="ui-label">Até</label><input type="date" value={dateTo} onChange={e=>setDateTo(e.target.value)}/></div>
          </>
        )}
        {tab !== 'fornecedores' && <>
        <div><label className="ui-label">Categoria</label>
          <select value={filterCat} onChange={e=>setFilterCat(e.target.value)}>
            <option value="all">Todas as categorias</option>
            {categories.map(c=><option key={c} value={c}>{c}</option>)}
          </select>
        </div>
        <div><label className="ui-label">Depósito</label>
          <select value={filterLoc} onChange={e=>setFilterLoc(e.target.value)}>
            <option value="all">Todos os depósitos</option>
            {locations.map(l=><option key={l.id} value={l.name}>{l.name}</option>)}
          </select>
        </div>
        <div style={{ display:'flex', flexDirection:'column', justifyContent:'flex-end' }}>
          <label className="ui-label">&nbsp;</label>
          <div className="ui-hint" style={{ padding:'10px 0', margin:0 }}>{count} registro(s)</div>
        </div>
        </>}
      </div>
    </Card>
  )
}
