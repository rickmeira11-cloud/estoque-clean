'use client'
import type { RefObject } from 'react'
import dynamic from 'next/dynamic'
import Card from '@/components/ui/Card'
import type { EstoqueDerivado } from '@/lib/relatorios/agregados'

const RelatoriosDepositsChart = dynamic(() => import('@/components/charts/RelatoriosDepositsChart'), { ssr: false })

type Props = {
  locData: EstoqueDerivado['locData']
  locMap: EstoqueDerivado['locMap']
  chartRef: RefObject<HTMLDivElement | null>
}

export default function DepositosTab({ locData, locMap, chartRef }: Props) {
  return (
    <div style={{ display:'flex', flexDirection:'column', gap:'14px' }}>
      {locData.length > 0 && (
        <Card>
          <div className="ui-panel-title ui-mb">Movimentações por depósito</div>
          <div ref={chartRef} style={{ height: 240 }}>
            <RelatoriosDepositsChart data={locData}/>
          </div>
        </Card>
      )}
      <Card className="ui-panel">
        <div className="ui-panel-head">
          <span className="ui-panel-title">Resumo por depósito</span>
        </div>
        {Object.keys(locMap).length === 0 ? (
          <div className="ui-empty">Nenhuma movimentação com depósito no período</div>
        ) : (
          <table className="ui-plain-table">
            <thead>
              <tr style={{ borderBottom:'1px solid var(--border)' }}>
                {['Depósito','Entradas','Saídas','Total'].map(h=>(
                  <th key={h}>{h}</th>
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
      </Card>
    </div>
  )
}
