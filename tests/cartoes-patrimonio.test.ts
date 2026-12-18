// Fuso do Brasil: o erro antigo (new Date('YYYY-MM-DD') = meia-noite UTC) só aparece com fuso atrás de UTC.
process.env.TZ = 'America/Sao_Paulo'

import { describe, it, expect } from 'vitest'
import { contarDevolucoesVencidas, contarManutencoes } from '@/lib/patrimonio-pendencias'

const agora = new Date(2026, 11, 18, 10, 0) // 18/12/2026, 10h local
const m = (d: string | null) => ({ next_maintenance_date: d })
const e = (d: string | null) => ({ expected_return_date: d })

describe('cartões de manutenção e devolução (dia local)', () => {
  it('manutenção que vence HOJE não é vencida: é próxima', () => {
    expect(contarManutencoes([m('2026-12-18')], agora)).toEqual({ vencidas: 0, proximas: 1 })
  })
  it('ontem é vencida; amanhã e daqui a 30 dias são próximas; 31 dias não conta', () => {
    expect(contarManutencoes([m('2026-12-17')], agora)).toEqual({ vencidas: 1, proximas: 0 })
    expect(contarManutencoes([m('2026-12-19'), m('2027-01-17')], agora)).toEqual({ vencidas: 0, proximas: 2 })
    expect(contarManutencoes([m('2027-01-18')], agora)).toEqual({ vencidas: 0, proximas: 0 })
  })
  it('sem data não conta; lista vazia dá zero', () => {
    expect(contarManutencoes([m(null)], agora)).toEqual({ vencidas: 0, proximas: 0 })
    expect(contarManutencoes([], agora)).toEqual({ vencidas: 0, proximas: 0 })
  })
  it('devolução prevista para hoje não está atrasada; ontem está', () => {
    expect(contarDevolucoesVencidas([e('2026-12-18'), e('2026-12-19'), e(null)], agora)).toBe(0)
    expect(contarDevolucoesVencidas([e('2026-12-17'), e('2026-12-01'), e('2026-12-18')], agora)).toBe(2)
  })
  it('mesmo à 0h05 e às 23h55 o resultado é o mesmo (não depende da hora)', () => {
    for (const hora of [[0, 5], [23, 55]]) {
      const t = new Date(2026, 11, 18, hora[0], hora[1])
      expect(contarManutencoes([m('2026-12-18'), m('2026-12-17')], t)).toEqual({ vencidas: 1, proximas: 1 })
    }
  })
  it('reproduz o erro antigo no fuso do Brasil (só vale quando o TZ foi aplicado)', () => {
    const fusoAtras = new Date(2026, 11, 18).getTimezoneOffset() > 0
    const hoje0 = new Date(agora); hoje0.setHours(0, 0, 0, 0)
    const antigaVencida = new Date('2026-12-18') < hoje0 // meia-noite UTC < meia-noite local
    if (fusoAtras) expect(antigaVencida).toBe(true) // antes, o que vencia hoje virava "vencida"
    expect(contarManutencoes([m('2026-12-18')], agora).vencidas).toBe(0)
  })
})
