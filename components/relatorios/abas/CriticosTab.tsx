'use client'
import Card from '@/components/ui/Card'
import StatusBadge from '@/components/ui/StatusBadge'
import type { Produto } from '@/lib/relatorios/agregados'
import type { Ordenacao } from '@/hooks/relatorios/useOrdenacao'
import { toneOf } from './tons'

type Props = { critical: Produto[]; getQty: (id: string) => number; ordenacao: Ordenacao }

export default function CriticosTab({ critical, getQty, ordenacao }: Props) {
  return (
    <Card className="ui-panel">
      <div className="ui-panel-head">
        <span className="ui-panel-title">Itens críticos — {critical.length} produto(s)</span>
        <span style={{ fontSize:'12px', color:'var(--empty)' }}>{critical.filter(p=>getQty(p.id)===0).length} zerado(s)</span>
      </div>
      {critical.length === 0 ? (
        <div className="ui-empty">Nenhum item crítico — estoque em ordem</div>
      ) : (
        <div style={{ overflowX:'auto' }}>
          <table className="ui-plain-table">
            <thead>
              <tr style={{ borderBottom:'1px solid var(--border)' }}>
                {['Produto','Categoria','Qtd atual','Mínimo','Diferença','Status'].map(h=>(
                  <th key={h}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {ordenacao.ordenar(critical).map(p => {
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
                    <td style={{ padding:'10px 14px' }}><StatusBadge tone={toneOf(sc.c)}>{sc.l}</StatusBadge></td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  )
}
