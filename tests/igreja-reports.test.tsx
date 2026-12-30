// @vitest-environment jsdom
// Teste de caracterização do relatório "Igreja" (componente IgrejaReports): trava o que cada aba mostra, as consultas que
// monta e os blocos entregues à exportação, para o componente poder ser dividido sem mudar o comportamento.
// Sem rede: Supabase, exportação e gráficos são falsos. Dados inventados (nomes fictícios); data congelada.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createFakeSupabase, opArgs, type FakeCall, type FakeResult } from './helpers/supabase-fake'

process.env.TZ = 'America/Sao_Paulo'

const h = vi.hoisted(() => ({
  client: null as unknown,
  files: [] as { kind: string; filename?: string; opts?: unknown; blocos: unknown[] }[],
  anexos: [] as unknown[][],
  profile: { church_id: 'church-1', role: 'admin', church: { name: 'Igreja Exemplo' } },
}))

vi.mock('@/lib/supabase/client', () => ({ createClient: () => h.client }))
vi.mock('@/hooks/useProfile', () => ({ useProfile: () => ({ profile: h.profile, isAdmin: true }) }))
// Gráficos são carregados sob demanda; aqui viram um marcador com as props recebidas.
vi.mock('next/dynamic', async () => {
  const React = await import('react')
  return { default: () => (props: unknown) => React.createElement('pre', { 'data-stub': '' }, JSON.stringify(props)) }
})
vi.mock('@/lib/report-export', () => ({
  todayStamp: () => '2026-12-28',
  exportBlocksToExcel: async (blocks: { chartElement?: unknown }[], filename: string) => {
    h.files.push({ kind: 'xlsx', filename, blocos: blocks.map(b => ({ ...b, chartElement: b.chartElement ? 'elemento' : null })) })
  },
  exportBlocksToPDF: async (blocks: { chartElement?: unknown }[], opts: unknown) => {
    h.files.push({ kind: 'pdf', opts, blocos: blocks.map(b => ({ ...b, chartElement: b.chartElement ? 'elemento' : null })) })
  },
}))
vi.mock('@/lib/anexos-evento', async () => {
  const real = await vi.importActual<typeof import('@/lib/anexos-evento')>('@/lib/anexos-evento')
  return { ...real, abrirAnexo: async (...args: unknown[]): Promise<null> => { h.anexos.push(args.slice(1)); return null } }
})

import IgrejaReports from '@/components/relatorios/IgrejaReports'

