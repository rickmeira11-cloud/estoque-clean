// @vitest-environment jsdom
// Teste de caracterização da tela Relatórios (área Estoque): trava o que cada aba mostra, as consultas que monta e o conteúdo
// dos arquivos exportados, para a página poder ser dividida em componentes sem mudar o comportamento.
// Sem rede: Supabase, exportação (xlsx/jspdf) e gráficos são falsos; dados inventados; data congelada.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createFakeSupabase, opArgs, type FakeCall, type FakeResult } from './helpers/supabase-fake'

process.env.TZ = 'America/Sao_Paulo'

const h = vi.hoisted(() => ({
  client: null as unknown,
  files: [] as unknown[],
  tables: [] as unknown[],
  search: new URLSearchParams(),
  profile: { church_id: 'church-1', role: 'admin', church: { name: 'Igreja Exemplo' } },
}))

vi.mock('@/lib/supabase/client', () => ({ createClient: () => h.client }))
vi.mock('@/hooks/useProfile', () => ({ useProfile: () => ({ profile: h.profile, isAdmin: true }) }))
vi.mock('@/hooks/useSyncTheme', () => ({ useSyncTheme: () => 'dark' }))
vi.mock('next/navigation', () => ({ useSearchParams: () => h.search }))
// Gráficos e relatórios pesados são carregados sob demanda; aqui viram um marcador com as props recebidas.
vi.mock('next/dynamic', async () => {
  const React = await import('react')
  return { default: () => (props: unknown) => React.createElement('pre', { 'data-stub': '' }, JSON.stringify(props)) }
})
vi.mock('xlsx', () => ({
  utils: {
    book_new: () => ({ sheets: [] as { name: string; ws: { rows: unknown[]; [k: string]: unknown } }[] }),
    json_to_sheet: (rows: unknown[]) => ({ rows }),
    book_append_sheet: (wb: { sheets: unknown[] }, ws: unknown, name: string) => { wb.sheets.push({ name, ws }) },
  },
  writeFile: (wb: { sheets: { name: string; ws: { rows: unknown[]; [k: string]: unknown } }[] }, name: string) => {
    h.files.push({ kind: 'xlsx', name, sheets: wb.sheets.map(s => ({ name: s.name, colunas: s.ws['!cols'], linhas: s.ws.rows })) })
  },
}))
vi.mock('jspdf', () => ({
  default: class {
    textos: string[] = []
    internal = { pageSize: { height: 210, width: 297 } }
    getNumberOfPages() { return 1 }
    lastAutoTable = { finalY: 50 }
    constructor() { h.tables = [] }
    setFillColor() {} rect() {} setTextColor() {} setFontSize() {} setFont() {} setPage() {}
    text(t: unknown) { this.textos.push(String(t)) }
    save(name: string) { h.files.push({ kind: 'pdf', name, textos: this.textos, tabelas: h.tables }) }
  },
}))
vi.mock('jspdf-autotable', () => ({
  default: (_doc: unknown, opts: { head: unknown; body: unknown }) => { h.tables.push({ cabecalho: opts.head, linhas: opts.body }) },
}))
vi.mock('@/lib/report-export', () => ({
  todayStamp: () => '2026-12-28',
  exportBlocksToExcel: async (blocks: { chartElement?: unknown }[], filename: string) => {
    h.files.push({ kind: 'blocos-xlsx', filename, blocos: blocks.map(b => ({ ...b, chartElement: b.chartElement ? 'elemento' : null })) })
  },
  exportBlocksToPDF: async (blocks: { chartElement?: unknown }[], opts: unknown) => {
    h.files.push({ kind: 'blocos-pdf', opts, blocos: blocks.map(b => ({ ...b, chartElement: b.chartElement ? 'elemento' : null })) })
  },
}))

import Page from '@/app/(app)/relatorios/page'

