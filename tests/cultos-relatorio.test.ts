import { describe, it, expect } from 'vitest'
import { buildCultoRows, resumoCultos, turno } from '@/lib/cultos-relatorio'

const ev = (id: string, date: string, time: string | null) => ({ id, name: 'Culto', event_date: date, event_time: time })
const v = (event_id: string, field_id: string, value_number: number | null) => ({ event_id, field_id, value_number })
const F = { adultos: 'A', criancas: 'C', servindo: 'S' }

describe('turno', () => {
  it('manhã/tarde/noite/sem horário', () => {
    expect(turno('10:00:00')).toBe('manhã'); expect(turno('15:00')).toBe('tarde'); expect(turno('18:00:00')).toBe('noite'); expect(turno(null)).toBe('')
  })
})

describe('buildCultoRows', () => {
  it('dois cultos no mesmo dia têm rótulos diferentes (dia + turno); dia único fica só com a data', () => {
    const rows = buildCultoRows([ev('2', '2026-12-06', '18:00:00'), ev('1', '2026-12-06', '10:00:00'), ev('3', '2026-12-13', '10:00:00')], [], F)
    expect(rows.map(r => r.label)).toEqual(['06/12 manhã', '06/12 noite', '13/12'])
  })
  it('mesmo dia sem horário: distingue pela ordem', () => {
    const rows = buildCultoRows([ev('1', '2026-12-06', null), ev('2', '2026-12-06', null)], [], F)
    expect(rows.map(r => r.label)).toEqual(['06/12 (1)', '06/12 (2)'])
  })
  it('servindo não informado é null (≠ 0); zero informado continua 0; total não inclui servindo', () => {
    const rows = buildCultoRows(
      [ev('1', '2026-12-06', null), ev('2', '2026-12-13', null), ev('3', '2026-12-20', null)],
      [v('1', 'A', 50), v('1', 'C', 10), v('2', 'A', 60), v('2', 'C', 12), v('2', 'S', 0), v('3', 'A', 70), v('3', 'C', 8), v('3', 'S', 15), v('3', 'S', null)],
      F)
    expect(rows.map(r => r.servindo)).toEqual([null, 0, 15])
    expect(rows.map(r => r.total)).toEqual([60, 72, 78])
  })
  it('sem o campo servindo: tudo null', () => {
    expect(buildCultoRows([ev('1', '2026-12-06', null)], [v('1', 'A', 5)], { adultos: 'A', criancas: 'C' })[0].servindo).toBeNull()
  })
})

describe('resumoCultos', () => {
  const rows = buildCultoRows(
    [ev('1', '2026-12-06', null), ev('2', '2026-12-13', null), ev('3', '2026-12-20', null)],
    [v('1', 'A', 50), v('1', 'C', 10), v('2', 'A', 60), v('2', 'C', 12), v('2', 'S', 0), v('3', 'A', 70), v('3', 'C', 8), v('3', 'S', 15)], F)
  it('média servindo ignora não informado e conta o zero', () => {
    const r = resumoCultos(rows)
    expect(r.mediaServindo).toBe(7.5) // (0 + 15) / 2, o culto sem informação fica fora
    expect(r.cultosComServindo).toBe(2)
  })
  it('total da congregação não muda; total geral só dos cultos com servindo', () => {
    const r = resumoCultos(rows)
    expect(r.totalCongregacao).toBe(60 + 72 + 78)
    expect(r.totalGeral).toBe(72 + 0 + 78 + 15)
  })
  it('nenhum servindo informado: média e total geral são null', () => {
    const r = resumoCultos(buildCultoRows([ev('1', '2026-12-06', null)], [v('1', 'A', 5)], F))
    expect(r.mediaServindo).toBeNull(); expect(r.totalGeral).toBeNull()
  })
})
