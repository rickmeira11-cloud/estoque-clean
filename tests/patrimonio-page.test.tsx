// @vitest-environment jsdom
// Teste de caracterização da tela Patrimônio: trava o que a lista, a ficha e os modais mostram e, principalmente, o que cada
// ação GRAVA (tabela, operação, dados e filtros), para a página poder ser dividida em componentes sem mudar o comportamento.
// Sem rede: Supabase, storage, planilha (fetch), exportação (xlsx/jspdf) são falsos; dados inventados; data congelada.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createFakeSupabase, opArgs, type FakeCall, type FakeResult } from './helpers/supabase-fake'

process.env.TZ = 'America/Sao_Paulo'

const h = vi.hoisted(() => ({
  client: null as unknown,
  files: [] as unknown[],
  tables: [] as unknown[],
  uploads: [] as unknown[],
  removidos: [] as string[][],
  admin: true,
  falhar: ((_c: unknown, _op: string) => null) as (c: { table: string; ops: unknown[][] }, op: string) => string | null,
  existente: null as { id: string } | null,
  profile: { id: 'user-1', church_id: 'church-1', role: 'admin', church: { name: 'Igreja Exemplo' } },
}))

vi.mock('@/lib/supabase/client', () => ({ createClient: () => h.client }))
vi.mock('@/hooks/useProfile', () => ({ useProfile: () => ({ profile: h.profile, isAdmin: h.admin }) }))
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
    constructor() { h.tables = [] }
    setFillColor() {} rect() {} setTextColor() {} setFontSize() {} setFont() {} setDrawColor() {} line() {}
    text(t: unknown) { this.textos.push(String(t)) }
    save(name: string) { h.files.push({ kind: 'pdf', name, textos: this.textos, tabelas: h.tables }) }
  },
}))
vi.mock('jspdf-autotable', () => ({
  default: (_doc: unknown, opts: { head: unknown; body: unknown }) => { h.tables.push({ cabecalho: opts.head, linhas: opts.body }) },
}))

import Page from '@/app/(app)/patrimonio/page'
import { ConfirmHost } from '@/components/ConfirmDialog'

// ── dados inventados ───────────────────────────────────────────────────────
const minist = [{ id: 'min-1', name: 'Louvor' }, { id: 'min-2', name: 'Mídia' }]
const locais = [{ id: 'loc-1', name: 'Auditório' }]
const base: Record<string, unknown> = { description: null, serial_number: null, barcode: null, location_id: null, ministry_id: null, nfe_key: null, nfe_file_path: null, notes: null, is_active: true, ministry: null, location: null }
const bens = [
  { ...base, id: 'b3', name: 'Cadeiras', category: 'Mobiliário', status: 'emprestado', quantity: 10, acquisition_value: 200, acquisition_date: '2025-06-01', useful_life_years: 10, depreciation_rate: 10, physical_location: 'Depósito' },
  { ...base, id: 'b1', name: 'Mesa de som', category: 'Áudio', status: 'ativo', quantity: 1, acquisition_value: 1000, acquisition_date: '2024-12-28', useful_life_years: 10, depreciation_rate: 10, physical_location: 'Sala 1', ministry_id: 'min-1', ministry: { name: 'Louvor' }, external_id: 'PL-1', supplier: 'Loja Exemplo', serial_number: 'SN-100', nfe_key: '1'.repeat(44), nfe_file_path: 'church-1/100.pdf' },
  { ...base, id: 'b5', name: 'Microfone', category: 'Áudio', status: 'emprestado', quantity: 1, acquisition_value: 150, acquisition_date: '2026-01-10', useful_life_years: 5, depreciation_rate: 20, physical_location: null },
  { ...base, id: 'b2', name: 'Projetor', category: 'Vídeo', status: 'em_manutencao', quantity: 2, acquisition_value: 3000, acquisition_date: '2023-12-28', useful_life_years: 5, depreciation_rate: 20, physical_location: 'Auditório', description: 'Modelo X', ministry_id: 'min-2', ministry: { name: 'Mídia' } },
  { ...base, id: 'b4', name: 'Violão', category: 'Instrumento Musical', status: 'baixado', quantity: 1, acquisition_value: null, acquisition_date: null, useful_life_years: 5, depreciation_rate: 20, physical_location: null },
]
const emprestimos = [
  { id: 'mv1', patrimonio_id: 'b3', type: 'emprestimo', responsible_person: 'Pessoa Teste', expected_return_date: '2026-12-20', created_at: '2026-12-10T15:00:00Z', patrimonio: { name: 'Cadeiras', status: 'emprestado' } },
  { id: 'mv2', patrimonio_id: 'b5', type: 'emprestimo', responsible_person: 'Outra Pessoa', expected_return_date: '2026-12-30', created_at: '2026-12-11T15:00:00Z', patrimonio: { name: 'Microfone', status: 'emprestado' } },
  { id: 'mv3', patrimonio_id: 'b1', type: 'devolucao', responsible_person: null, expected_return_date: null, created_at: '2026-12-12T15:00:00Z', patrimonio: { name: 'Mesa de som', status: 'ativo' } },
  { id: 'mv4', patrimonio_id: 'b1', type: 'emprestimo', responsible_person: 'Pessoa Antiga', expected_return_date: '2026-11-01', created_at: '2026-11-01T15:00:00Z', patrimonio: { name: 'Mesa de som', status: 'ativo' } },
]
const avisosManut = [
  { patrimonio_id: 'b1', date: '2026-11-02', next_maintenance_date: '2026-12-10', patrimonio: { name: 'Mesa de som', is_active: true } },
  { patrimonio_id: 'b2', date: '2026-12-01', next_maintenance_date: '2027-01-05', patrimonio: { name: 'Projetor', is_active: true } },
  { patrimonio_id: 'b2', date: '2026-06-01', next_maintenance_date: '2026-01-01', patrimonio: { name: 'Projetor', is_active: true } },
]
const propostas: Record<string, unknown>[] = [
  { id: 'pc1', external_id: 'X-10', change_type: 'criar', status: 'pendente', patrimonio_id: null, diff_fields: null, current_data: null, proposed_data: { external_id: 'X-10', name: 'Amplificador', quantity: 2, acquisition_value: 800, ministry_id: 'min-1', description: 'Modelo teste' } },
  { id: 'pc2', external_id: 'PL-1', change_type: 'atualizar', status: 'pendente', patrimonio_id: 'b1', diff_fields: ['name', 'acquisition_value'], current_data: { name: 'Mesa de som', acquisition_value: 1000 }, proposed_data: { name: 'Mesa de som digital', acquisition_value: 1200 } },
  { id: 'pc3', external_id: 'X-3', change_type: 'sumiu_planilha', status: 'pendente', patrimonio_id: null, diff_fields: null, current_data: { name: 'Violão' }, proposed_data: null },
]
const manutDetalhe = [{ id: 'ma1', date: '2026-11-02', description: 'Limpeza geral', cost: 80, performed_by: 'Técnico Exemplo', next_maintenance_date: '2026-12-10' }]
const movsDetalhe: Record<string, unknown>[] = [{ id: 'mv9', type: 'emprestimo', responsible_person: 'Pessoa Teste', expected_return_date: '2026-12-20', actual_return_date: null, notes: 'Para o culto', created_at: '2026-12-01T15:00:00Z', from_ministry: null, to_ministry: { name: 'Louvor' } }]

