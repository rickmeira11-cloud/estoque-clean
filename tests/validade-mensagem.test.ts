import { describe, it, expect } from 'vitest'
import { diasEntre, hojeSaoPaulo, textoValidade } from '@/lib/validade-mensagem'

const HOJE = '2026-12-18'

describe('textoValidade (mensagem do alerta de estoque)', () => {
  it('vence hoje', () => {
    expect(textoValidade('2026-12-18', HOJE).txt).toBe('vence hoje')
  })
  it('o que venceu ontem ou antes é VENCIDO, em vermelho', () => {
    for (const d of ['2026-12-17', '2026-12-16', '2026-01-01']) {
      expect(textoValidade(d, HOJE)).toEqual({ icon: '🔴', txt: 'VENCIDO' })
    }
  })
  it('o que vence depois conta os dias certos (amanhã = 1, daqui a 7 = 7)', () => {
    expect(textoValidade('2026-12-19', HOJE).txt).toBe('vence em 1 dia(s)')
    expect(textoValidade('2026-12-25', HOJE).txt).toBe('vence em 7 dia(s)')
    expect(textoValidade('2026-12-25', HOJE).icon).toBe('🟠')
  })
  it('virada de mês e de ano', () => {
    expect(diasEntre('2026-12-31', '2027-01-01')).toBe(1)
    expect(diasEntre('2027-03-01', '2027-02-28')).toBe(-1)
  })
  it('a conta antiga (T12:00 + Math.ceil) errava: hoje dava 1 e ontem dava 0', () => {
    const hoje = new Date(2026, 11, 18)
    const antiga = (v: string) => Math.ceil((new Date(v + 'T12:00:00').getTime() - hoje.getTime()) / 86400000)
    expect(antiga('2026-12-18')).toBe(1)
    expect(antiga('2026-12-17') + 0).toBe(0) // Math.ceil(-0.5) dá -0
    expect(diasEntre(HOJE, '2026-12-18')).toBe(0)
    expect(diasEntre(HOJE, '2026-12-17')).toBe(-1)
  })
  it('hojeSaoPaulo usa o dia de São Paulo, não o do servidor (UTC)', () => {
    expect(hojeSaoPaulo(new Date('2026-12-18T02:30:00Z'))).toBe('2026-12-17')
    expect(hojeSaoPaulo(new Date('2026-12-18T07:30:00Z'))).toBe('2026-12-18')
  })
})
