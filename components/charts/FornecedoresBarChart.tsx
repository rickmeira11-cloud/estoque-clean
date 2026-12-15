'use client'
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Cell, ResponsiveContainer,
} from 'recharts'
import { tooltipStyle, tickStyle, gridStroke } from './chart-style'

type Entry = { name: string; value: number; fill?: string }

const brl = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })

// Top fornecedores por valor gasto (barras horizontais)
export default function FornecedoresBarChart({ data, height }: { data: Entry[]; height: number }) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} layout="vertical" margin={{ top: 4, right: 16, left: 0, bottom: 4 }}>
        <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} horizontal={false} vertical />
        <XAxis type="number" tick={tickStyle} axisLine={false} tickLine={false} tickFormatter={(v: number) => brl(v)} />
        <YAxis type="category" dataKey="name" tick={tickStyle} axisLine={false} tickLine={false} width={130} />
        <Tooltip contentStyle={tooltipStyle} cursor={{ fill: 'var(--border)' }} formatter={(v) => [brl(Number(v)), 'Gasto']} />
        <Bar dataKey="value" barSize={18} radius={[4, 4, 4, 4]}>
          {data.map((e, i) => <Cell key={i} fill={e.fill ?? 'var(--brand)'} />)}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  )
}