// ── dados inventados ───────────────────────────────────────────────────────
const produtos: Record<string, unknown>[] = [
  { id: 'p3', name: 'Detergente', category: 'Limpeza', min_stock: 4, quantity: 10, unit: 'un', type: 'non_perishable', expiration_date: null, last_purchase_value: 5.5 },
  { id: 'p1', name: 'Arroz', category: 'Alimentos', min_stock: 5, quantity: 3, unit: 'kg', type: 'non_perishable', expiration_date: null, last_purchase_value: 20 },
  { id: 'p2', name: 'Café', category: 'Alimentos', min_stock: 2, quantity: 0, unit: 'un', type: 'perishable', expiration_date: '2027-03-10', last_purchase_value: null },
]
const saldosPorDeposito = [
  { product_id: 'p1', product_name: 'Arroz', category: 'Alimentos', unit: 'kg', total_quantity: 3, location_id: 'loc-1', location_name: 'Depósito A', location_quantity: 3 },
  { product_id: 'p3', product_name: 'Detergente', category: 'Limpeza', unit: 'un', total_quantity: 10, location_id: 'loc-2', location_name: 'Depósito B', location_quantity: 10 },
]
const movimentos = [
  { id: 'm1', type: 'in', quantity: 10, created_at: '2026-12-20T15:00:00Z', note: 'Compra', location_id: 'loc-1', product: { name: 'Arroz', category: 'Alimentos' } },
  { id: 'm2', type: 'out', quantity: 4, created_at: '2026-12-21T15:00:00Z', note: null, location_id: 'loc-1', product: { name: 'Arroz', category: 'Alimentos' } },
  { id: 'm3', type: 'out', quantity: 2, created_at: '2026-12-22T15:00:00Z', note: 'Culto', location_id: null, product: { name: 'Detergente', category: 'Limpeza' } },
  { id: 'm4', type: 'adjustment', quantity: 1, created_at: '2026-12-23T15:00:00Z', note: null, location_id: 'loc-2', product: { name: 'Detergente', category: 'Limpeza' } },
]
const anoAnterior = [
  { type: 'in', quantity: 5, created_at: '2025-12-20T15:00:00Z' },
  { type: 'out', quantity: 8, created_at: '2025-12-21T15:00:00Z' },
]
const porMinisterio = [
  { quantity: 3, ministry: { id: 'min-1', name: 'Louvor' }, product: { name: 'Arroz', category: 'Alimentos' } },
  { quantity: 2, ministry: { id: 'min-1', name: 'Louvor' }, product: { name: 'Café', category: 'Alimentos' } },
  { quantity: 1, ministry: null, product: { name: 'Arroz', category: 'Alimentos' } },
]
const porEvento = [
  { quantity: 6, event: { id: 'ev-1', name: 'Conferência', event_date: '2026-11-15' }, product: { name: 'Arroz', category: 'Alimentos' } },
  { quantity: 2, event: null, product: { name: 'Café', category: 'Alimentos' } },
]
const precos = [
  { id: 'pr1', unit_cost: 20, supplier: 'Mercado Exemplo', quantity: 3, created_at: '2026-12-10T15:00:00Z', product: { id: 'p1', name: 'Arroz', category: 'Alimentos' } },
  { id: 'pr2', unit_cost: 5.5, supplier: null, quantity: 10, created_at: '2026-12-12T15:00:00Z', product: { id: 'p3', name: 'Detergente', category: 'Limpeza' } },
]
const compras = [
  { id: 'f1', supplier: 'Mercado Exemplo', supplier_cnpj: '12345678000190', nfe_key: 'chave-1', quantity: 3, unit_cost: 20 },
  { id: 'f2', supplier: 'Mercado Exemplo', supplier_cnpj: '12345678000190', nfe_key: 'chave-2', quantity: 1, unit_cost: '15.5' },
  { id: 'f3', supplier: 'Padaria Local', supplier_cnpj: null, nfe_key: null, quantity: 2, unit_cost: null },
  { id: 'f4', supplier: 'Padaria Local ', supplier_cnpj: null, nfe_key: null, quantity: 4, unit_cost: 3 },
]
const auditoria = [
  { id: 'a1', action: 'create', entity: 'products', description: 'Produto criado', created_at: '2026-12-20T15:00:00Z', user_id: 'u1', user: { name: 'Pessoa Teste', email: 'pessoa@example.invalid' } },
  { id: 'a2', action: 'delete', entity: 'members', description: null, created_at: '2026-12-21T15:00:00Z', user_id: 'u2', user: null },
]
const bens: Record<string, unknown>[] = [
  { id: 'b1', name: 'Mesa de som', category: 'Som', ministry_id: null, ministry: null, status: 'ativo', acquisition_value: 1000, acquisition_date: '2024-12-28', useful_life_years: 10, quantity: 1, nfe_key: 'chave-b1', nfe_file_path: null, physical_location: 'Sala 1', location_id: null },
  { id: 'b2', name: 'Cadeiras', category: 'Mobiliário', ministry_id: null, ministry: null, status: 'emprestado', acquisition_value: null, acquisition_date: null, useful_life_years: null, quantity: 20, nfe_key: null, nfe_file_path: null, physical_location: '  ', location_id: null },
  { id: 'b3', name: 'Projetor', category: null, ministry_id: 'min-1', ministry: { name: 'Louvor' }, status: 'em_manutencao', acquisition_value: 2000, acquisition_date: '2026-06-28', useful_life_years: 5, quantity: 2, nfe_key: null, nfe_file_path: null, physical_location: '', location_id: null },
]
const emprestimos = [
  { id: 'e1', patrimonio_id: 'b2', responsible_person: 'Responsável Exemplo', expected_return_date: '2026-12-01', created_at: '2026-11-20T15:00:00Z', patrimonio: { name: 'Cadeiras', status: 'emprestado' } },
  { id: 'e2', patrimonio_id: 'b3', responsible_person: 'Outra Pessoa', expected_return_date: '2027-01-10', created_at: '2026-12-02T15:00:00Z', patrimonio: { name: 'Projetor', status: 'em_manutencao' } },
]
const manutencoes = [
  { id: 'mt1', date: '2026-12-05', description: 'Troca de cabo', cost: 150, patrimonio: { name: 'Mesa de som' } },
  { id: 'mt2', date: '2026-12-10', description: 'Revisão geral', cost: null, patrimonio: { name: 'Projetor' } },
]
const rankingManutencao = [
  { patrimonio_id: 'b1', patrimonio: { name: 'Mesa de som', category: 'Som' } },
  { patrimonio_id: 'b1', patrimonio: { name: 'Mesa de som', category: 'Som' } },
  { patrimonio_id: 'b3', patrimonio: { name: 'Projetor', category: null } },
]

