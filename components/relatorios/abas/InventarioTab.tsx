'use client'
import Card from '@/components/ui/Card'
import StatusBadge from '@/components/ui/StatusBadge'
import type { Produto } from '@/lib/relatorios/agregados'
import type { Ordenacao } from '@/hooks/relatorios/useOrdenacao'
import { toneOf } from './tons'

type Props = { produtos: Produto[]; getQty: (id: string) => number; ordenacao: Ordenacao }

export default function InventarioTab({ produtos, getQty, ordenacao }: Props) {
  return (
    <Card className="ui-panel">
      <div className="ui-panel-head">
        <span className="ui-panel-title">Inventário completo — {produtos.length} produto(s)</span>
      </div>
      <div style={{ overflowX:'auto' }}>
        <table className="ui-plain-table">
          <thead>
            <tr style={{ borderBottom:'1px solid var(--border)' }}>
              {([{l:'Produto',c:'name'},{l:'Categoria',c:'category'},{l:'Qtd',c:'quantity'},{l:'Mínimo',c:'min_stock'},{l:'Status',c:''},{l:'Unidade',c:'unit'},{l:'Tipo',c:'type'},{l:'Último preço',c:'last_purchase_value'},{l:'Valor total',c:''}]).map(({l,c:col})=>(
                <th key={l} onClick={col?()=>ordenacao.alternar(col):undefined} style={{ padding:'10px 14px', textAlign:'left', fontSize:'11px', color:ordenacao.col===col&&col?'var(--brand-light)':'var(--text-3)', fontWeight:'500', textTransform:'uppercase', letterSpacing:'0.04em', whiteSpace:'nowrap', cursor:col?'pointer':'default' }}>{l}{col&&ordenacao.col===col?(ordenacao.dir==='asc'?' ↑':' ↓'):''}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {ordenacao.ordenar(produtos).map(p => {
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
                  <td style={{ padding:'10px 14px' }}><StatusBadge tone={toneOf(sc.c)}>{sc.l}</StatusBadge></td>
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
    </Card>
  )
}
