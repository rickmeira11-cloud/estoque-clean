import { describe, it, expect } from 'vitest'
import { misturaCriterios, tendenciaPresenca } from '@/lib/presenca-tendencia'

describe('misturaCriterios', () => {
  it('só antes ou só depois de 15/12/2026 não mistura', () => {
    expect(misturaCriterios(['2026-12-13', '2026-12-06'])).toBe(false)
    expect(misturaCriterios(['2026-12-15', '2026-12-20'])).toBe(false)
  })
  it('dos dois lados mistura (15/12 já é o critério novo)', () => {
    expect(misturaCriterios(['2026-12-20', '2026-12-14'])).toBe(true)
    expect(misturaCriterios(['2026-12-15', '2026-12-13'])).toBe(true)
  })
})

describe('tendenciaPresenca', () => {
  it('queda real vira alerta', () => expect(tendenciaPresenca(-35, false)?.tom).toBe('alerta'))
  it('queda com critério misturado não alerta', () => {
    const t = tendenciaPresenca(-35, true)
    expect(t?.tom).toBe('neutro'); expect(t?.texto).toBe('não comparável')
  })
  it('alta com critério misturado também fica neutra', () => expect(tendenciaPresenca(40, true)?.tom).toBe('neutro'))
  it('estável e sem variação', () => {
    expect(tendenciaPresenca(3, false)?.texto).toBe('estável')
    expect(tendenciaPresenca(null, false)).toBeNull()
  })
})