let erroFornecedores: string | null = null
function responder(c: FakeCall): FakeResult {
  const s = c.select
  switch (c.table) {
    case 'locations': return { data: [{ id: 'loc-1', name: 'Depósito A' }, { id: 'loc-2', name: 'Depósito B' }] }
    case 'products': return { data: produtos }
    case 'product_categories': return { data: [{ name: 'Alimentos' }, { name: 'Limpeza' }] }
    case 'product_location_balance': return { data: saldosPorDeposito }
    case 'audit_log': return { data: auditoria }
    case 'patrimonio': return { data: bens }
    case 'patrimonio_movimentacoes': return { data: emprestimos }
    case 'patrimonio_manutencoes': return { data: s.startsWith('patrimonio_id') ? rankingManutencao : manutencoes }
    case 'stock_movements':
      if (s === 'product_id,location_id') return { data: [{ product_id: 'p1', location_id: 'loc-1' }, { product_id: 'p3', location_id: 'loc-2' }] }
      if (s.startsWith('id,type,quantity')) return { data: movimentos }
      if (s === 'type,quantity,created_at') return { data: anoAnterior }
      if (s.startsWith('quantity,ministry')) return { data: porMinisterio }
      if (s.startsWith('quantity,event')) return { data: porEvento }
      if (s.startsWith('id,unit_cost')) return { data: precos }
      if (s === 'id') return { count: 7 }
      if (s.startsWith('id,supplier')) return erroFornecedores ? { error: { message: erroFornecedores } } : { data: compras }
  }
  throw new Error(`consulta não prevista: ${c.table} / ${s}`)
}

let calls: FakeCall[]
beforeEach(() => {
  const fake = createFakeSupabase(responder)
  h.client = fake.client
  calls = fake.calls
  h.files = []
  h.tables = []
  h.search = new URLSearchParams()
  erroFornecedores = null
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-28T15:00:00Z'))
  vi.spyOn(console, 'log').mockImplementation(() => {})
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.restoreAllMocks()
})

const settle = async () => { for (let i = 0; i < 5; i++) await act(async () => { await new Promise(r => setTimeout(r, 5)) }) }
const novoUsuario = () => userEvent.setup({ delay: null })

async function abrir(user: ReturnType<typeof novoUsuario>, aba?: string) {
  const r = render(<Page />)
  await settle()
  if (aba) { await user.click(screen.getByRole('tab', { name: aba })); await settle() }
  return r
}
/** Tela sem a barra de abas (idêntica em todas e cheia de ícones), para o snapshot ficar do tamanho do conteúdo. */
function corpo(container: HTMLElement) {
  const c = container.cloneNode(true) as HTMLElement
  c.querySelector('[role=tablist]')?.remove()
  return c
}
const ultimaConsulta = (tabela: string, inicio: string) =>
  [...calls].reverse().find(c => c.table === tabela && c.select.startsWith(inicio))!