// ── dados inventados ───────────────────────────────────────────────────────
const membros = [
  { id: 'm1', full_name: 'Ana Exemplo', is_active: true, neighborhood: 'Centro', birth_date: '1990-12-05', phone: '(11) 90000-0001', wants_to_serve_other_ministry: 'Recepção', submitted_at: '2026-12-01T12:00:00Z', accepts_communication: true, wants_to_host_group: 'Sim', spouse_name: 'Bruno Exemplo', children_info: '2 filhos' },
  { id: 'm2', full_name: 'Bruno Exemplo', is_active: true, neighborhood: 'Centro', birth_date: '1985-12-20', phone: '(11) 90000-0002', wants_to_serve_other_ministry: null, submitted_at: '2026-12-02T12:00:00Z', accepts_communication: false, wants_to_host_group: 'Não', spouse_name: 'Ana Exemplo', children_info: null },
  { id: 'm3', full_name: 'Carla Teste', is_active: true, neighborhood: 'Jardim Azul', birth_date: '2015-06-10', phone: '(11) 90000-0003', wants_to_serve_other_ministry: null, submitted_at: '2026-10-15T12:00:00Z', accepts_communication: null, wants_to_host_group: null, spouse_name: null, children_info: null },
  { id: 'm4', full_name: 'Diego Teste', is_active: true, neighborhood: null, birth_date: null, phone: null, wants_to_serve_other_ministry: 'Mídia', submitted_at: '2025-03-02T12:00:00Z', accepts_communication: true, wants_to_host_group: null, spouse_name: 'Eva Inexistente', children_info: 'Sem filhos' },
  { id: 'm5', full_name: 'Eva Inativa', is_active: false, neighborhood: 'Centro', birth_date: '1970-12-01', phone: null, wants_to_serve_other_ministry: null, submitted_at: null, accepts_communication: true, wants_to_host_group: null, spouse_name: null, children_info: null },
  { id: 'm6', full_name: 'Félix Solto', is_active: true, neighborhood: ' Jardim Azul ', birth_date: '1965-12-28', phone: '(11) 90000-0006', wants_to_serve_other_ministry: null, submitted_at: null, accepts_communication: true, wants_to_host_group: 'Sim', spouse_name: null, children_info: null },
]
const ministerios = [
  { id: 'min-1', name: 'Louvor', is_active: true },
  { id: 'min-2', name: 'Recepção', is_active: true },
  { id: 'min-3', name: 'Antigo', is_active: false },
  { id: 'min-4', name: 'Mídia', is_active: true },
]
const vinculosMinisterio = [
  { ministry_id: 'min-1', member_id: 'm1', is_active: true, role: 'lider' },
  { ministry_id: 'min-1', member_id: 'm2', is_active: true, role: 'membro' },
  { ministry_id: 'min-4', member_id: 'm3', is_active: true, role: 'membro' },
  { ministry_id: 'min-1', member_id: 'm4', is_active: false, role: 'membro' }, // vínculo inativo: ignorado
]
const grupos = [
  { id: 'g1', name: '2ou+ Centro', is_active: true, address: 'Rua A, Centro' },
  { id: 'g2', name: '2ou+ Norte', is_active: true, address: null },
  { id: 'g3', name: '2ou+ Antigo', is_active: false, address: 'Rua B' },
]
const vinculosGrupo = [
  { small_group_id: 'g1', member_id: 'm1', role: 'leader' },
  { small_group_id: 'g1', member_id: 'm2', role: 'member' },
  { small_group_id: 'g1', member_id: 'm1', role: 'member' }, // duplicado: conta uma vez
]
const tiposEvento = [
  { id: 't1', name: 'Culto de domingo' },
  { id: 't2', name: 'Batismo' },
  { id: 't3', name: 'Reunião de liderança' },
]
const camposEvento = [
  { id: 'f1', event_type_id: 't1', field_key: 'adultos_presentes', label: 'Adultos', field_type: 'number' },
  { id: 'f2', event_type_id: 't1', field_key: 'criancas_presentes', label: 'Crianças', field_type: 'number' },
  { id: 'f3', event_type_id: 't1', field_key: 'pessoas_servindo', label: 'Servindo', field_type: 'number' },
  { id: 'f4', event_type_id: 't2', field_key: 'quantidade_batismos', label: 'Quantidade', field_type: 'number' },
  { id: 'f5', event_type_id: 't2', field_key: 'batizados', label: 'Batizados', field_type: 'member_relation' },
  { id: 'f6', event_type_id: 't3', field_key: 'ata', label: 'Ata', field_type: 'textarea' },
]
const eventos = [
  { id: 'ev1', name: 'Culto manhã', event_date: '2026-12-06', event_time: '09:00', event_type_id: 't1' },
  { id: 'ev2', name: 'Culto noite', event_date: '2026-12-06', event_time: '19:00', event_type_id: 't1' },
  { id: 'ev3', name: 'Batismo de dezembro', event_date: '2026-12-20', event_time: null, event_type_id: 't2' },
  { id: 'ev4', name: 'Reunião da liderança', event_date: '2026-12-22', event_time: null, event_type_id: 't3' },
  { id: 'ev5', name: 'Evento avulso', event_date: '2026-12-23', event_time: null, event_type_id: null },
]
const valoresCampo: Record<string, unknown>[] = [
  { event_id: 'ev1', field_id: 'f1', value_number: 80, value_text: null },
  { event_id: 'ev1', field_id: 'f2', value_number: 20, value_text: null },
  { event_id: 'ev1', field_id: 'f3', value_number: 10, value_text: null },
  { event_id: 'ev2', field_id: 'f1', value_number: 50, value_text: null },
  { event_id: 'ev2', field_id: 'f2', value_number: 5, value_text: null },
  { event_id: 'ev3', field_id: 'f4', value_number: 2, value_text: null },
  { event_id: 'ev4', field_id: 'f6', value_number: null, value_text: 'Definimos a escala de janeiro.\nPróxima reunião em fevereiro.' },
]
const membrosDoCampo = [
  { event_id: 'ev3', field_id: 'f5', member_id: 'm3' },
  { event_id: 'ev3', field_id: 'f5', member_id: 'm4' },
]
const anexos = [{ id: 'an1', event_id: 'ev4', file_path: 'church-1/ata.pdf', file_name: 'ata-dezembro.pdf' }]

