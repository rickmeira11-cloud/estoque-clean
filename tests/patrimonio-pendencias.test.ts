import { describe, it, expect } from 'vitest'
import { pendenciasPatrimonio } from '@/lib/patrimonio-pendencias'

const agora = new Date(2026, 11, 16, 9, 0)
describe('pendenciasPatrimonio', () => {
  it('lista só vencidos, do mais atrasado ao menos, sem responsável', () => {
    const r = pendenciasPatrimonio(
      [{ next_maintenance_date: '2026-12-10', patrimonio: { name: 'Projetor' } }, { next_maintenance_date: '2026-12-16', patrimonio: { name: 'Som' } }, { next_maintenance_date: '2027-01-01', patrimonio: { name: 'Mesa' } }],
      [{ expected_return_date: '2026-11-30', patrimonio: { name: 'Câmera' } }, { expected_return_date: null, patrimonio: { name: 'Cabo' } }],
      agora)
    expect(r).toEqual([
      { bem: 'Câmera', motivo: 'devolucao', dias: 16 },
      { bem: 'Projetor', motivo: 'manutencao', dias: 6 },
    ])
    expect(Object.keys(r[0])).toEqual(['bem', 'motivo', 'dias'])
  })
  it('vazio sem pendências', () => expect(pendenciasPatrimonio([], [], agora)).toEqual([]))
})
