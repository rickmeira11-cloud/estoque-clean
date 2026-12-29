import { useState } from 'react'
import { ordenarPor } from '@/lib/relatorios/ordenar'

// Coluna e sentido da ordenação. Compartilhados por Inventário, Movimentações e Críticos (trocar de aba mantém a escolha).
export function useOrdenacao() {
  const [col, setCol] = useState('')
  const [dir, setDir] = useState('asc')
  function alternar(c: string) {
    if (col === c) setDir(d => d === 'asc' ? 'desc' : 'asc')
    else { setCol(c); setDir('asc') }
  }
  function ordenar<T extends Record<string, unknown>>(data: T[]) { return ordenarPor(data, col, dir) }
  return { col, dir, alternar, ordenar }
}
export type Ordenacao = ReturnType<typeof useOrdenacao>