const ABAS: [string, string][] = [
  ['Inventário', 'Inventário completo — 3 produto(s)'],
  ['Movimentações', 'Variação ano a ano'],
  ['Críticos', 'Itens críticos — 2 produto(s)'],
  ['Consumo', 'Ranking — produtos mais movimentados'],
  ['Depósitos', 'Resumo por depósito'],
  ['Ministérios', 'Louvor'],
  ['Eventos', 'Conferência'],
  ['Preços', 'Baseado em 2 de 7 entradas'],
  ['Fornecedores', 'Total gasto no período'],
  ['Auditoria', 'Produto criado'],
  ['Patrimônio', 'Bens por categoria'],
]

describe('Relatórios — estrutura', () => {
  it('mostra as 11 abas, com Inventário ativa, e o botão do relatório completo', async () => {
    await abrir(novoUsuario())
    const abas = screen.getAllByRole('tab')
    expect(abas.map(a => a.textContent)).toEqual(ABAS.map(a => a[0]))
    expect(abas.filter(a => a.getAttribute('aria-selected') === 'true').map(a => a.textContent)).toEqual(['Inventário'])
    expect(screen.getByRole('button', { name: 'Exportar relatório completo (Excel)' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Exportar relatório completo (PDF)' })).toBeTruthy()
  })

  it('ao abrir carrega a base e as movimentações da igreja ativa (e nada das outras abas)', async () => {
    await abrir(novoUsuario())
    expect(calls.map(c => `${c.table}|${c.select}`).sort()).toMatchSnapshot()
    for (const c of calls) expect(opArgs(c, 'eq').some(a => a[0] === 'church_id' && a[1] === 'church-1')).toBe(true)
  })
})

describe('Relatórios — cada aba', () => {
  it.each(ABAS)('aba %s', async (aba, texto) => {
    const { container } = await abrir(novoUsuario(), aba)
    expect(screen.getAllByText((_, el) => !!el?.textContent?.includes(texto)).length).toBeGreaterThan(0)
    expect(screen.getByRole('tab', { name: aba }).getAttribute('aria-selected')).toBe('true')
    expect(corpo(container)).toMatchSnapshot()
  })
})

describe('Relatórios — consultas por aba', () => {
  it('cada aba monta a consulta esperada (tabela, select e filtros)', async () => {
    const user = novoUsuario()
    await abrir(user)
    const base = calls.length
    for (const [aba] of ABAS.slice(1)) { await user.click(screen.getByRole('tab', { name: aba })); await settle() }
    const resumo = calls.slice(base).map(c => ({ tabela: c.table, select: c.select, opcoes: c.selectOpts ?? null, filtros: c.ops }))
    expect(resumo).toMatchSnapshot()
  })
})

describe('Relatórios — interação', () => {
  it('ordena o inventário pela coluna e inverte no segundo clique', async () => {
    const user = novoUsuario()
    await abrir(user)
    const nomes = () => screen.getAllByRole('row').slice(1).map(r => within(r).getAllByRole('cell')[0].textContent)
    expect(nomes()).toEqual(['Detergente', 'Arroz', 'Café'])
    await user.click(screen.getByRole('columnheader', { name: 'Produto' }))
    expect(nomes()).toEqual(['Arroz', 'Café', 'Detergente'])
    expect(screen.getByRole('columnheader', { name: 'Produto ↑' })).toBeTruthy()
    await user.click(screen.getByRole('columnheader', { name: 'Produto ↑' }))
    expect(nomes()).toEqual(['Detergente', 'Café', 'Arroz'])
    expect(screen.getByRole('columnheader', { name: 'Produto ↓' })).toBeTruthy()
  })

  it('filtra por categoria e por depósito, e o contador acompanha', async () => {
    const user = novoUsuario()
    await abrir(user)
    const [categoria, deposito] = screen.getAllByRole('combobox')
    await user.selectOptions(categoria, 'Limpeza')
    expect(screen.getByText('Inventário completo — 1 produto(s)')).toBeTruthy()
    expect(screen.getByText('1 registro(s)')).toBeTruthy()
    await user.selectOptions(categoria, 'all')
    await user.selectOptions(deposito, 'Depósito A')
    expect(screen.getByText('Inventário completo — 1 produto(s)')).toBeTruthy()
    expect(screen.getAllByRole('row').slice(1).map(r => within(r).getAllByRole('cell')[0].textContent)).toEqual(['Arroz'])
  })

  it('muda o período de ministérios e eventos e refaz a consulta com o novo limite', async () => {
    const user = novoUsuario()
    await abrir(user, 'Ministérios')
    await user.click(screen.getByRole('button', { name: '7 dias' }))
    await settle()
    expect(opArgs(ultimaConsulta('stock_movements', 'quantity,ministry'), 'gte')).toEqual([['created_at', '2026-12-21T15:00:00.000Z']])
    await user.click(screen.getByRole('tab', { name: 'Eventos' }))
    await settle()
    await user.click(screen.getByRole('button', { name: '1 ano' }))
    await settle()
    expect(opArgs(ultimaConsulta('stock_movements', 'quantity,event'), 'gte')).toEqual([['created_at', '2025-12-28T15:00:00.000Z']])
  })

  it('filtra preços por produto (a lista de produtos vem das próprias linhas)', async () => {
    const user = novoUsuario()
    await abrir(user, 'Preços')
    const seletor = screen.getAllByRole('combobox')[0]
    expect(within(seletor).getAllByRole('option').map(o => o.textContent)).toEqual(['Todos os produtos', 'Arroz', 'Detergente'])
    await user.selectOptions(seletor, 'p1')
    await settle()
    expect(opArgs(ultimaConsulta('stock_movements', 'id,unit_cost'), 'eq')).toContainEqual(['product_id', 'p1'])
    expect(opArgs(ultimaConsulta('stock_movements', 'id'), 'eq')).toContainEqual(['product_id', 'p1'])
  })

  it('auditoria: pede a 1ª página (20 por vez) e desabilita Anterior e Próximo quando há menos de 20', async () => {
    const user = novoUsuario()
    await abrir(user, 'Auditoria')
    expect(opArgs(ultimaConsulta('audit_log', 'id,action'), 'range')).toEqual([[0, 19]])
    expect((screen.getByRole('button', { name: '← Anterior' }) as HTMLButtonElement).disabled).toBe(true)
    expect((screen.getByRole('button', { name: 'Próximo →' }) as HTMLButtonElement).disabled).toBe(true)
    expect(screen.getByText('Pág. 1')).toBeTruthy()
  })

  it('fornecedores: mostra o erro de leitura em vez de uma lista vazia', async () => {
    erroFornecedores = 'falha simulada'
    await abrir(novoUsuario(), 'Fornecedores')
    expect(screen.getByText('Não foi possível carregar os fornecedores: falha simulada')).toBeTruthy()
  })

  it('patrimônio: as pendências trocam de lista ao clicar na categoria', async () => {
    const user = novoUsuario()
    await abrir(user, 'Patrimônio')
    const nomesPendencia = () => {
      const tabela = screen.getByRole('button', { name: /^Sem nota fiscal/ }).closest('.ui-panel')!
      return within(tabela as HTMLElement).queryAllByRole('row').slice(1).map(r => within(r).getAllByRole('cell')[0].textContent)
    }
    expect(nomesPendencia()).toEqual(['Cadeiras', 'Projetor'])
    await user.click(screen.getByRole('button', { name: /^Sem ministério/ }))
    expect(nomesPendencia()).toEqual(['Mesa de som', 'Cadeiras'])
    await user.click(screen.getByRole('button', { name: /^Sem valor/ }))
    expect(nomesPendencia()).toEqual(['Cadeiras'])
    await user.click(screen.getByRole('button', { name: /^Sem localização/ }))
    expect(nomesPendencia()).toEqual(['Cadeiras', 'Projetor'])
  })
})

describe('Relatórios — exportações', () => {
  it.each(ABAS)('Excel da aba %s', async (aba) => {
    const user = novoUsuario()
    await abrir(user, aba)
    await user.click(screen.getByRole('button', { name: 'Exportar Excel' }))
    await waitFor(() => expect(h.files).toHaveLength(1))
    expect(h.files[0]).toMatchSnapshot()
  })

  it.each(ABAS)('PDF da aba %s', async (aba) => {
    const user = novoUsuario()
    await abrir(user, aba)
    await user.click(screen.getByRole('button', { name: 'Exportar PDF' }))
    await waitFor(() => expect(h.files).toHaveLength(1))
    expect(h.files[0]).toMatchSnapshot()
  })

  it('relatório completo (Excel): reúne os blocos de todas as abas', async () => {
    const user = novoUsuario()
    await abrir(user, 'Depósitos')
    await user.click(screen.getByRole('button', { name: 'Exportar relatório completo (Excel)' }))
    await waitFor(() => expect(h.files).toHaveLength(1))
    expect(h.files[0]).toMatchSnapshot()
  })

  it('relatório completo (PDF): mesmos blocos, com título, igreja e período', async () => {
    const user = novoUsuario()
    await abrir(user, 'Consumo')
    await user.click(screen.getByRole('button', { name: 'Exportar relatório completo (PDF)' }))
    await waitFor(() => expect(h.files).toHaveLength(1))
    expect(h.files[0]).toMatchSnapshot()
  })
})
