'use client'
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer,
} from 'recharts'
import { tooltipStyle, tickStyle, gridStroke, legendStyle } from './chart-style'

const COLORS = ['var(--brand)', 'var(--ok)', 'var(--low)', 'var(--info)', 'var(--empty)']

export default function IgrejaTrendLineChart({
  data, lines,
}: {
  data: Record<string, any>[]
  lines: { key: string; label: string; color?: string; dashed?: boolean }[]
}) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <LineChart data={data} margin={{ top: 4, right: 28, left: 0, bottom: 4 }}>
        <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false}/>
        <XAxis dataKey="label" tick={tickStyle} axisLine={false} tickLine={false} interval={data.length <= 12 ? 0 : 'preserveStartEnd'}/>
        <YAxis tick={tickStyle} axisLine={false} tickLine={false} width={32}/>
        <Tooltip contentStyle={tooltipStyle}/>
        <Legend iconType="circle" iconSize={10} wrapperStyle={legendStyle}/>
        {lines.map((l, i) => (
          <Line key={l.key} type="monotone" dataKey={l.key} name={l.label} stroke={l.color ?? COLORS[i % COLORS.length]} strokeDasharray={l.dashed ? '5 3' : undefined} strokeWidth={2} dot={false} activeDot={{ r: 5, strokeWidth: 0 }}/>
        ))}
      </LineChart>
    </ResponsiveContainer>
  )
}