type Dados = {
  membros: unknown[]; ministerios: unknown[]; grupos: unknown[]; tipos: unknown[]
  vincMin: unknown[]; vincGrp: unknown[]
  eventos: unknown[]; campos: unknown[]; valores: unknown[]; membrosCampo: unknown[]; anexos: unknown[]
}
const completo: Dados = {
  membros, ministerios, grupos, tipos: tiposEvento, vincMin: vinculosMinisterio, vincGrp: vinculosGrupo,
  eventos, campos: camposEvento, valores: valoresCampo, membrosCampo: membrosDoCampo, anexos,
}
const vazio: Dados = { membros: [], ministerios: [], grupos: [], tipos: [], vincMin: [], vincGrp: [], eventos: [], campos: [], valores: [], membrosCampo: [], anexos: [] }

let dados: Dados
let calls: FakeCall[]

function responder(call: FakeCall): FakeResult {
  switch (call.table) {
    case 'members': return { data: call.ops.some(o => o[0] === 'in') ? dados.membros.filter(m => (opArgs(call, 'in')[0][1] as string[]).includes((m as { id: string }).id)) : dados.membros }
    case 'ministries': return { data: dados.ministerios }
    case 'small_groups': return { data: dados.grupos }
    case 'event_types': return { data: dados.tipos }
    case 'ministry_members': return { data: dados.vincMin }
    case 'small_group_members': return { data: dados.vincGrp }
    case 'events': return { data: dados.eventos }
    case 'event_type_fields': return { data: dados.campos }
    case 'event_field_values': return { data: dados.valores }
    case 'event_field_members': return { data: dados.membrosCampo }
    case 'event_attachments': return { data: dados.anexos }
    default: throw new Error('tabela inesperada: ' + call.table)
  }
}

async function abrir(d: Dados = completo) {
  dados = d
  const fake = createFakeSupabase(responder)
  h.client = fake.client
  calls = fake.calls
  const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
  const r = render(<IgrejaReports />)
  await screen.findByRole('tablist')
  return { user, container: r.container }
}
async function irPara(user: ReturnType<typeof userEvent.setup>, aba: string) {
  await user.click(screen.getByRole('tab', { name: aba }))
}
const painel = (titulo: string | RegExp) => {
  const t = screen.getByText(titulo, { selector: '.ui-panel-title' })
  return t.closest('.ui-card, [class*="card"]') as HTMLElement ?? (t.parentElement!.parentElement as HTMLElement)
}
const texto = (el: Element) => (el.textContent || '').replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim()

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-28T15:00:00Z'))
  h.files = []; h.anexos = []
})
afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks() })

describe('carregamento', () => {
  it('mostra esqueleto e depois as abas; consulta só dados da igreja e só vínculos dos seus ministérios e grupos', async () => {
    dados = completo
    const fake = createFakeSupabase(responder); h.client = fake.client; calls = fake.calls
    const { container } = render(<IgrejaReports />)
    expect(container.querySelectorAll('.skeleton').length).toBe(3)
    await screen.findByRole('tablist')
    const por = (t: string) => calls.filter(c => c.table === t)
    for (const t of ['members', 'ministries', 'small_groups', 'event_types']) {
      expect(por(t)).toHaveLength(1)
      expect(opArgs(por(t)[0], 'eq')).toEqual([['church_id', 'church-1']])
    }
    expect(opArgs(por('ministry_members')[0], 'in')).toEqual([['ministry_id', ['min-1', 'min-2', 'min-3', 'min-4']]])
    expect(opArgs(por('small_group_members')[0], 'in')).toEqual([['small_group_id', ['g1', 'g2', 'g3']]])
    expect(por('members')[0].select).toBe('id, full_name, is_active, neighborhood, birth_date, phone, wants_to_serve_other_ministry, submitted_at, accepts_communication, wants_to_host_group, spouse_name, children_info')
  })

  it('sem ministérios nem grupos, nem consulta os vínculos', async () => {
    await abrir(vazio)
    expect(calls.map(c => c.table).sort()).toEqual(['event_types', 'members', 'ministries', 'small_groups'])
  })

  it('as quatro abas existem e Membros abre primeiro', async () => {
    await abrir()
    const abas = screen.getAllByRole('tab')
    expect(abas.map(a => a.textContent)).toEqual(['Membros', 'Ministérios', '2ou+', 'Eventos'])
    expect(abas.map(a => a.getAttribute('aria-selected'))).toEqual(['true', 'false', 'false', 'false'])
  })
})

