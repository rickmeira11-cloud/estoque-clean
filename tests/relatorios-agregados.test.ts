import { describe, it, expect } from 'vitest'
import { derivarEstoque, type Movimento, type Produto } from '@/lib/relatorios/agregados'
import { ordenarPor } from '@/lib/relatorios/ordenar'

// Dados inventados; nenhum dado real.
const prod = (id: string, name: string, min: number): Produto => ({ id, name, min_stock: min, category: 'Limpeza', quantity: 0 } as unknown as Produto)
const mov = (id: string, type: string, quantity: number, day: string, name: string, loc: string | null): Movimento => ({
  id, type, quantity, created_at: `${day}T12:00:00Z`, note: null, location_id: loc,
  product: { name, category: 'Limpeza' }, location: loc ? { id: loc, name: loc } : null,
})

const base: Parameters<typeof derivarEstoque>[0] = {
  products: [prod('p1', 'Detergente', 5), prod('p2', 'Arroz', 2)],
  movements: [
    mov('m1', 'in', 10, '2026-12-01', 'Detergente', 'Deposito A'),
    mov('m2', 'out', 4, '2026-12-01', 'Detergente', 'Deposito A'),
    mov('m3', 'out', 7, '2026-12-02', 'Arroz', null),
    mov('m4', 'adjustment', 3, '2026-12-02', 'Arroz', null),
  ],
  yoyMovs: [{ type: 'in', quantity: 5, created_at: '2025-12-01T00:00:00Z' }, { type: 'out', quantity: 0, created_at: '2025-12-02T00:00:00Z' }],
  filterLoc: 'all', filterCat: 'all',
  locBalanceView: [], productsByLoc: {},
}

describe('derivarEstoque', () => {
  const r = derivarEstoque(base)

  it('soma entradas e saídas por dia e por depósito', () => {
    expect(r.locMap).toEqual({ 'Deposito A': { entradas: 10, saidas: 4, total: 14 }, 'Sem depósito': { entradas: 0, saidas: 7, total: 7 } })
    expect(r.lineData.map(d => [d.entradas, d.saidas])).toEqual([[10, 4], [0, 7]])
  })
  it('ranking ignora ajustes e ordena do maior para o menor', () => {
    expect(r.prodMap).toEqual({ Detergente: 14, Arroz: 7 })
    expect(r.rankingData.map(x => x.name)).toEqual(['Detergente', 'Arroz'])
  })
  it('variação ano a ano: sem base anterior vira null, com base calcula %', () => {
    expect(r.yoyCompare.pctEntradas).toBe(100)
    expect(r.yoyCompare.pctSaidas).toBeNull()
  })
  it('zero contra zero é 0%', () => {
    const z = derivarEstoque({ ...base, movements: [], yoyMovs: [] })
    expect(z.yoyCompare.pctEntradas).toBe(0)
    expect(z.yoyCompare.pctSaidas).toBe(0)
  })
  it('nomes longos são abreviados nos gráficos', () => {
    const z = derivarEstoque({ ...base, movements: [mov('m9', 'in', 1, '2026-12-03', 'Produto com nome muito comprido', 'Deposito com nome bem comprido')] })
    expect(z.rankingData[0].name).toBe('Produto com nome…')
    expect(z.locData[0].name).toBe('Deposito com…')
  })
})

describe('ordenarPor', () => {
  const dados = [{ n: 'b', q: 2 }, { n: 'a', q: 10 }, { n: 'c', q: 1 }]
  it('sem coluna devolve a mesma lista', () => { expect(ordenarPor(dados, '', 'asc')).toBe(dados) })
  it('texto asc/desc e número pela diferença, sem alterar a original', () => {
    expect(ordenarPor(dados, 'n', 'asc').map(d => d.n)).toEqual(['a', 'b', 'c'])
    expect(ordenarPor(dados, 'q', 'desc').map(d => d.q)).toEqual([10, 2, 1])
    expect(dados.map(d => d.n)).toEqual(['b', 'a', 'c'])
  })
})
