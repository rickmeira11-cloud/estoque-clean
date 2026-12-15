import { describe, it, expect } from 'vitest'
import { saldoDoProduto, filtrarMovimentacoes, filtrarProdutos } from '@/lib/estoque-filtros'

const produtos = [
  { id: 'p1', quantity: 10, category: 'Limpeza' },
  { id: 'p2', quantity: 4, category: 'Copa' },
  { id: 'p3', quantity: 0, category: 'Copa' },
]
const saldos = [
  { product_id: 'p1', location_name: 'Depósito A', location_quantity: 7 },
  { product_id: 'p1', location_name: 'Depósito B', location_quantity: 3 },
  { product_id: 'p2', location_name: 'Depósito B', location_quantity: 4 },
]

describe('saldoDoProduto (saldo conforme o depósito escolhido)', () => {
  it('sem filtro usa o total do produto', () => expect(saldoDoProduto('p1', 'all', produtos, saldos)).toBe(10))
  it('com depósito usa só o saldo dele', () => {
    expect(saldoDoProduto('p1', 'Depósito A', produtos, saldos)).toBe(7)
    expect(saldoDoProduto('p1', 'Depósito B', produtos, saldos)).toBe(3)
  })
  it('produto sem linha no depósito vale 0 (não herda o total)', () => expect(saldoDoProduto('p2', 'Depósito A', produtos, saldos)).toBe(0))
  it('produto inexistente vale 0', () => expect(saldoDoProduto('zz', 'all', produtos, saldos)).toBe(0))
  it('saldos por depósito somam o total', () => {
    const soma = ['Depósito A', 'Depósito B'].reduce((s, d) => s + saldoDoProduto('p1', d, produtos, saldos), 0)
    expect(soma).toBe(saldoDoProduto('p1', 'all', produtos, saldos))
  })
})

describe('filtrarProdutos', () => {
  const porDeposito = { 'Depósito A': new Set(['p1']), 'Depósito B': new Set(['p1', 'p2']) }
  it('sem filtros devolve todos', () => expect(filtrarProdutos(produtos, 'all', 'all', porDeposito)).toHaveLength(3))
  it('por depósito mostra só quem tem saldo lá', () =>
    expect(filtrarProdutos(produtos, 'all', 'Depósito B', porDeposito).map(p => p.id)).toEqual(['p1', 'p2']))
  it('depósito sem nenhum produto devolve vazio', () => expect(filtrarProdutos(produtos, 'all', 'Depósito C', porDeposito)).toEqual([]))
  it('categoria e depósito combinam', () =>
    expect(filtrarProdutos(produtos, 'Copa', 'Depósito B', porDeposito).map(p => p.id)).toEqual(['p2']))
})

describe('filtrarMovimentacoes', () => {
  const movs = [
    { id: 1, location: { name: 'Depósito A' }, product: { category: 'Limpeza' } },
    { id: 2, location: { name: 'Depósito B' }, product: { category: 'Copa' } },
    { id: 3, location: null, product: { category: 'Copa' } },
  ]
  it('sem filtros devolve todas', () => expect(filtrarMovimentacoes(movs, 'all', 'all')).toHaveLength(3))
  it('depósito inclui as do depósito e as sem depósito', () =>
    expect(filtrarMovimentacoes(movs, 'Depósito A', 'all').map(m => m.id)).toEqual([1, 3]))
  it('categoria filtra', () => expect(filtrarMovimentacoes(movs, 'all', 'Copa').map(m => m.id)).toEqual([2, 3]))
})