describe('aba Membros', () => {
  it('snapshot da aba', async () => {
    const { container } = await abrir()
    expect(container.innerHTML.replace(/></g, '>\n<')).toMatchSnapshot()
  })

  it('contagens: ativos, inativos e listas derivadas', async () => {
    await abrir()
    const cards = document.querySelectorAll('.ui-stat-value')
    expect([...cards].map(c => c.textContent)).toEqual(['5', '1'])
    expect(texto(painel(/Membros sem ministério/))).toContain('Diego Teste') // vínculo inativo não conta
    expect(texto(painel(/^Membros sem ministério \(/))).toContain('Félix Solto')
    expect(screen.getByText(/Membros sem 2ou\+ \(3\)/)).toBeTruthy()
    expect(screen.getByText(/Dupla ausência — sem ministério e sem 2ou\+ \(2\)/)).toBeTruthy()
  })

  it('aniversariantes: mês atual, ordenados por dia; telefone só de quem autorizou contato', async () => {
    await abrir()
    const p = painel('Aniversariantes de Dezembro')
    const linhas = [...p.querySelectorAll('tbody tr')].map(tr => [...tr.children].map(td => td.textContent))
    expect(linhas).toEqual([
      ['5', 'Ana Exemplo', '(11) 90000-0001'],
      ['20', 'Bruno Exemplo', expect.stringMatching(/autoriz|—/i)],
      ['28', 'Félix Solto', '(11) 90000-0006'],
    ])
  })

  it('trocar o mês de aniversário refaz a lista', async () => {
    const { user } = await abrir()
    await user.selectOptions(within(painel('Aniversariantes de Dezembro')).getByRole('combobox'), '6')
    const p = painel('Aniversariantes de Junho')
    expect(texto(p)).toContain('Carla Teste')
    await user.selectOptions(within(p).getByRole('combobox'), '1')
    expect(texto(painel('Aniversariantes de Janeiro'))).toContain('Nenhum aniversariante em Janeiro.')
  })

  it('crescimento: 6 meses por padrão; 12 meses e ano mudam as barras e o período exportado', async () => {
    const { user } = await abrir()
    const barras = () => JSON.parse(within(painel(/Crescimento/)).getByText(/"data"/).textContent!).data as { name: string; value: number }[]
    expect(barras().map(b => [b.name, b.value])).toEqual([['Jul/26', 0], ['Ago/26', 0], ['Set/26', 0], ['Out/26', 1], ['Nov/26', 0], ['Dez/26', 2]])
    await user.selectOptions(within(painel(/Crescimento/)).getByRole('combobox'), '12m')
    expect(barras()).toHaveLength(12)
    expect(barras().find(b => b.name === 'Mar/25')).toBeUndefined() // 12 meses: de jan/26 a dez/26
    await user.selectOptions(within(painel(/Crescimento/)).getByRole('combobox'), 'year')
    expect(barras().map(b => b.name)).toEqual(['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'])
  })

  it('faixa etária e comunicação', async () => {
    await abrir()
    const faixa = JSON.parse(within(painel(/Distribuição por faixa etária/)).getByText(/"data"/).textContent!).data
    expect(faixa).toEqual([
      { name: '0-12', value: 1 }, { name: '13-17', value: 0 }, { name: '18-25', value: 0 },
      { name: '26-40', value: 1 }, { name: '41-60', value: 1 }, { name: '60+', value: 1 },
    ])
    expect(screen.getByText(/Distribuição por faixa etária \(1 sem data de nascimento informada\)/)).toBeTruthy()
    expect(texto(painel('Aceita comunicação'))).toBe('Aceita comunicaçãoAceita3 (60%)Não aceita1 (20%)Sem informação1')
  })

  it('casais e crianças (correspondência aproximada)', async () => {
    await abrir()
    const casais = painel(/Casais cadastrados/)
    expect(texto(casais)).toContain('Ana ExemploBruno Exemplo')
    expect(texto(casais)).toContain('1 membro(s) informaram cônjuge, mas o cônjuge não foi encontrado como membro cadastrado.')
    const criancas = painel(/Crianças por família/)
    expect([...criancas.querySelectorAll('tbody tr')].map(tr => [...tr.children].map(td => td.textContent))).toEqual([
      ['Ana Exemplo', '2 filhos', '1'], ['Diego Teste', 'Sem filhos', '0'],
    ])
    expect(texto(criancas)).toContain('Total estimado: 1')
  })

  it('exportar tudo entrega os blocos na ordem, em Excel e PDF', async () => {
    const { user } = await abrir()
    await user.click(screen.getAllByRole('button', { name: 'Exportar Excel' }).at(-1)!)
    await waitFor(() => expect(h.files).toHaveLength(1))
    await user.click(screen.getAllByRole('button', { name: 'Exportar PDF' }).at(-1)!)
    await waitFor(() => expect(h.files).toHaveLength(2))
    expect(h.files).toMatchSnapshot()
  })

  it('exportar um painel usa o nome do arquivo derivado do título', async () => {
    const { user } = await abrir()
    await user.click(within(painel('Aniversariantes de Dezembro')).getByRole('button', { name: 'Exportar Excel' }))
    await user.click(within(painel('Membros sem ministério (2)')).getByRole('button', { name: 'Exportar PDF' }))
    await waitFor(() => expect(h.files).toHaveLength(2))
    expect(h.files[0]).toMatchObject({ kind: 'xlsx', filename: 'aniversariantes-de-dezembro-2026-12-28.xlsx' })
    expect(h.files[1]).toMatchObject({ kind: 'pdf', opts: { filename: 'membros-sem-ministerio-2026-12-28.pdf', reportTitle: 'Membros sem ministério', churchName: 'Igreja Exemplo' } })
  })

  it('sem membros: mostra os avisos de vazio', async () => {
    await abrir(vazio)
    const t = texto(document.body)
    expect(t).toContain('Nenhum aniversariante em')
    expect(t).toContain('Sem dados.')
    expect(t).toContain('Todos os membros ativos estão em algum ministério.')
    expect(t).toContain('Nenhum par encontrado.')
    expect(t).toContain('Nenhuma informação de crianças cadastrada.')
    expect(t).toContain('Sem dados de cadastro (submitted_at) no período.')
  })
})

describe('aba Ministérios', () => {
  it('snapshot da aba', async () => {
    const { user, container } = await abrir()
    await irPara(user, 'Ministérios')
    expect(container.innerHTML.replace(/></g, '>\n<')).toMatchSnapshot()
  })

  it('ativos, com membros, sem líder e vazios; vínculo inativo não conta', async () => {
    const { user } = await abrir()
    await irPara(user, 'Ministérios')
    expect([...document.querySelectorAll('.ui-stat-value')].map(c => c.textContent)).toEqual(['3', '2'])
    const porMin = texto(painel('Membros por ministério'))
    expect(porMin).toContain('Louvor2 membros')
    expect(porMin).toContain('Mídia1 membro')
    expect(texto(painel(/Ministérios ativos sem líder/))).toContain('Recepção')
    expect(texto(painel(/Ministérios ativos sem líder \(2\)/))).toContain('Mídia')
    expect(texto(painel(/Ministérios sem nenhum membro vinculado \(1\)/))).toContain('Recepção')
  })

  it('exportar tudo', async () => {
    const { user } = await abrir()
    await irPara(user, 'Ministérios')
    await user.click(screen.getAllByRole('button', { name: /Exportar Excel/ }).at(-1)!)
    await user.click(screen.getAllByRole('button', { name: /Exportar PDF/ }).at(-1)!)
    await waitFor(() => expect(h.files).toHaveLength(2))
    expect(h.files).toMatchSnapshot()
  })
})

describe('aba 2ou+', () => {
  it('snapshot da aba', async () => {
    const { user, container } = await abrir()
    await irPara(user, '2ou+')
    expect(container.innerHTML.replace(/></g, '>\n<')).toMatchSnapshot()
  })

  it('grupos ativos, sem líder, potencial de liderança e cobertura por bairro', async () => {
    const { user } = await abrir()
    await irPara(user, '2ou+')
    expect(texto(document.querySelector('.ui-stat-value')!)).toBe('2')
    const porGrupo = texto(painel('Membros por 2ou+'))
    expect(porGrupo).toContain('2ou+ Centro2 membros')
    expect(porGrupo).toContain('2ou+ Norte0 membro')
    expect(porGrupo).toContain('Nenhum membro vinculado.')
    expect(texto(painel(/2ou\+ ativos sem líder \(1\)/))).toContain('2ou+ Norte')
    expect(texto(painel(/Potencial de liderança/))).toContain('Félix Solto') // quer anfitriar e não lidera
    expect(texto(painel(/Potencial de liderança/))).not.toContain('Ana Exemplo') // já lidera
    const cobertura = [...painel(/Densidade por bairro/).querySelectorAll('tbody tr')].map(tr => [...tr.children].map(td => td.textContent))
    expect(cobertura).toEqual([['Centro', '2', 'Sim'], ['Jardim Azul', '2', 'Não'], ['Não informado', '1', 'Não']])
  })

  it('exportar tudo', async () => {
    const { user } = await abrir()
    await irPara(user, '2ou+')
    await user.click(screen.getAllByRole('button', { name: /Exportar Excel/ }).at(-1)!)
    await waitFor(() => expect(h.files).toHaveLength(1))
    expect(h.files).toMatchSnapshot()
  })

  it('sem grupos: avisos de vazio', async () => {
    const { user } = await abrir({ ...vazio, membros })
    await irPara(user, '2ou+')
    expect(texto(document.body)).toContain('Nenhum 2ou+ cadastrado.')
  })
})

describe('aba Eventos', () => {
  async function abrirEventos(d: Dados = completo) {
    const r = await abrir(d)
    await irPara(r.user, 'Eventos')
    await screen.findByText('Eventos por tipo (5)', { selector: '.ui-panel-title' }).catch((): null => null)
    await waitFor(() => expect(document.querySelector('.skeleton')).toBeNull())
    return r
  }

  it('consulta o mês corrente da igreja e depois campos, valores, relações, anexos e nomes', async () => {
    await abrirEventos()
    const ev = calls.find(c => c.table === 'events')!
    expect(opArgs(ev, 'eq')).toEqual([['church_id', 'church-1']])
    expect(opArgs(ev, 'gte')).toEqual([['event_date', '2026-12-01']])
    expect(opArgs(ev, 'lte')).toEqual([['event_date', '2026-12-28']])
    expect(opArgs(calls.find(c => c.table === 'event_type_fields')!, 'in')).toEqual([['event_type_id', ['t1', 't2', 't3']]])
    for (const t of ['event_field_values', 'event_field_members', 'event_attachments']) {
      expect(opArgs(calls.find(c => c.table === t)!, 'in')).toEqual([['event_id', ['ev1', 'ev2', 'ev3', 'ev4', 'ev5']]])
    }
    const nomes = calls.filter(c => c.table === 'members').at(-1)!
    expect(opArgs(nomes, 'in')).toEqual([['id', ['m3', 'm4']]])
  })

  it('snapshot da aba', async () => {
    const { container } = await abrirEventos()
    expect(container.innerHTML.replace(/></g, '>\n<')).toMatchSnapshot()
  })

  it('eventos por tipo, cultos (médias e totais), batismos e atas', async () => {
    await abrirEventos()
    expect(texto(painel(/Eventos por tipo/))).toContain('Culto de domingo240%')
    const cultos = texto(painel('Cultos — Adultos x Crianças'))
    expect(cultos).toContain('06/12 manhã')
    expect(cultos).toContain('06/12 noite')
    expect(cultos).toContain('Média servindo: 10.0 (1 de 2 cultos)')
    expect(cultos).toContain('Total no período (igreja): 155')
    expect(cultos).toContain('Total com servindo: 110 (só os 1 cultos com servindo informado)')
    const batismos = texto(painel('Batismos'))
    expect(batismos).toContain('2 batizados no período')
    expect(batismos).toContain('Carla Teste')
    expect(batismos).toContain('Diego Teste')
    expect(texto(painel('Atas de reunião'))).toContain('Reunião da liderança · 22/12/2026')
  })

  it('busca na ata filtra e mostra aviso quando nada casa', async () => {
    const { user } = await abrirEventos()
    const busca = screen.getByPlaceholderText('Buscar no texto da ata...')
    await user.type(busca, 'fevereiro')
    expect(texto(painel('Atas de reunião'))).toContain('Reunião da liderança')
    await user.clear(busca)
    await user.type(busca, 'inexistente')
    expect(texto(painel('Atas de reunião'))).toContain('Nenhuma ata encontrada para essa busca.')
  })

  it('abrir anexo da ata chama abrirAnexo com o caminho do arquivo', async () => {
    const { user } = await abrirEventos()
    await user.click(screen.getByText(/ata-dezembro\.pdf/))
    await waitFor(() => expect(h.anexos).toHaveLength(1))
    expect(h.anexos[0]).toEqual(['church-1/ata.pdf'])
  })

  it('período personalizado refaz a consulta com as datas escolhidas', async () => {
    const { user } = await abrirEventos()
    await user.selectOptions(screen.getByDisplayValue('Este mês'), 'custom')
    await waitFor(() => expect(document.querySelectorAll('input[type=date]')).toHaveLength(2))
    const [de, ate] = document.querySelectorAll<HTMLInputElement>('input[type=date]')
    expect([de.value, ate.value]).toEqual(['2026-12-01', '2026-12-28'])
    const antes = calls.filter(c => c.table === 'events').length
    await user.clear(de); await user.type(de, '2026-11-01')
    await waitFor(() => expect(calls.filter(c => c.table === 'events').length).toBeGreaterThan(antes))
    const ultima = calls.filter(c => c.table === 'events').at(-1)!
    expect(opArgs(ultima, 'gte')).toEqual([['event_date', '2026-11-01']])
    expect(opArgs(ultima, 'lte')).toEqual([['event_date', '2026-12-28']])
  })

  it('trimestre e ano usam o início correto', async () => {
    const { user } = await abrirEventos()
    await user.selectOptions(screen.getByDisplayValue('Este mês'), 'quarter')
    await waitFor(() => expect(opArgs(calls.filter(c => c.table === 'events').at(-1)!, 'gte')).toEqual([['event_date', '2026-10-01']]))
    await user.selectOptions(screen.getByDisplayValue('Este trimestre'), 'year')
    await waitFor(() => expect(opArgs(calls.filter(c => c.table === 'events').at(-1)!, 'gte')).toEqual([['event_date', '2026-01-01']]))
  })

  it('exportar tudo entrega os blocos com o período', async () => {
    const { user } = await abrirEventos()
    await user.click(screen.getAllByRole('button', { name: /Exportar Excel/ }).at(-1)!)
    await user.click(screen.getAllByRole('button', { name: /Exportar PDF/ }).at(-1)!)
    await waitFor(() => expect(h.files).toHaveLength(2))
    expect(h.files).toMatchSnapshot()
  })

  it('sem eventos nem tipos: avisos de configuração e de vazio, sem consultar o que não existe', async () => {
    await abrirEventos({ ...vazio, membros })
    const t = texto(document.body)
    expect(t).toContain('Nenhum evento no período.')
    expect(t).toContain('Nenhum tipo de evento chamado "Culto" encontrado.')
    expect(t).toContain('Nenhum tipo de evento chamado "Batismo" encontrado.')
    expect(t).toContain('Nenhum tipo de evento tem um campo de texto longo (ata) configurado.')
    expect(calls.map(c => c.table)).not.toContain('event_type_fields')
    expect(calls.map(c => c.table)).not.toContain('event_field_values')
  })

  it('culto sem campos de adultos/crianças avisa o que falta', async () => {
    await abrirEventos({ ...completo, campos: camposEvento.filter(f => f.id !== 'f2') })
    expect(texto(document.body)).toContain('Faltam campos numéricos para o tipo Culto: um com "criança" no nome.')
  })
})
