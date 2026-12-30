'use client'
import { Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { Linha, Medida } from '@/lib/relatorio-publico/visoes'

const CORES = ['var(--brand)', 'var(--ok)', 'var(--low)', 'var(--info)']
const tooltipStyle = { background: 'var(--bg-2)', border: '1px solid var(--border-md)', borderRadius: '8px', fontSize: '12px', color: 'var(--text-1)' }
const eixo = { fontSize: 11, fill: 'var(--text-3)' }
const curto = (s: string) => (s.length > 14 ? s.slice(0, 13) + '…' : s)

export default function Grafico({ linhas, medidas, tipo }: { linhas: Linha[]; medidas: Medida[]; tipo: 'barras' | 'linha' }) {
  const comum = { data: linhas, margin: { top: 8, right: 12, left: 0, bottom: 4 } }
  const grade = <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
  const x = <XAxis dataKey="nome" tick={eixo} axisLine={false} tickLine={false} interval="preserveStartEnd" tickFormatter={curto} />
  const y = <YAxis tick={eixo} axisLine={false} tickLine={false} width={36} allowDecimals={false} />
  const dicas = <><Tooltip contentStyle={tooltipStyle} /><Legend wrapperStyle={{ fontSize: 12 }} /></>
  return (
    <div style={{ width: '100%', height: 260 }}>
      <ResponsiveContainer width="100%" height="100%">
        {tipo === 'barras' ? (
          <BarChart {...comum}>{grade}{x}{y}{dicas}
            {medidas.map((md, i) => <Bar key={md.key} dataKey={md.key} name={md.label} fill={CORES[i % CORES.length]} radius={[4, 4, 0, 0]} />)}
          </BarChart>
        ) : (
          <LineChart {...comum}>{grade}{x}{y}{dicas}
            {medidas.map((md, i) => <Line key={md.key} type="monotone" dataKey={md.key} name={md.label} stroke={CORES[i % CORES.length]} strokeWidth={2} dot={linhas.length < 25} connectNulls={false} />)}
          </LineChart>
        )}
      </ResponsiveContainer>
    </div>
  )
}