const ESCRITAS = ['insert', 'update', 'delete']
function responder(call: FakeCall): FakeResult {
  const escrita = call.ops.find(o => ESCRITAS.includes(o[0] as string))
  if (escrita) {
    const msg = h.falhar(call, escrita[0] as string)
    if (msg === 'vazio') return { data: [] }
    if (msg) return { error: { message: msg } }
    if (call.table === 'ministries') return { data: { id: 'min-novo' } }
    const ids = call.ops.find(o => o[0] === 'in' && o[1] === 'id')
    if (ids) return { data: (ids[2] as string[]).map(id => ({ id })) }
    return { data: [{ id: 'linha-gravada' }] }
  }
  switch (call.table) {
    case 'patrimonio': return call.select.startsWith('*,ministry') ? { data: bens } : { data: h.existente }
    case 'locations': return { data: locais }
    case 'ministries': return { data: minist }
    case 'patrimonio_movimentacoes': return { data: call.select.startsWith('id,patrimonio_id') ? emprestimos : movsDetalhe }
    case 'patrimonio_pending_changes': return { data: propostas }
    case 'patrimonio_manutencoes': return { data: call.select.startsWith('patrimonio_id') ? avisosManut : manutDetalhe }
    default: return { data: [] }
  }
}

let calls: FakeCall[] = []
const escritas = () => calls.filter(c => c.ops.some(o => ESCRITAS.includes(o[0] as string))).map(c => {
  const o = c.ops.find(x => ESCRITAS.includes(x[0] as string))!
  return { tabela: c.table, op: o[0], dados: o[1], filtros: c.ops.filter(x => !ESCRITAS.includes(x[0] as string)).map(x => x.join(':')) }
})
const semAudit = () => escritas().filter(e => e.tabela !== 'audit_log')
const audits = () => escritas().filter(e => e.tabela === 'audit_log').map(e => (e.dados as { action: string; description: string }))

beforeEach(() => {
  const fake = createFakeSupabase(responder)
  h.client = {
    ...fake.client,
    storage: {
      from: (bucket: string) => ({
        upload: async (path: string, _f: unknown, opts: unknown): Promise<{ error: null }> => { h.uploads.push({ bucket, path, opts }); return { error: null } },
        remove: async (paths: string[]): Promise<Record<string, unknown>> => { h.removidos.push(paths); return { data: paths.map(name => ({ name })), error: null } },
        createSignedUrl: async (): Promise<Record<string, unknown>> => ({ data: { signedUrl: 'https://exemplo.invalid/arquivo' }, error: null }),
      }),
    },
  }
  calls = fake.calls
  h.files = []; h.tables = []; h.uploads = []; h.removidos = []
  h.admin = true; h.falhar = () => null; h.existente = null
  localStorage.clear()
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-28T15:00:00Z'))
  vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

const settle = async () => { for (let i = 0; i < 5; i++) await act(async () => { await new Promise(r => setTimeout(r, 5)) }) }
const novoUsuario = () => userEvent.setup()
async function abrirPagina() {
  const r = render(<><Page /><ConfirmHost /></>)
  await screen.findByText('Gestão de bens imobilizados')
  await settle()
  return r
}
const tabela = () => within(screen.getByRole('table'))
async function abrirFicha(user: ReturnType<typeof userEvent.setup>, nome: string) {
  await user.click(tabela().getByText(nome))
  await screen.findByRole('button', { name: 'Voltar' })
  await settle()
}
// os rótulos não têm htmlFor: o campo é o input/select vizinho do rótulo
function campo(rotulo: string): HTMLInputElement {
  const l = screen.getByText(rotulo, { selector: 'label' })
  return l.parentElement!.querySelector('input,select') as HTMLInputElement
}
const preencher = (rotulo: string, v: string) => fireEvent.change(campo(rotulo), { target: { value: v } })
const botao = (nome: string | RegExp) => screen.getByRole('button', { name: nome })
async function confirmar(user: ReturnType<typeof userEvent.setup>, rotulo: string) {
  await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: rotulo }))
  await settle()
}
function corpo(container: HTMLElement) { return container.cloneNode(true) as HTMLElement }
const enviarArquivo = (input: HTMLInputElement, file: File) => fireEvent.change(input, { target: { files: [file] } })
const campoArquivo = (container: HTMLElement, accept: string) => container.querySelector(`input[type=file][accept="${accept}"]`) as HTMLInputElement

