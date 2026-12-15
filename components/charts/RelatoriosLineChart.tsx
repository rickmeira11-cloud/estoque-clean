'use client'
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer,
} from 'recharts'
import { tooltipStyle, tickStyle, gridStroke, legendStyle } from './chart-style'


export default function RelatoriosLineChart({ data }: { data: { label: string; entradas: number; saidas: number }[] }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <LineChart data={data} margin={{ top: 4, right: 16, left: 0, bottom: 4 }}>
        <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false}/>
        <XAxis dataKey="label" tick={tickStyle} axisLine={false} tickLine={false}/>
        <YAxis tick={tickStyle} axisLine={false} tickLine={false} width={32}/>
        <Tooltip contentStyle={tooltipStyle}/>
        <Legend iconType="circle" iconSize={10} wrapperStyle={legendStyle}/>
        <Line type="monotone" dataKey="entradas" name="Entradas" stroke="var(--ok)"    strokeWidth={2} dot={false} activeDot={{ r: 5, strokeWidth: 0 }}/>
        <Line type="monotone" dataKey="saidas"   name="Saídas"   stroke="var(--empty)" strokeWidth={2} dot={false} activeDot={{ r: 5, strokeWidth: 0 }}/>
      </LineChart>
    </ResponsiveContainer>
  )
}
