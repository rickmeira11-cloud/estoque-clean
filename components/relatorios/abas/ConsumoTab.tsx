'use client'
import type { RefObject } from 'react'
import dynamic from 'next/dynamic'
import Card from '@/components/ui/Card'
import type { EstoqueDerivado } from '@/lib/relatorios/agregados'

const RelatoriosLineChart = dynamic(() => import('@/components/charts/RelatoriosLineChart'), { ssr: false })
const RelatoriosBarChart  = dynamic(() => import('@/components/charts/RelatoriosBarChart'),  { ssr: false })

type Props = {
  lineData: EstoqueDerivado['lineData']
  rankingData: EstoqueDerivado['rankingData']
  prodMap: EstoqueDerivado['prodMap']
  colors: string[]
  chartRef: RefObject<HTMLDivElement | null>
}

export default function ConsumoTab({ lineData, rankingData, prodMap, colors, chartRef }: Props) {
  return (
    <div style={{ display:'flex', flexDirection:'column', gap:'14px' }}>
      {/* Gráfico de linha */}
      {lineData.length > 0 && (
        <Card>
          <div className="ui-panel-title ui-mb">Entradas vs Saídas por dia</div>
          <div style={{ height: 220 }}>
            <RelatoriosLineChart data={lineData}/>
          </div>
        </Card>
      )}
      {/* Ranking */}
      {rankingData.length > 0 && (
        <Card>
          <div className="ui-panel-title ui-mb">Ranking — produtos mais movimentados</div>
          <div ref={chartRef} style={{ height: 280 }}>
            <RelatoriosBarChart
              data={rankingData.map((r, i) => ({ ...r, value: r.total, fill: colors[i % colors.length] }))}
              layout="vertical"
              barSize={20}
            />
          </div>
          {/* Tabela ranking */}
          <div style={{ marginTop:'14px', overflowX:'auto' }}>
            <table className="ui-plain-table">
              <thead>
                <tr style={{ borderBottom:'1px solid var(--border)' }}>
                  {['#','Produto','Total movimentado'].map(h=>(
                    <th key={h}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {Object.entries(prodMap).sort(([,a],[,b])=>b-a).map(([nome,qtd],i)=>(
                  <tr key={nome} style={{ borderBottom:'1px solid var(--border)' }}>
                    <td style={{ padding:'8px 14px', fontSize:'12px', color:'var(--text-3)', fontFamily:'var(--font-mono)', width:'40px' }}>#{i+1}</td>
                    <td style={{ padding:'8px 14px', fontSize:'13px', fontWeight:'500', color:'var(--text-1)' }}>{nome}</td>
                    <td style={{ padding:'8px 14px', fontSize:'15px', fontWeight:'700', color:colors[i%colors.length], fontFamily:'var(--font-mono)' }}>{qtd}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  )
}