// ─────────────────────────────────────────────────────────────────────────────
describe('Patrimônio — lista', () => {
  it('lê as tabelas certas, sempre filtradas pela igreja', async () => {
    await abrirPagina()
    expect(calls.map(c => `${c.table}|${c.select}|${c.ops.map(o => o.map(a => JSON.stringify(a)).join(':')).join(',')}`).sort()).toMatchSnapshot()
    for (const c of calls) expect(opArgs(c, 'eq').some(a => a[0] === 'church_id' && a[1] === 'church-1')).toBe(true)
    expect(escritas()).toEqual([])
  })

  it('tela em lista (resumo, alertas de empréstimo e manutenção)', async () => {
    const { container } = await abrirPagina()
    expect(corpo(container)).toMatchSnapshot()
  })

  it('resumo soma aquisição e valor depreciado de todos os bens', async () => {
    await abrirPagina()
    expect(screen.getByText('Total de bens').nextSibling?.textContent).toBe('5')
    expect(screen.getByText('Valor de aquisição').nextSibling?.textContent?.replace(/\u00a0/g, ' ')).toBe('R$ 9.150,00') // o formatador usa espaço sem quebra
    expect(screen.getByText('Valor atual (depreciado)').nextSibling?.textContent).toMatchSnapshot()
  })

  it('alertas: empréstimo vencido, devolução em 7 dias, manutenção vencida e a próxima; só o mais recente de cada bem conta', async () => {
    await abrirPagina()
    expect(screen.getByText('1 empréstimo(s) com devolução vencida')).toBeTruthy()
    expect(screen.getByText('1 devolução(ões) nos próximos 7 dias')).toBeTruthy()
    expect(screen.getByText('1 manutenção(ões) vencida(s)')).toBeTruthy()
    expect(screen.getByText('1 manutenção(ões) nos próximos 30 dias')).toBeTruthy()
  })

  it('alterna para cards e lembra a escolha', async () => {
    const user = novoUsuario()
    const { container } = await abrirPagina()
    await user.click(screen.getByRole('button', { name: /Cards/ }))
    expect(localStorage.getItem('patrimonio_view')).toBe('cards')
    expect(screen.queryByRole('table')).toBeNull()
    expect(corpo(container)).toMatchSnapshot()
  })

  it('abre em cards quando a escolha anterior ficou salva', async () => {
    localStorage.setItem('patrimonio_view', 'cards')
    await abrirPagina()
    expect(screen.queryByRole('table')).toBeNull()
  })

  it('busca por nome e filtra por status', async () => {
    const user = novoUsuario()
    await abrirPagina()
    await user.type(screen.getByPlaceholderText('Buscar bem...'), 'pro')
    expect(tabela().queryByText('Mesa de som')).toBeNull()
    expect(tabela().getByText('Projetor')).toBeTruthy()
    await user.clear(screen.getByPlaceholderText('Buscar bem...'))
    await user.selectOptions(screen.getByLabelText('Status'), 'baixado')
    expect(tabela().getByText('Violão')).toBeTruthy()
    expect(tabela().queryByText('Projetor')).toBeNull()
    await user.type(screen.getByPlaceholderText('Buscar bem...'), 'zzz')
    expect(screen.getByText('Nenhum bem encontrado com os filtros.')).toBeTruthy()
  })

  it('quem não é admin não vê cadastro, importação nem verificação da planilha', async () => {
    h.admin = false
    await abrirPagina()
    expect(screen.queryByRole('button', { name: 'Novo bem' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Verificar planilha agora' })).toBeNull()
    expect(screen.queryByText('Importar planilha')).toBeNull()
    expect(screen.getByRole('button', { name: 'Excel' })).toBeTruthy()
  })
})

// ─────────────────────────────────────────────────────────────────────────────
describe('Patrimônio — cadastro e edição', () => {
  it('exige o nome e não grava nada sem ele', async () => {
    const user = novoUsuario()
    await abrirPagina()
    await user.click(botao('Novo bem'))
    await user.click(botao('Cadastrar'))
    expect(screen.getByText('Nome é obrigatório')).toBeTruthy()
    expect(escritas()).toEqual([])
  })

  it('cadastra um bem: insert com os dados do formulário + audit_log, avisa e recarrega', async () => {
    const user = novoUsuario()
    await abrirPagina()
    const leiturasAntes = calls.length
    await user.click(botao('Novo bem'))
    preencher('Nome *', '  Amplificador  ')
    await user.selectOptions(campo('Categoria (tipo do bem)'), 'Áudio')
    preencher('Quantidade', '3')
    await user.selectOptions(campo('Localização'), 'loc-1')
    await user.selectOptions(campo('Ministério responsável'), 'min-1')
    preencher('Valor de aquisição (R$)', '450.5')
    preencher('Data de aquisição', '2026-12-01')
    preencher('Depreciação anual (%)', '15')
    preencher('Fornecedor', 'Loja Exemplo')
    preencher('Chave da NF-e', '12ab34' + 'x'.repeat(50))
    await user.click(botao('Cadastrar'))
    await settle()
    expect(semAudit()).toEqual([{
      tabela: 'patrimonio', op: 'insert', filtros: [],
      dados: {
        church_id: 'church-1', name: 'Amplificador', description: null, category: 'Áudio', serial_number: null, barcode: null,
        acquisition_date: '2026-12-01', acquisition_value: 450.5, useful_life_years: 5, depreciation_rate: 15,
        location_id: 'loc-1', physical_location: null, ministry_id: 'min-1', notes: null, supplier: 'Loja Exemplo',
        quantity: 3, nfe_key: '1234', nfe_file_path: null,
      },
    }])
    expect(audits()).toEqual([{ church_id: 'church-1', user_id: 'user-1', action: 'create_patrimonio', entity: 'patrimonio', description: 'Cadastrou Amplificador' }])
    expect(screen.getByText('Bem cadastrado!')).toBeTruthy()
    expect(screen.queryByText('Novo bem', { selector: 'h3' })).toBeNull()
    expect(calls.length).toBeGreaterThan(leiturasAntes + 3) // recarregou a lista
  })

  it('edita um bem: formulário vem preenchido, update filtrado pelo id + audit_log', async () => {
    const user = novoUsuario()
    await abrirPagina()
    await abrirFicha(user, 'Mesa de som')
    await user.click(botao('Editar'))
    expect(campo('Nome *').value).toBe('Mesa de som')
    expect(campo('Valor de aquisição (R$)').value).toBe('1000')
    expect(campo('Fornecedor').value).toBe('Loja Exemplo')
    expect(screen.getByText('Editar bem')).toBeTruthy()
    preencher('Nome *', 'Mesa de som digital')
    await user.click(botao('Atualizar'))
    await settle()
    const [u] = semAudit()
    expect(u).toMatchObject({ tabela: 'patrimonio', op: 'update', filtros: ['eq:id:b1'] })
    expect(u.dados).toMatchObject({ church_id: 'church-1', name: 'Mesa de som digital', category: 'Áudio', acquisition_value: 1000, ministry_id: 'min-1', quantity: 1, nfe_key: '1'.repeat(44), nfe_file_path: 'church-1/100.pdf', supplier: 'Loja Exemplo', physical_location: 'Sala 1' })
    expect(audits()).toEqual([{ church_id: 'church-1', user_id: 'user-1', action: 'update_patrimonio', entity: 'patrimonio', description: 'Editou Mesa de som digital' }])
    // depois de salvar, volta para a ficha do bem
    expect(await screen.findByRole('button', { name: 'Voltar' })).toBeTruthy()
  })

  it('erro do banco: mostra a mensagem, mantém o modal e não grava audit_log', async () => {
    h.falhar = c => (c.table === 'patrimonio' ? 'violação de regra' : null)
    const user = novoUsuario()
    await abrirPagina()
    await user.click(botao('Novo bem'))
    preencher('Nome *', 'Amplificador')
    await user.click(botao('Cadastrar'))
    await settle()
    expect(screen.getByText('violação de regra')).toBeTruthy()
    expect(screen.getByText('Novo bem', { selector: 'h3' })).toBeTruthy()
    expect(audits()).toEqual([])
    expect(botao('Cadastrar').hasAttribute('disabled')).toBe(false)
  })

  it('o banco não devolve a linha (permissão negada sem erro): avisa, mantém o modal e não grava audit_log', async () => {
    h.falhar = c => (c.table === 'patrimonio' ? 'vazio' : null)
    const user = novoUsuario()
    await abrirPagina()
    await user.click(botao('Novo bem'))
    preencher('Nome *', 'Amplificador')
    await user.click(botao('Cadastrar'))
    await settle()
    expect(screen.getByText('o banco não confirmou a gravação')).toBeTruthy()
    expect(screen.queryByText('Bem cadastrado!')).toBeNull()
    expect(screen.getByText('Novo bem', { selector: 'h3' })).toBeTruthy()
    expect(audits()).toEqual([])
  })

  it('editar sem linha confirmada também avisa e não grava audit_log', async () => {
    h.falhar = c => (c.table === 'patrimonio' ? 'vazio' : null)
    const user = novoUsuario()
    await abrirPagina()
    await abrirFicha(user, 'Mesa de som')
    await user.click(botao('Editar'))
    preencher('Nome *', 'Mesa de som digital')
    await user.click(botao('Atualizar'))
    await settle()
    expect(screen.getByText('o banco não confirmou a gravação')).toBeTruthy()
    expect(screen.queryByText('Bem atualizado!')).toBeNull()
    expect(audits()).toEqual([])
  })

  it('fechar: sem alteração fecha direto; com alteração pergunta (Esc, Cancelar) e só descarta se confirmar', async () => {
    const user = novoUsuario()
    await abrirPagina()
    await user.click(botao('Novo bem'))
    await user.click(botao('Cancelar'))
    expect(screen.queryByText('Novo bem', { selector: 'h3' })).toBeNull()

    await user.click(botao('Novo bem'))
    preencher('Nome *', 'Rascunho')
    await user.click(botao('Cancelar'))
    expect(within(await screen.findByRole('alertdialog')).getByText('Alterações não salvas')).toBeTruthy()
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Cancelar' }))
    await settle()
    expect(screen.getByText('Novo bem', { selector: 'h3' })).toBeTruthy()
    expect(campo('Nome *').value).toBe('Rascunho')

    await user.keyboard('{Escape}')
    await confirmar(user, 'Descartar')
    expect(screen.queryByText('Novo bem', { selector: 'h3' })).toBeNull()
    expect(escritas()).toEqual([])
  })

  it('nota fiscal: envia ao bucket com o tipo real do arquivo e guarda o caminho; tipo inválido é recusado', async () => {
    const user = novoUsuario()
    const { container } = await abrirPagina()
    await user.click(botao('Novo bem'))
    const entrada = campoArquivo(container, 'image/*,.pdf,.xml')
    enviarArquivo(entrada, new File(['MZ-executavel'], 'nota.pdf', { type: 'application/pdf' }))
    await settle()
    expect(h.uploads).toEqual([])
    expect(screen.getByText(/Tipo de arquivo não permitido/)).toBeTruthy()

    enviarArquivo(entrada, new File(['%PDF-1.4 conteudo'], 'nota.pdf', { type: 'application/pdf' }))
    await settle()
    expect(h.uploads).toHaveLength(1)
    expect(h.uploads[0]).toMatchObject({ bucket: 'patrimonio-nfe', path: expect.stringMatching(/^church-1\/\d+\.pdf$/), opts: { upsert: true, contentType: 'application/pdf' } })
    preencher('Nome *', 'Bem com nota')
    await user.click(botao('Cadastrar'))
    await settle()
    expect((semAudit()[0].dados as { nfe_file_path: string }).nfe_file_path).toMatch(/^church-1\/\d+\.pdf$/)
  })

  it('remover o arquivo da nota grava o bem e só então apaga o arquivo do storage', async () => {
    const user = novoUsuario()
    await abrirPagina()
    await abrirFicha(user, 'Mesa de som')
    await user.click(botao('Editar'))
    await user.click(botao('Remover arquivo'))
    await user.click(botao('Atualizar'))
    await settle()
    expect(h.removidos).toEqual([['church-1/100.pdf']])
    expect((semAudit()[0].dados as { nfe_file_path: unknown }).nfe_file_path).toBeNull()
  })

  it('se o banco não confirma a gravação, o arquivo anterior da nota NÃO é apagado do storage', async () => {
    h.falhar = c => (c.table === 'patrimonio' ? 'vazio' : null)
    const user = novoUsuario()
    await abrirPagina()
    await abrirFicha(user, 'Mesa de som')
    await user.click(botao('Editar'))
    await user.click(botao('Remover arquivo'))
    await user.click(botao('Atualizar'))
    await settle()
    expect(screen.getByText('o banco não confirmou a gravação')).toBeTruthy()
    expect(h.removidos).toEqual([])
  })

  it('falha ao remover o arquivo anterior depois de gravar: o bem fica salvo e o usuário é avisado', async () => {
    const client = h.client as { storage: { from: (b: string) => { remove: unknown } } }
    const original = client.storage.from
    client.storage.from = (b: string) => ({ ...original(b), remove: async (): Promise<Record<string, unknown>> => ({ data: null, error: { message: 'sem permissão' } }) }) as never
    const user = novoUsuario()
    await abrirPagina()
    await abrirFicha(user, 'Mesa de som')
    await user.click(botao('Editar'))
    await user.click(botao('Remover arquivo'))
    await user.click(botao('Atualizar'))
    await settle()
    expect((semAudit()[0].dados as { nfe_file_path: unknown }).nfe_file_path).toBeNull()
    expect(screen.getByText(/Bem atualizado! Porém não foi possível remover o arquivo anterior da nota fiscal\./)).toBeTruthy()
  })
})

// ─────────────────────────────────────────────────────────────────────────────
const CSV = [
  'ID,Ministério,Nome / Item,Quantidade,Descrição/Especificação/Modelo (categoria),Valor,Data aquisição/Doação,Vida útil,% Depreciação Anual,Número da NF,Fornecedor',
  'PL-1,Louvor,Mesa de som,1,Modelo A,"1.200,00",28/12/2024,10,10,,Loja Exemplo',
  'PL-9,Louvor,Projetor,1,Modelo X,"3.000,00",01/03/2025,5,20,,',
  'PL-10,Louvor,Microfone sem fio,2,Modelo Z,"300,00",15/06/2025,5,20,,',
  ',Louvor,Linha sem id,1,,,,,,,',
].join('\n')

async function abrirImportacao(user: ReturnType<typeof userEvent.setup>, container: HTMLElement) {
  enviarArquivo(campoArquivo(container, '.csv'), new File([CSV], 'planilha.csv', { type: 'text/csv' }))
  await screen.findByText('Prévia da importação')
  await settle()
  void user
}

describe('Patrimônio — importação de planilha', () => {
  it('prévia: atualiza pelo ID, cria os novos e deixa desmarcada a possível duplicata; ignora linha sem ID', async () => {
    const user = novoUsuario()
    const { container } = await abrirPagina()
    await abrirImportacao(user, container)
    expect(corpo(container.querySelector('.ui-modal') as HTMLElement)).toMatchSnapshot()
  })

  it('confirmar grava só as linhas marcadas (update pelo id do bem, insert dos novos) e resume o resultado', async () => {
    const user = novoUsuario()
    const { container } = await abrirPagina()
    await abrirImportacao(user, container)
    await user.click(botao('Confirmar 2 selecionado(s)'))
    await settle()
    const w = semAudit()
    expect(w).toHaveLength(2)
    expect(w[0]).toMatchObject({ tabela: 'patrimonio', op: 'update', filtros: ['eq:id:b1', 'select:id'].filter(f => f !== 'select:id') })
    expect(w[0].dados).toEqual({
      church_id: 'church-1', external_id: 'PL-1', name: 'Mesa de som', quantity: 1, description: 'Modelo A', serial_number: null, barcode: null,
      acquisition_date: '2024-12-28', acquisition_value: 1200, useful_life_years: 10, depreciation_rate: 10, nfe_key: null, supplier: 'Loja Exemplo', ministry_id: 'min-1',
    })
    expect(w[1]).toMatchObject({ tabela: 'patrimonio', op: 'insert' })
    expect(w[1].dados).toMatchObject({ external_id: 'PL-10', name: 'Microfone sem fio', quantity: 2, acquisition_value: 300, ministry_id: 'min-1' })
    expect(screen.getByText(/Importação: 1 criado\(s\), 1 atualizado\(s\)/)).toBeTruthy()
    expect(screen.queryByText('Prévia da importação')).toBeNull()
  })

  it('marcar a possível duplicata a inclui na gravação', async () => {
    const user = novoUsuario()
    const { container } = await abrirPagina()
    await abrirImportacao(user, container)
    const marcas = within(container.querySelector('.ui-modal') as HTMLElement).getAllByRole('checkbox')
    await user.click(marcas[1])
    await user.click(botao('Confirmar 3 selecionado(s)'))
    await settle()
    expect(semAudit().map(e => `${e.op}:${(e.dados as { external_id: string }).external_id}`)).toEqual(['update:PL-1', 'insert:PL-9', 'insert:PL-10'])
  })

  it('linha que o banco não confirma é listada como falha, sem esconder as que deram certo', async () => {
    h.falhar = (c, op) => (c.table === 'patrimonio' && op === 'insert' ? 'vazio' : null)
    const user = novoUsuario()
    const { container } = await abrirPagina()
    await abrirImportacao(user, container)
    await user.click(botao('Confirmar 2 selecionado(s)'))
    await settle()
    expect(screen.getByText(/Importação: 0 criado\(s\), 1 atualizado\(s\)/)).toBeTruthy()
    expect(screen.getByText(/1 linha\(s\) não foram gravadas: Microfone sem fio \(o banco não confirmou a gravação\)/)).toBeTruthy()
  })

  it('cancelar a prévia não grava nada', async () => {
    const user = novoUsuario()
    const { container } = await abrirPagina()
    await abrirImportacao(user, container)
    await user.click(within(container.querySelector('.ui-modal') as HTMLElement).getByRole('button', { name: 'Cancelar' }))
    expect(screen.queryByText('Prévia da importação')).toBeNull()
    expect(escritas()).toEqual([])
  })
})

// ─────────────────────────────────────────────────────────────────────────────
describe('Patrimônio — mudanças pendentes da planilha', () => {
  async function abrirPendencias(user: ReturnType<typeof userEvent.setup>) {
    await user.click(botao(/Mudanças pendentes/))
    await screen.findByText(/Mudanças pendentes da planilha/)
  }
  const statusGravado = () => semAudit().filter(e => e.tabela === 'patrimonio_pending_changes')

  it('lista as propostas por tipo, com o antes → depois de cada campo', async () => {
    const user = novoUsuario()
    const { container } = await abrirPagina()
    await abrirPendencias(user)
    expect(corpo(container.querySelector('.ui-overlay') as HTMLElement)).toMatchSnapshot()
  })

  it('verificar planilha chama a rota, mostra o resumo, recarrega e abre as pendências', async () => {
    const fetchFalso = vi.fn(async () => ({ json: async () => ({ ok: true, novas: 1, atualizadas: 2, total_pendentes: 3 }) }))
    vi.stubGlobal('fetch', fetchFalso)
    const user = novoUsuario()
    await abrirPagina()
    await user.click(botao('Verificar planilha agora'))
    await settle()
    expect(fetchFalso).toHaveBeenCalledWith('/api/patrimonio/sync-planilha', { method: 'POST' })
    expect(screen.getByText('1 nova(s), 2 atualizada(s) · 3 pendente(s)')).toBeTruthy()
    expect(screen.getByText(/Mudanças pendentes da planilha/)).toBeTruthy()
  })

  it('verificar planilha: erro da rota e falha de rede aparecem como "Erro: ..."', async () => {
    const user = novoUsuario()
    vi.stubGlobal('fetch', vi.fn(async () => ({ json: async () => ({ ok: false, error: 'planilha indisponível' }) })))
    await abrirPagina()
    await user.click(botao('Verificar planilha agora'))
    await settle()
    expect(screen.getByText('Erro: planilha indisponível')).toBeTruthy()
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('sem rede') }))
    await user.click(botao('Verificar planilha agora'))
    await settle()
    expect(screen.getByText('Erro: sem rede')).toBeTruthy()
  })

  it('aprovar "novo item": procura o external_id (não duplica), insere e só então tira da fila', async () => {
    const user = novoUsuario()
    await abrirPagina()
    await abrirPendencias(user)
    await user.click(screen.getAllByRole('button', { name: 'Aprovar' })[0])
    await settle()
    const busca = calls.find(c => c.table === 'patrimonio' && c.select === 'id' && c.ops.some(o => o[0] === 'maybeSingle'))!
    expect(opArgs(busca, 'eq')).toEqual([['church_id', 'church-1'], ['external_id', 'X-10'], ['is_active', true]])
    const w = semAudit()
    expect(w.map(e => `${e.tabela}:${e.op}`)).toEqual(['patrimonio:insert', 'patrimonio_pending_changes:update'])
    expect(w[0].dados).toEqual({
      church_id: 'church-1', external_id: 'X-10', name: 'Amplificador', quantity: 2, description: 'Modelo teste', serial_number: null, barcode: null,
      acquisition_date: null, acquisition_value: 800, useful_life_years: 5, depreciation_rate: 20, nfe_key: null, supplier: null, ministry_id: 'min-1',
    })
    expect(w[1].dados).toEqual({ status: 'aprovado', resolved_at: '2026-12-28T15:00:00.000Z', resolved_by: 'user-1' })
    expect(w[1].filtros).toEqual(['in:id:pc1'])
  })

  it('aprovar "novo item" que já existe atualiza o bem em vez de duplicar', async () => {
    h.existente = { id: 'b1' }
    const user = novoUsuario()
    await abrirPagina()
    await abrirPendencias(user)
    await user.click(screen.getAllByRole('button', { name: 'Aprovar' })[0])
    await settle()
    expect(semAudit()[0]).toMatchObject({ tabela: 'patrimonio', op: 'update', filtros: ['eq:id:b1'] })
  })

  it('aprovar "atualização" grava só os campos alterados no bem vinculado', async () => {
    const user = novoUsuario()
    await abrirPagina()
    await abrirPendencias(user)
    await user.click(screen.getAllByRole('button', { name: 'Aprovar' })[1])
    await settle()
    expect(semAudit()[0]).toMatchObject({ tabela: 'patrimonio', op: 'update', dados: { name: 'Mesa de som digital', acquisition_value: 1200 }, filtros: ['eq:id:b1'] })
    expect(Object.keys(semAudit()[0].dados as object)).toEqual(['name', 'acquisition_value'])
    expect(statusGravado()[0].dados).toMatchObject({ status: 'aprovado' })
  })

  it('aprovar "sumiu da planilha" não mexe no bem: só resolve a proposta', async () => {
    const user = novoUsuario()
    await abrirPagina()
    await abrirPendencias(user)
    await user.click(screen.getAllByRole('button', { name: 'Aprovar' })[2])
    await settle()
    expect(semAudit().map(e => `${e.tabela}:${e.op}`)).toEqual(['patrimonio_pending_changes:update'])
  })

  it('aprovar com falha no banco: explica, mantém na fila e não marca como aprovada', async () => {
    h.falhar = (c, op) => (c.table === 'patrimonio' && op === 'insert' ? 'sem permissão' : null)
    const user = novoUsuario()
    await abrirPagina()
    await abrirPendencias(user)
    await user.click(screen.getAllByRole('button', { name: 'Aprovar' })[0])
    await settle()
    expect(screen.getAllByText('Não foi possível aprovar "Amplificador": sem permissão. A mudança continua na fila.').length).toBeGreaterThan(0)
    expect(statusGravado()).toEqual([])
  })

  it('rejeitar marca como rejeitada, sem mexer em patrimonio', async () => {
    const user = novoUsuario()
    await abrirPagina()
    await abrirPendencias(user)
    await user.click(screen.getAllByRole('button', { name: 'Rejeitar' })[0])
    await settle()
    expect(semAudit()).toEqual([{ tabela: 'patrimonio_pending_changes', op: 'update', dados: { status: 'rejeitado', resolved_at: '2026-12-28T15:00:00.000Z', resolved_by: 'user-1' }, filtros: ['in:id:pc1'] }])
  })

  it('em lote: seleciona, pede confirmação, aplica cada uma e resolve todas de uma vez', async () => {
    const user = novoUsuario()
    await abrirPagina()
    await abrirPendencias(user)
    const marcas = screen.getAllByRole('checkbox')
    await user.click(marcas[1]) // pc1
    await user.click(marcas[2]) // pc2
    expect(screen.getByText('2 selecionada(s)')).toBeTruthy()
    await user.click(botao('Aprovar selecionadas'))
    expect(within(await screen.findByRole('alertdialog')).getByText('Aprovar as 2 propostas selecionadas?')).toBeTruthy()
    await confirmar(user, 'Aprovar')
    const w = semAudit()
    expect(w.map(e => `${e.tabela}:${e.op}`)).toEqual(['patrimonio:insert', 'patrimonio:update', 'patrimonio_pending_changes:update'])
    expect(w[2].filtros).toEqual(['in:id:pc1,pc2'])
  })

  it('em lote: cancelar a confirmação não grava nada', async () => {
    const user = novoUsuario()
    await abrirPagina()
    await abrirPendencias(user)
    await user.click(botao('Aprovar todas'))
    await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Cancelar' }))
    await settle()
    expect(escritas()).toEqual([])
  })

  it('rejeitar todas: um único update com todos os ids', async () => {
    const user = novoUsuario()
    await abrirPagina()
    await abrirPendencias(user)
    await user.click(botao('Rejeitar todas'))
    await confirmar(user, 'Rejeitar')
    expect(semAudit()).toEqual([{ tabela: 'patrimonio_pending_changes', op: 'update', dados: { status: 'rejeitado', resolved_at: '2026-12-28T15:00:00.000Z', resolved_by: 'user-1' }, filtros: ['in:id:pc1,pc2,pc3'] }])
  })

  it('quem não é admin vê as propostas, mas sem seleção, aprovar ou rejeitar', async () => {
    h.admin = false
    const user = novoUsuario()
    await abrirPagina()
    await abrirPendencias(user)
    expect(screen.queryByRole('checkbox')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Aprovar' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Rejeitar todas' })).toBeNull()
  })
})

