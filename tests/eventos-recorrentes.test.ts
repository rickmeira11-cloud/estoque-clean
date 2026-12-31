import { describe, it, expect } from 'vitest'
import { datasDoHorizonte, deveCriar, HORIZONTE_MINIMO_DIAS, type RegraRecorrente } from '@/lib/eventos-recorrentes'

const semanal = (weekday: number): RegraRecorrente => ({ weekday, frequency: 'semanal', anchor_date: null, month_week: null })

describe('datasDoHorizonte', () => {
  it('vai de amanha ate 7 dias, mesmo com lead_days menor ou ausente', () => {
    for (const lead of [undefined, null, 0, 2]) {
      const d = datasDoHorizonte('2026-12-28', lead)
      expect(d).toHaveLength(HORIZONTE_MINIMO_DIAS)
      expect(d[0]).toBe('2026-12-29')
      expect(d[6]).toBe('2027-01-04')
    }
  })
  it('lead_days maior que 7 amplia o horizonte', () => {
    expect(datasDoHorizonte('2026-12-28', 10)).toHaveLength(10)
  })
  it('atravessa fim de mes e ano bissexto sem pular dia', () => {
    expect(datasDoHorizonte('2028-02-27', 3)).toEqual(['2028-02-28', '2028-02-29', '2028-03-01', '2028-03-02', '2028-03-03', '2028-03-04', '2028-03-05'])
  })
})

describe('deveCriar', () => {
  it('semanal: so no dia da semana da regra', () => {
    expect(deveCriar(semanal(3), '2026-12-30')).toBe(true) // quarta
    expect(deveCriar(semanal(3), '2026-12-31')).toBe(false)
  })
  it('quinzenal: de 14 em 14 dias a partir da ancora, nunca antes dela', () => {
    const r: RegraRecorrente = { weekday: 3, frequency: 'quinzenal', anchor_date: '2026-12-16', month_week: null }
    expect(deveCriar(r, '2026-12-16')).toBe(true)
    expect(deveCriar(r, '2026-12-23')).toBe(false)
    expect(deveCriar(r, '2026-12-30')).toBe(true)
    expect(deveCriar(r, '2026-12-02')).toBe(false)
    expect(deveCriar({ ...r, anchor_date: null }, '2026-12-30')).toBe(false)
  })
  it('mensal: n-esima semana do mes e ultima semana (-1)', () => {
    const quarta = (n: number): RegraRecorrente => ({ weekday: 3, frequency: 'mensal', anchor_date: null, month_week: n })
    expect(deveCriar(quarta(1), '2026-12-02')).toBe(true)
    expect(deveCriar(quarta(1), '2026-12-09')).toBe(false)
    expect(deveCriar(quarta(-1), '2026-12-30')).toBe(true)
    expect(deveCriar(quarta(-1), '2026-12-23')).toBe(false)
  })
  it('frequencia desconhecida nao cria nada', () => {
    expect(deveCriar({ weekday: 3, frequency: 'anual', anchor_date: null, month_week: null }, '2026-12-30')).toBe(false)
  })
  it('segunda e sexta juntas cobrem todos os dias da semana, sem lacuna', () => {
    // Segunda 28/12 e sexta 01/01: com horizonte de 7 dias, cada dia da semana de uma regra semanal aparece pelo menos uma vez
    const vistos = new Set<number>()
    for (const hoje of ['2026-12-28', '2027-01-01']) {
      for (const d of datasDoHorizonte(hoje, 2)) for (let w = 0; w < 7; w++) if (deveCriar(semanal(w), d)) vistos.add(w)
    }
    expect([...vistos].sort()).toEqual([0, 1, 2, 3, 4, 5, 6])
  })
})
