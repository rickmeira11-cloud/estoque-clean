'use client'
import Card from '@/components/ui/Card'
import StatusBadge from '@/components/ui/StatusBadge'
import type { EstoqueDerivado, Movimento } from '@/lib/relatorios/agregados'
import type { Ordenacao } from '@/hooks/relatorios/useOrdenacao'
import { toneOf } from './tons'

type Props = { movs: Movimento[]; yoy: EstoqueDerivado['yoyCompare']; dateFrom: string; dateTo: string; ordenacao: Ordenacao }

const variacao = (pct: number | null) => pct == null ? '—' : `${pct >= 0 ? '+' : ''}${pct.toFixed(0)}%`
const corVariacao = (pct: number | null) => pct == null ? 'var(--text-3)' : pct >= 0 ? 'var(--ok)' : 'var(--empty)'

export default function MovimentacoesTab({ movs, yoy, dateFrom, dateTo, ordenacao }: Props) {
  return (
    <>
      <Card className="ui-panel">
        <div className="ui-panel-head">
          <span className="ui-panel-title">Movimentações — {movs.length} registro(s)</span>
          <div style={{ display:'flex', gap:'16px', fontSize:'12px' }}>
            <span style={{ color:'var(--ok)' }}>↑ {movs.filter(m=>m.type==='in').reduce((a,m)=>a+m.quantity,0)} entradas</span>
            <span style={{ color:'var(--empty)' }}>↓ {movs.filter(m=>m.type==='out').reduce((a,m)=>a+m.quantity,0)} saídas</span>
          </div>
        </div>
        <div style={{ overflowX:'auto' }}>
          <table className="ui-plain-table">
            <thead>
              <tr style={{ borderBottom:'1px solid var(--border)' }}>
                {['Data','Produto','Categoria','Tipo','Qtd','Depósito','Observação'].map(h=>(
                  <th key={h}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {ordenacao.ordenar(movs).map(m => {
                const tc = {in:{l:'Entrada',c:'var(--ok)',b:'var(--ok-dim)'},out:{l:'Saída',c:'var(--empty)',b:'var(--empty-dim)'},adjustment:{l:'Ajuste',c:'var(--info)',b:'var(--info-dim)'}}[m.type as string]||{l:'—',c:'var(--text-2)',b:'transparent'}
                return (
                  <tr key={m.id} style={{ borderBottom:'1px solid var(--border)' }}
                    onMouseEnter={e=>(e.currentTarget.style.background='var(--bg-3)')}
                    onMouseLeave={e=>(e.currentTarget.style.background='transparent')}>
                    <td style={{ padding:'10px 14px', fontSize:'12px', color:'var(--text-3)', fontFamily:'var(--font-mono)', whiteSpace:'nowrap' }}>{new Date(m.created_at).toLocaleString('pt-BR',{day:'2-digit',month:'2-digit',year:'2-digit',hour:'2-digit',minute:'2-digit'})}</td>
                    <td style={{ padding:'10px 14px', fontSize:'13px', fontWeight:'500', color:'var(--text-1)' }}>{m.product?.name||'—'}</td>
                    <td style={{ padding:'10px 14px', fontSize:'12px', color:'var(--text-2)' }}>{m.product?.category||'—'}</td>
                    <td style={{ padding:'10px 14px' }}><StatusBadge tone={toneOf(tc.c)}>{tc.l}</StatusBadge></td>
                    <td style={{ padding:'10px 14px', fontSize:'14px', fontWeight:'700', color:tc.c, fontFamily:'var(--font-mono)' }}>{m.type==='in'?'+':m.type==='out'?'-':''}{m.quantity}</td>
                    <td style={{ padding:'10px 14px', fontSize:'12px', color:'var(--text-2)' }}>{m.location?.name||'—'}</td>
                    <td style={{ padding:'10px 14px', fontSize:'12px', color:'var(--text-3)', maxWidth:'180px', overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>{m.note||'—'}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Variação de movimentação ano a ano */}
      <Card className="ui-panel">
        <div className="ui-panel-head">
          <span className="ui-panel-title">Variação ano a ano — mesmo período ({dateFrom} a {dateTo}) vs ano anterior</span>
        </div>
        <div style={{ overflowX:'auto' }}>
          <table className="ui-plain-table">
            <thead><tr style={{ background:'var(--bg-3)' }}>
              {['Tipo','Período atual','Mesmo período ano anterior','Variação'].map((h,i) => <th key={h} style={{ textAlign:i>=1?'right':'left' }}>{h}</th>)}
            </tr></thead>
            <tbody>
              <tr style={{ borderTop:'1px solid var(--border)' }}>
                <td style={{ padding:'10px 14px', fontSize:'13px', color:'var(--text-1)' }}>Entradas</td>
                <td style={{ padding:'10px 14px', fontSize:'13px', textAlign:'right', fontFamily:'var(--font-mono)' }}>{yoy.atualEntradas}</td>
                <td style={{ padding:'10px 14px', fontSize:'13px', textAlign:'right', fontFamily:'var(--font-mono)', color:'var(--text-3)' }}>{yoy.anteriorEntradas}</td>
                <td style={{ padding:'10px 14px', fontSize:'13px', textAlign:'right', fontWeight:'700', fontFamily:'var(--font-mono)', color: corVariacao(yoy.pctEntradas) }}>
                  {variacao(yoy.pctEntradas)}
                </td>
              </tr>
              <tr style={{ borderTop:'1px solid var(--border)' }}>
                <td style={{ padding:'10px 14px', fontSize:'13px', color:'var(--text-1)' }}>Saídas</td>
                <td style={{ padding:'10px 14px', fontSize:'13px', textAlign:'right', fontFamily:'var(--font-mono)' }}>{yoy.atualSaidas}</td>
                <td style={{ padding:'10px 14px', fontSize:'13px', textAlign:'right', fontFamily:'var(--font-mono)', color:'var(--text-3)' }}>{yoy.anteriorSaidas}</td>
                <td style={{ padding:'10px 14px', fontSize:'13px', textAlign:'right', fontWeight:'700', fontFamily:'var(--font-mono)', color: corVariacao(yoy.pctSaidas) }}>
                  {variacao(yoy.pctSaidas)}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </Card>
    </>
  )
}