// ─────────────────────────────────────────────────────────────────────────────
describe('Patrimônio — ficha do bem', () => {
  it('mostra valores, informações de aquisição e os dois históricos; lê só o que é do bem', async () => {
    const user = novoUsuario()
    const { container } = await abrirPagina()
    await abrirFicha(user, 'Mesa de som')
    expect(corpo(container)).toMatchSnapshot()
    const doBem = calls.filter(c => ['patrimonio_manutencoes', 'patrimonio_movimentacoes'].includes(c.table) && opArgs(c, 'eq').some(a => a[0] === 'patrimonio_id'))
    expect(doBem.map(c => `${c.table}|${c.select}|${JSON.stringify(opArgs(c, 'eq'))}`).sort()).toMatchSnapshot()
  })

  it('"Ver arquivo da nota" abre o anexo por URL assinada', async () => {
    const aba = { opener: {}, location: { href: '' }, close: vi.fn() }
    vi.stubGlobal('open', vi.fn(() => aba))
    const user = novoUsuario()
    await abrirPagina()
    await abrirFicha(user, 'Mesa de som')
    await user.click(screen.getByText('Ver arquivo da nota'))
    await settle()
    expect(aba.location.href).toBe('https://exemplo.invalid/arquivo')
  })

  it('voltar recarrega a lista', async () => {
    const user = novoUsuario()
    await abrirPagina()
    await abrirFicha(user, 'Mesa de som')
    const antes = calls.filter(c => c.table === 'locations').length
    await user.click(botao('Voltar'))
    await settle()
    expect(calls.filter(c => c.table === 'locations').length).toBe(antes + 1)
    expect(screen.getByRole('table')).toBeTruthy()
  })

  it('excluir = inativar (nunca apagar) + audit_log, depois volta à lista; recusar a confirmação não grava', async () => {
    const user = novoUsuario()
    await abrirPagina()
    await abrirFicha(user, 'Mesa de som')
    await user.click(botao('Excluir'))
    await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Cancelar' }))
    await settle()
    expect(escritas()).toEqual([])
    await user.click(botao('Excluir'))
    expect(within(await screen.findByRole('alertdialog')).getByText('Excluir "Mesa de som" do patrimônio?')).toBeTruthy()
    await confirmar(user, 'Excluir')
    expect(semAudit()).toEqual([{ tabela: 'patrimonio', op: 'update', dados: { is_active: false }, filtros: ['eq:id:b1'] }])
    expect(audits()).toEqual([{ church_id: 'church-1', user_id: 'user-1', action: 'deactivate_patrimonio', entity: 'patrimonio', description: 'Inativou Mesa de som do patrimônio' }])
    expect(await screen.findByRole('table')).toBeTruthy()
  })

  it('excluir com falha: mostra o erro, continua na ficha e não grava audit_log', async () => {
    h.falhar = (c, op) => (c.table === 'patrimonio' && op === 'update' ? 'vazio' : null)
    const user = novoUsuario()
    await abrirPagina()
    await abrirFicha(user, 'Mesa de som')
    await user.click(botao('Excluir'))
    await confirmar(user, 'Excluir')
    expect(screen.getByText('Não foi possível excluir: o banco não confirmou a gravação.')).toBeTruthy()
    expect(audits()).toEqual([])
  })

  it('manutenção: exige data e descrição; grava, passa o bem para "em manutenção" e registra no audit_log', async () => {
    const user = novoUsuario()
    await abrirPagina()
    await abrirFicha(user, 'Mesa de som')
    await user.click(botao('Manutenção'))
    await user.click(botao('Salvar'))
    expect(escritas()).toEqual([])
    preencher('Data *', '2026-12-28')
    preencher('Descrição *', 'Troca de cabos')
    preencher('Custo (R$)', '45.9')
    preencher('Realizada por', 'Técnico Exemplo')
    preencher('Próxima manutenção', '2027-06-28')
    await user.click(botao('Salvar'))
    await settle()
    expect(semAudit()).toEqual([
      { tabela: 'patrimonio_manutencoes', op: 'insert', filtros: [], dados: { patrimonio_id: 'b1', church_id: 'church-1', date: '2026-12-28', description: 'Troca de cabos', cost: 45.9, performed_by: 'Técnico Exemplo', next_maintenance_date: '2027-06-28', created_by: 'user-1' } },
      { tabela: 'patrimonio', op: 'update', dados: { status: 'em_manutencao' }, filtros: ['eq:id:b1'] },
    ])
    expect(audits()).toEqual([{ church_id: 'church-1', user_id: 'user-1', action: 'manutencao_patrimonio', entity: 'patrimonio', description: 'Registrou manutenção em Mesa de som' }])
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.getByRole('button', { name: 'Concluir manutenção' })).toBeTruthy()
  })

  it.each(['Cadeiras', 'Projetor'])('manutenção em bem que não está ativo (%s) não muda o status', async (nome) => {
    const user = novoUsuario()
    await abrirPagina()
    await abrirFicha(user, nome)
    await user.click(botao('Manutenção'))
    preencher('Data *', '2026-12-28')
    preencher('Descrição *', 'Reparo')
    await user.click(botao('Salvar'))
    await settle()
    expect(semAudit().map(e => `${e.tabela}:${e.op}`)).toEqual(['patrimonio_manutencoes:insert'])
  })

  it('manutenção: modal com texto digitado pergunta antes de fechar', async () => {
    const user = novoUsuario()
    await abrirPagina()
    await abrirFicha(user, 'Mesa de som')
    await user.click(botao('Manutenção'))
    preencher('Descrição *', 'Rascunho')
    await user.click(botao('Cancelar'))
    await confirmar(user, 'Descartar')
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(escritas()).toEqual([])
  })

  it('empréstimo: exige o responsável; grava a movimentação, muda o status para "emprestado" e registra no audit_log', async () => {
    const user = novoUsuario()
    await abrirPagina()
    await abrirFicha(user, 'Mesa de som')
    await user.click(botao('Emprestar'))
    await user.click(botao('Registrar'))
    expect(escritas()).toEqual([])
    preencher('Responsável *', 'Pessoa Teste')
    preencher('Devolução prevista', '2027-01-10')
    preencher('Observação', 'Para o retiro')
    await user.click(botao('Registrar'))
    await settle()
    expect(semAudit()).toEqual([
      { tabela: 'patrimonio_movimentacoes', op: 'insert', filtros: [], dados: { patrimonio_id: 'b1', church_id: 'church-1', created_by: 'user-1', type: 'emprestimo', responsible_person: 'Pessoa Teste', expected_return_date: '2027-01-10', notes: 'Para o retiro' } },
      { tabela: 'patrimonio', op: 'update', dados: { status: 'emprestado' }, filtros: ['eq:id:b1'] },
    ])
    expect(audits()).toEqual([{ church_id: 'church-1', user_id: 'user-1', action: 'emprestimo_patrimonio', entity: 'patrimonio', description: 'Emprestou Mesa de som para Pessoa Teste' }])
    expect(screen.getByRole('button', { name: 'Registrar devolução' })).toBeTruthy()
  })

  it('empréstimo: se o status não muda, a movimentação é desfeita (delete) e o erro é mostrado', async () => {
    h.falhar = (c, op) => (c.table === 'patrimonio' && op === 'update' ? 'sem permissão' : null)
    const user = novoUsuario()
    await abrirPagina()
    await abrirFicha(user, 'Mesa de som')
    await user.click(botao('Emprestar'))
    preencher('Responsável *', 'Pessoa Teste')
    await user.click(botao('Registrar'))
    await settle()
    expect(semAudit().map(e => `${e.tabela}:${e.op}`)).toEqual(['patrimonio_movimentacoes:insert', 'patrimonio:update', 'patrimonio_movimentacoes:delete'])
    expect(semAudit()[2].filtros).toEqual(['eq:id:linha-gravada'])
    expect(screen.getByText('Não foi possível registrar o empréstimo: sem permissão.')).toBeTruthy()
    expect(audits()).toEqual([])
  })

  it('devolução: grava a movimentação com a data de hoje, volta o status para "ativo" e registra no audit_log', async () => {
    const user = novoUsuario()
    await abrirPagina()
    await abrirFicha(user, 'Cadeiras')
    await user.click(botao('Registrar devolução'))
    await settle()
    expect(semAudit()).toEqual([
      { tabela: 'patrimonio_movimentacoes', op: 'insert', filtros: [], dados: { patrimonio_id: 'b3', church_id: 'church-1', created_by: 'user-1', type: 'devolucao', actual_return_date: '2026-12-28' } },
      { tabela: 'patrimonio', op: 'update', dados: { status: 'ativo' }, filtros: ['eq:id:b3'] },
    ])
    expect(audits()).toEqual([{ church_id: 'church-1', user_id: 'user-1', action: 'devolucao_patrimonio', entity: 'patrimonio', description: 'Registrou devolução de Cadeiras' }])
  })

  it('concluir manutenção: status volta para "ativo" + audit_log', async () => {
    const user = novoUsuario()
    await abrirPagina()
    await abrirFicha(user, 'Projetor')
    await user.click(botao('Concluir manutenção'))
    await settle()
    expect(semAudit()).toEqual([{ tabela: 'patrimonio', op: 'update', dados: { status: 'ativo' }, filtros: ['eq:id:b2'] }])
    expect(audits()).toEqual([{ church_id: 'church-1', user_id: 'user-1', action: 'conclusao_manutencao_patrimonio', entity: 'patrimonio', description: 'Concluiu manutenção de Projetor' }])
  })

  it('termo de responsabilidade (PDF): dados do bem e do empréstimo em aberto', async () => {
    const user = novoUsuario()
    await abrirPagina()
    await abrirFicha(user, 'Cadeiras')
    await user.click(botao('Termo'))
    await settle()
    expect(h.files).toMatchSnapshot()
  })

  it('"Editar" na ficha leva ao formulário e, ao cancelar, volta para a ficha', async () => {
    const user = novoUsuario()
    await abrirPagina()
    await abrirFicha(user, 'Mesa de som')
    await user.click(botao('Editar'))
    expect(screen.getByText('Editar bem')).toBeTruthy()
    await user.click(botao('Cancelar'))
    await settle()
    expect(screen.getByRole('button', { name: 'Voltar' })).toBeTruthy()
    expect(screen.queryByText('Editar bem')).toBeNull()
  })

  it('quem não é admin não vê Editar nem Excluir', async () => {
    h.admin = false
    const user = novoUsuario()
    await abrirPagina()
    await abrirFicha(user, 'Mesa de som')
    expect(screen.queryByRole('button', { name: 'Editar' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Excluir' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Manutenção' })).toBeTruthy()
  })
})

// ─────────────────────────────────────────────────────────────────────────────
describe('Patrimônio — relatório de depreciação', () => {
  it('Excel', async () => {
    const user = novoUsuario()
    await abrirPagina()
    await user.click(screen.getByRole('button', { name: 'Excel' }))
    await settle()
    expect(h.files).toMatchSnapshot()
  })

  it('PDF', async () => {
    const user = novoUsuario()
    await abrirPagina()
    await user.click(screen.getByRole('button', { name: 'PDF' }))
    await settle()
    expect(h.files).toMatchSnapshot()
  })
})
