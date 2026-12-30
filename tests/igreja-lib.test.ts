import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { derivarIgreja, namesToBlock, normalizeName, type Member } from '@/lib/relatorios/igreja'
import { derivarEventos, periodRange, type EventTypeField } from '@/lib/relatorios/igreja-eventos'

process.env.TZ = 'America/Sao_Paulo'
const HOJE = new Date('2026-12-28T15:00:00Z')

// Dados inventados.
const membro = (o: Partial<Member> & { id: string }): Member => ({
  full_name: o.id, is_active: true, neighborhood: null, birth_date: null, phone: null, wants_to_serve_other_ministry: null,
  submitted_at: null, accepts_communication: null, wants_to_host_group: null, spouse_name: null, children_info: null, ...o,
})
const vazio: Parameters<typeof derivarIgreja>[0] = { members: [], ministries: [], ministryMembers: [], smallGroups: [], groupMembers: [] }

describe('normalizeName / namesToBlock', () => {
  it('tira acento, pontuação e espaços repetidos; ordena os nomes do bloco', () => {
    expect(normalizeName('  João   D\'Ávila-Silva ')).toBe('joao davilasilva')
    expect(namesToBlock('T', 'Nome', ['b', 'A', 'a']).rows).toEqual([{ v: 'a' }, { v: 'A' }, { v: 'b' }])
  })
})

describe('derivarIgreja', () => {
  it('idade: quem faz aniversário hoje já conta o ano novo; quem faz amanhã ainda não', () => {
    const d = derivarIgreja({ ...vazio, members: [
      membro({ id: 'hoje', birth_date: '1965-12-28' }), // 61 hoje -> 60+
      membro({ id: 'amanha', birth_date: '1965-12-29' }), // 60 -> 41-60
      membro({ id: 'sem' }),
    ] }, 12, '6m', HOJE)
    expect(d.faixaEtaria.data.find(f => f.name === '60+')!.value).toBe(1)
    expect(d.faixaEtaria.data.find(f => f.name === '41-60')!.value).toBe(1)
    expect(d.faixaEtaria.semData).toBe(1)
    expect(d.birthdays.map(b => [b.id, b.day])).toEqual([['hoje', 28], ['amanha', 29]])
  })

  it('telefone só aparece para quem autorizou contato', () => {
    const d = derivarIgreja({ ...vazio, members: [
      membro({ id: 'a', birth_date: '1990-12-01', phone: '111', accepts_communication: true }),
      membro({ id: 'b', birth_date: '1990-12-02', phone: '222', accepts_communication: false }),
    ] }, 12, '6m', HOJE)
    expect(d.birthdays[0].phone).toBe('111')
    expect(d.birthdays[1].phone).not.toBe('222')
  })

  it('crescimento: janelas de 6 e 12 meses e o ano corrente', () => {
    const members = [membro({ id: 'a', submitted_at: '2026-12-01T10:00:00Z' }), membro({ id: 'b', submitted_at: '2026-01-15T10:00:00Z' }), membro({ id: 'c', submitted_at: '2025-01-01T10:00:00Z' })]
    const nomes = (p: '6m' | '12m' | 'year') => derivarIgreja({ ...vazio, members }, 1, p, HOJE).growthData
    expect(nomes('6m').map(g => g.name)).toEqual(['Jul/26', 'Ago/26', 'Set/26', 'Out/26', 'Nov/26', 'Dez/26'])
    expect(nomes('6m').at(-1)!.value).toBe(1)
    expect(nomes('12m')).toHaveLength(12)
    expect(nomes('12m')[0]).toEqual({ name: 'Jan/26', value: 1 })
    expect(nomes('year').map(g => g.value).reduce((a, b) => a + b, 0)).toBe(2) // submetido em 2025 fica de fora
  })

  it('casais: par achado nos dois lados conta uma vez; sem par conta como "só um lado"', () => {
    const d = derivarIgreja({ ...vazio, members: [
      membro({ id: 'a', full_name: 'Ana Exemplo', spouse_name: 'bruno exemplo' }),
      membro({ id: 'b', full_name: 'Bruno Exemplo', spouse_name: 'Ana Exemplo' }),
      membro({ id: 'c', full_name: 'Carla Teste', spouse_name: 'Fulano Inexistente' }),
    ] }, 1, '6m', HOJE)
    expect(d.casaisPares).toEqual([{ a: 'Ana Exemplo', b: 'Bruno Exemplo' }])
    expect(d.casaisSoUmLado).toBe(1)
  })

  it('líder do ministério é "lider" e o do grupo é "leader"; vínculo duplicado conta uma vez', () => {
    const d = derivarIgreja({
      members: [membro({ id: 'a' }), membro({ id: 'b' })],
      ministries: [{ id: 'm1', name: 'M1', is_active: true }, { id: 'm2', name: 'M2', is_active: true }],
      ministryMembers: [{ ministry_id: 'm1', member_id: 'a', is_active: true, role: 'lider' }, { ministry_id: 'm2', member_id: 'b', is_active: true, role: 'leader' }],
      smallGroups: [{ id: 'g1', name: 'G1', is_active: true, address: null }],
      groupMembers: [{ small_group_id: 'g1', member_id: 'a', role: 'leader' }, { small_group_id: 'g1', member_id: 'a', role: 'member' }],
    }, 1, '6m', HOJE)
    expect(d.ministriesSemLider.map(m => m.id)).toEqual(['m2'])
    expect(d.groupsSemLider).toEqual([])
    expect(d.groupCounts[0].count).toBe(1)
  })

  it('cobertura: bairro "Não informado" nunca tem grupo; endereço do grupo é comparado por texto', () => {
    const d = derivarIgreja({
      ...vazio,
      members: [membro({ id: 'a', neighborhood: 'Centro' }), membro({ id: 'b' }), membro({ id: 'c', neighborhood: 'Vila Nova' })],
      smallGroups: [{ id: 'g1', name: 'G', is_active: true, address: 'Rua A, CENTRO, 10' }],
    }, 1, '6m', HOJE)
    expect(d.bairroCobertura.map(b => [b.bairro, b.temGrupo])).toEqual([['Centro', true], ['Não informado', false], ['Vila Nova', false]])
  })
})

