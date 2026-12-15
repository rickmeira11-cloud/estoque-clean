'use client'
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
} from 'recharts'
import { tooltipStyle, tickStyle, gridStroke, legendStyle } from './chart-style'


type LocEntry = { name: string; entradas: number; saidas: number }

export default function RelatoriosDepositsChart({ data }: { data: LocEntry[] }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data}>
        <CartesianGrid strokeDasharray="3 3" stroke={gridStroke}/>
        <XAxis dataKey="name" tick={tickStyle} axisLine={false} tickLine={false}/>
        <YAxis tick={tickStyle} axisLine={false} tickLine={false}/>
        <Tooltip contentStyle={tooltipStyle}/>
        <Bar dataKey="entradas" name="Entradas" fill="var(--ok)"    radius={[4, 4, 0, 0]}/>
        <Bar dataKey="saidas"   name="Saídas"   fill="var(--empty)" radius={[4, 4, 0, 0]}/>
      </BarChart>
    </ResponsiveContainer>
  )
}
