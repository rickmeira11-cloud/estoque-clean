import { describe, it, expect } from 'vitest'
import { avisoEstoqueParado, diasDesde } from '@/lib/estoque-parado'

const agora = new Date(2026, 11, 16, 10, 0) // 16/12/2026 local
describe('estoque parado', () => {
  it('conta dias corridos ignorando hora', () => {
    expect(diasDesde(new Date(2026, 10, 8, 23, 0).toISOString(), agora)).toBe(38)
    expect(diasDesde(new Date(2026, 11, 16, 1, 0).toISOString(), agora)).toBe(0)
  })
  it('sem aviso até 29 dias, avisa a partir de 30', () => {
    expect(avisoEstoqueParado(new Date(2026, 10, 17).toISOString(), agora)).toBeNull()
    expect(avisoEstoqueParado(new Date(2026, 10, 16).toISOString(), agora)).toContain('há 30 dias')
  })
  it('sem nenhuma movimentação', () => expect(avisoEstoqueParado(null, agora)).toContain('Nenhuma movimentação'))
  it('mostra a data da última', () => expect(avisoEstoqueParado(new Date(2026, 10, 8).toISOString(), agora)).toContain('08/11/2026'))
})
