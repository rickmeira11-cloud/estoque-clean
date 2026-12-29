'use client'
import Card from '@/components/ui/Card'
import Icon from '@/components/ui/Icon'
import type { PrecoRow } from '@/hooks/relatorios/usePrecosReport'

type Props = {
  rows: PrecoRow[]
  totalEntradas: number
  loading: boolean
  produto: string
  setProduto: (id: string) => void
}

export default function PrecosTab({ rows, totalEntradas, loading, produto, setProduto }: Props) {
  return (
    <div>
      <div style={{ display:'flex', gap:'10px', marginBottom:'16px', flexWrap:'wrap', alignItems:'center' }}>
        <div>
          <label style={{ display:'block', fontSize:'11px', color:'var(--text-3)', marginBottom:'4px' }}>Produto</label>
          <select value={produto} onChange={e=>{ setProduto(e.target.value) }} style={{ padding:'6px 10px', borderRadius:'6px', border:'1px solid var(--border)', background:'var(--bg-3)', color:'var(--text-1)', fontSize:'13px' }}>
            <option value="all">Todos os produtos</option>
            {[...new Set(rows.map(r => r.product?.id).filter(Boolean))].map(id => {
              const name = rows.find(r => r.product?.id === id)?.product?.name || id
              return <option key={id} value={id}>{name}</option>
            })}
          </select>
        </div>
      </div>
      {loading ? (
        <div className="ui-empty">Carregando...</div>
      ) : rows.length === 0 ? (
        <div className="ui-empty">
          <div style={{ marginBottom:'12px' }}><Icon name="money" size={32}/></div>
          <div>Nenhuma entrada com valor registrado.</div>
          <div style={{ fontSize:'12px', color:'var(--text-3)', marginTop:'6px' }}>Informe o valor unitário ao registrar entradas.</div>
        </div>
      ) : (
        <Card className="ui-panel">
          <div style={{ padding:'10px 16px', fontSize:'12px', color:'var(--text-3)', borderBottom:'1px solid var(--border)', background:'var(--bg-3)' }}>
            Baseado em {rows.length} de {totalEntradas} entrada{totalEntradas !== 1 ? 's' : ''} com preço informado ({totalEntradas ? ((rows.length / totalEntradas) * 100).toFixed(0) : 0}%)
          </div>
          <table className="ui-plain-table">
            <thead>
              <tr style={{ borderBottom:'1px solid var(--border)', background:'var(--bg-3)' }}>
                {['Data','Produto','Fornecedor','Qtd','Valor unit.','Total'].map(h => (
                  <th key={h}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map(r => (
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
                  Total de {rows.length} compra(s)
                </td>
                <td style={{ padding:'10px 14px', fontSize:'13px', fontWeight:'700', color:'var(--ok)', fontFamily:'var(--font-mono)' }}>
                  R$ {(rows.reduce((s,r)=>s+Number(r.unit_cost),0)/rows.length).toFixed(2)} (média)
                </td>
                <td style={{ padding:'10px 14px', fontSize:'13px', fontWeight:'700', color:'var(--brand-light)', fontFamily:'var(--font-mono)' }}>
                  R$ {rows.reduce((s,r)=>s+(r.quantity*Number(r.unit_cost)),0).toFixed(2)}
                </td>
              </tr>
            </tfoot>
          </table>
        </Card>
      )}
    </div>
  )
}
