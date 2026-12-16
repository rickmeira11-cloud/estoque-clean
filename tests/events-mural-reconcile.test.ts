import { describe, it, expect } from 'vitest'
import { diffEvent, planRemovals } from '@/lib/events-mural-sync'

const base = { id: 'e1', name: 'Culto', event_date: '2026-12-20', event_time: '10:00:00', description: 'Local: Templo' }

describe('diffEvent', () => {
  it('igual não gera atualização', () => expect(diffEvent(base, { name: 'Culto', event_date: '2026-12-20', event_time: '10:00:00', description: 'Local: Templo' })).toBeNull())
  it('hora 10:00 e 10:00:00 são a mesma', () => expect(diffEvent(base, { name: 'Culto', event_date: '2026-12-20', event_time: '10:00', description: 'Local: Templo' })).toBeNull())
  it('mudou a data no calendário', () => expect(diffEvent(base, { name: 'Culto', event_date: '2026-12-27', event_time: '10:00:00', description: 'Local: Templo' })).toEqual({ event_date: '2026-12-27' }))
  it('mudou nome e hora', () =>
    expect(diffEvent(base, { name: 'Culto de Natal', event_date: '2026-12-20', event_time: '19:00:00', description: 'Local: Templo' })).toEqual({ name: 'Culto de Natal', event_time: '19:00:00' }))
  it('hora removida no calendário vira null', () =>
    expect(diffEvent(base, { name: 'Culto', event_date: '2026-12-20', event_time: null, description: 'Local: Templo' })).toEqual({ event_time: null }))
  it('descrição vazia e null são iguais', () =>
    expect(diffEvent({ ...base, description: null }, { name: 'Culto', event_date: '2026-12-20', event_time: '10:00:00', description: null })).toBeNull())
})

describe('planRemovals', () => {
  const vinc = (n: number) => Array.from({ length: n }, (_, i) => ({ id: 'e' + i, mural_event_id: 'm' + i }))
  const todos = (n: number) => new Set(Array.from({ length: n }, (_, i) => 'm' + i))

  it('nada sumiu: nada a remover', () => expect(planRemovals(vinc(10), todos(10), true)).toEqual({ remover: [], bloqueado: false, motivo: null }))
  it('um evento removido do calendário sai do app', () => {
    const ids = todos(10); ids.delete('m4')
    expect(planRemovals(vinc(10), ids, true)).toEqual({ remover: ['e4'], bloqueado: false, motivo: null })
  })
  it('evento do app sem vínculo nunca entra (só recebe vinculados)', () => expect(planRemovals([], todos(5), true).remover).toEqual([]))
  it('calendário não lido: bloqueia e não remove nada', () => {
    const r = planRemovals(vinc(10), new Set(), false)
    expect(r.remover).toEqual([]); expect(r.bloqueado).toBe(true)
  })
  it('calendário vazio (ex.: tabela limpa por engano): bloqueia', () => {
    const r = planRemovals(vinc(10), new Set(), true)
    expect(r.remover).toEqual([]); expect(r.bloqueado).toBe(true)
  })
  it('remoção em massa é bloqueada', () => {
    const ids = new Set(['m0', 'm1'])
    const r = planRemovals(vinc(10), ids, true)
    expect(r.remover).toEqual([]); expect(r.bloqueado).toBe(true); expect(r.motivo).toMatch(/8 de 10/)
  })
  it('poucos eventos vinculados: até 3 remoções são aceitas', () => {
    const ids = new Set(['m0'])
    expect(planRemovals(vinc(4), ids, true).remover).toEqual(['e1', 'e2', 'e3'])
  })
  it('sem vinculados e sem calendário não é "bloqueio"', () => expect(planRemovals([], new Set(), false).bloqueado).toBe(false))
})

import { eventKey } from '@/lib/events-mural-sync'
describe('eventKey', () => {
  it('10h e 18h no mesmo dia são chaves diferentes', () => expect(eventKey('Culto', '2026-12-20', '10:00:00')).not.toBe(eventKey('Culto', '2026-12-20', '18:00:00')))
  it('10:00 e 10:00:00 são a mesma chave', () => expect(eventKey('Culto', '2026-12-20', '10:00')).toBe(eventKey('Culto', '2026-12-20', '10:00:00')))
  it('sem hora tem chave própria', () => expect(eventKey('Culto', '2026-12-20', null)).toBe('Culto|2026-12-20|'))
})