describe('periodRange', () => {
  beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(HOJE) })
  afterEach(() => vi.useRealTimers())
  it('mês, trimestre, ano e personalizado', () => {
    expect(periodRange('month', 'x', 'y')).toEqual({ from: '2026-12-01', to: '2026-12-28' })
    expect(periodRange('quarter', 'x', 'y')).toEqual({ from: '2026-10-01', to: '2026-12-28' })
    expect(periodRange('year', 'x', 'y')).toEqual({ from: '2026-01-01', to: '2026-12-28' })
    expect(periodRange('custom', '2026-05-01', '2026-05-31')).toEqual({ from: '2026-05-01', to: '2026-05-31' })
  })
})

describe('derivarEventos', () => {
  const tipos = [{ id: 't1', name: 'Culto' }, { id: 't2', name: 'Batismo' }]
  const campo = (id: string, event_type_id: string, field_key: string, field_type: string): EventTypeField => ({ id, event_type_id, field_key, label: field_key, field_type })
  const base: Parameters<typeof derivarEventos>[1] = { events: [], allFields: [], fieldValues: [], fieldMembers: [], attachments: [], memberNames: {} }

  it('sem eventos: tudo vazio, sem quebrar', () => {
    const d = derivarEventos(tipos, base, '')
    expect(d.byType).toEqual([])
    expect(d.cultoChartData).toEqual([])
    expect(d.batismoTotal).toBeNull()
    expect(d.atas).toEqual([])
  })

  it('evento sem tipo entra como "Sem tipo"; batismo soma a quantidade e usa o nome do membro (ou o id)', () => {
    const d = derivarEventos(tipos, {
      ...base,
      events: [
        { id: 'e1', name: 'B1', event_date: '2026-12-01', event_time: null, event_type_id: 't2' },
        { id: 'e2', name: 'B2', event_date: '2026-12-02', event_time: null, event_type_id: 't2' },
        { id: 'e3', name: 'X', event_date: '2026-12-03', event_time: null, event_type_id: null },
      ],
      allFields: [campo('f1', 't2', 'quantidade', 'number'), campo('f2', 't2', 'quem', 'member_relation')],
      fieldValues: [{ event_id: 'e1', field_id: 'f1', value_number: 3, value_text: null }],
      fieldMembers: [{ event_id: 'e1', field_id: 'f2', member_id: 'm1' }, { event_id: 'e2', field_id: 'f2', member_id: 'm9' }],
      memberNames: { m1: 'Pessoa Um' },
    }, '')
    expect(d.byType).toEqual([{ name: 'Batismo', value: 2 }, { name: 'Sem tipo', value: 1 }])
    expect(d.batismoTotal).toBe(3)
    expect(d.batizadosList.map(b => b.name)).toEqual(['Pessoa Um', 'm9'])
  })

  it('atas: usa o primeiro campo de texto longo por tipo e filtra pela busca sem diferenciar maiúsculas', () => {
    const dados: Parameters<typeof derivarEventos>[1] = {
      ...base,
      events: [{ id: 'e1', name: 'R1', event_date: '2026-12-01', event_time: null, event_type_id: 't1' }, { id: 'e2', name: 'R2', event_date: '2026-12-02', event_time: null, event_type_id: 't1' }],
      allFields: [campo('f1', 't1', 'ata', 'textarea'), campo('f2', 't1', 'ata2', 'textarea')],
      fieldValues: [{ event_id: 'e1', field_id: 'f1', value_number: null, value_text: 'Decisão ESCALA' }, { event_id: 'e2', field_id: 'f1', value_number: null, value_text: 'outra coisa' }],
    }
    expect(derivarEventos(tipos, dados, '').atas.map(a => a.event.id)).toEqual(['e1', 'e2'])
    expect(derivarEventos(tipos, dados, ' escala ').atas.map(a => a.event.id)).toEqual([])  // espaços contam na busca
    expect(derivarEventos(tipos, dados, 'escala').atas.map(a => a.event.id)).toEqual(['e1'])
  })
})
