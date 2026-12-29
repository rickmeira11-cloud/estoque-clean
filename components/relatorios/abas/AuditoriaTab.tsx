'use client'
import Card from '@/components/ui/Card'
import Button from '@/components/ui/Button'
import StatusBadge from '@/components/ui/StatusBadge'
import Icon from '@/components/ui/Icon'
import type { AuditoriaRow } from '@/hooks/relatorios/useAuditoriaReport'

type Props = {
  rows: AuditoriaRow[]
  loading: boolean
  page: number
  setPage: (fn: (p: number) => number) => void
  dateFrom: string
  setDateFrom: (v: string) => void
  dateTo: string
  setDateTo: (v: string) => void
  tamanhoPagina: number
}

const campoData = { padding:'6px 10px', borderRadius:'6px', border:'1px solid var(--border)', background:'var(--bg-3)', color:'var(--text-1)', fontSize:'13px' } as const

export default function AuditoriaTab({ rows, loading, page, setPage, dateFrom, setDateFrom, dateTo, setDateTo, tamanhoPagina }: Props) {
  return (
    <div>
      <div style={{ display:'flex', gap:'10px', marginBottom:'16px', flexWrap:'wrap', alignItems:'flex-end' }}>
        <div>
          <label style={{ display:'block', fontSize:'11px', color:'var(--text-3)', marginBottom:'4px' }}>De</label>
          <input type="date" value={dateFrom} onChange={e=>{ setDateFrom(e.target.value); setPage(() => 0) }} style={campoData}/>
        </div>
        <div>
          <label style={{ display:'block', fontSize:'11px', color:'var(--text-3)', marginBottom:'4px' }}>Até</label>
          <input type="date" value={dateTo} onChange={e=>{ setDateTo(e.target.value); setPage(() => 0) }} style={campoData}/>
        </div>
      </div>
      {loading ? (
        <div className="ui-empty">Carregando...</div>
      ) : rows.length === 0 ? (
        <div className="ui-empty">Nenhum registro encontrado.</div>
      ) : (
        <div style={{ display:'flex', flexDirection:'column', gap:'6px' }}>
          {rows.map(a => (
            <Card key={a.id} style={{ display:'flex', alignItems:'center', gap:'var(--space-3)', padding:'var(--space-3) var(--space-4)' }}>
              <div style={{ width:'32px', height:'32px', borderRadius:'8px', flexShrink:0, display:'flex', alignItems:'center', justifyContent:'center', background:'var(--brand-dim)' }}>
                <span style={{ display:'inline-flex', color:'var(--brand-light)' }}><Icon name="shield" size={14}/></span>
              </div>
              <div style={{ flex:1, minWidth:0 }}>
                <div style={{ fontSize:'13px', fontWeight:'500', color:'var(--text-1)', overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>{a.description || a.action}</div>
                <div style={{ fontSize:'11px', color:'var(--text-3)', marginTop:'2px', display:'flex', gap:'8px' }}>
                  <span>{new Date(a.created_at).toLocaleString('pt-BR',{day:'2-digit',month:'2-digit',year:'2-digit',hour:'2-digit',minute:'2-digit'})}</span>
                  {a.user && <span>· {a.user.name || a.user.email}</span>}
                </div>
              </div>
              <StatusBadge tone="info">{a.entity}</StatusBadge>
            </Card>
          ))}
        </div>
      )}
      <div className="ui-pager">
        <Button size="sm" onClick={() => setPage(p => Math.max(0, p-1))} disabled={page===0}>← Anterior</Button>
        <span className="ui-hint" style={{ margin:0 }}>Pág. {page+1}</span>
        <Button size="sm" onClick={() => setPage(p => p+1)} disabled={rows.length < tamanhoPagina}>Próximo →</Button>
      </div>
    </div>
  )
}
