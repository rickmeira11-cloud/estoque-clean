import { describe, it, expect, vi, beforeEach } from 'vitest'

const estado = vi.hoisted(() => ({
  auth: { userId: 'admin-1' as string | null, negar: null as null | 401 | 403, igrejaPedida: undefined as string | undefined },
  chamadas: [] as { fn: string; args: Record<string, unknown> }[],
  rpc: { data: 'novo-id' as unknown, error: null as { code: string } | null },
}))

vi.mock('@/lib/api-auth', () => ({
  requireAdmin: async (_req: Request, opts?: { churchId?: string }) => {
    estado.auth.igrejaPedida = opts?.churchId
    if (estado.auth.negar) return { error: Response.json({ ok: false, error: 'x' }, { status: estado.auth.negar }) }
    return { userId: estado.auth.userId }
  },
}))
vi.mock('@/lib/relatorio-publico/servico', () => ({
  clienteServico: () => ({ rpc: async (fn: string, args: Record<string, unknown>) => { estado.chamadas.push({ fn, args }); return estado.rpc } }),
}))

import { POST } from '@/app/api/relatorios-publicos/route'
import { PATCH } from '@/app/api/relatorios-publicos/[id]/route'

const IGREJA = '8db14705-9da8-4844-8b01-a73845297831'
const LINK = '11111111-2222-3333-4444-555555555555'
const criar = (corpo: unknown, origin?: string) => POST(new Request('https://app.example.invalid/api/relatorios-publicos', { method: 'POST', headers: origin ? { origin } : {}, body: JSON.stringify(corpo) }))
const agir = (corpo: unknown, id = LINK) => PATCH(new Request('https://app.example.invalid/api/relatorios-publicos/x', { method: 'PATCH', body: JSON.stringify(corpo) }), { params: Promise.resolve({ id }) })

beforeEach(() => {
  estado.auth = { userId: 'admin-1', negar: null, igrejaPedida: undefined }
  estado.chamadas.length = 0
  estado.rpc = { data: 'novo-id', error: null }
})

describe('POST /api/relatorios-publicos (criar)', () => {
  it('cria: devolve o token uma vez; ao banco vai so o hash; usuario vem da sessao', async () => {
    const r = await criar({ church_id: IGREJA, nome: 'Painel', escopo: ['estoque_saldo'], dias: 30, p_user: 'atacante' })
    const j = await r.json()
    expect(r.status).toBe(200)
    expect(j.ok).toBe(true); expect(j.id).toBe('novo-id'); expect(j.token).toMatch(/^[A-Za-z0-9_-]{43}$/)
    expect(r.headers.get('Cache-Control')).toContain('no-store')
    const c = estado.chamadas[0]
    expect(c.fn).toBe('relatorio_link_criar')
    expect(c.args).toMatchObject({ p_church: IGREJA, p_nome: 'Painel', p_escopo: ['estoque_saldo'], p_dias: 30, p_user: 'admin-1' })
    expect(c.args.p_hash).toMatch(/^\\x[0-9a-f]{64}$/)
    expect(JSON.stringify(estado.chamadas)).not.toContain(j.token)
    expect(JSON.stringify(estado.chamadas)).not.toContain('atacante')
    expect(estado.auth.igrejaPedida).toBe(IGREJA)
  })
  it('cada criacao gera um token diferente', async () => {
    const a = await (await criar({ church_id: IGREJA, nome: 'A', escopo: ['estoque_saldo'], dias: 30 })).json()
    const b = await (await criar({ church_id: IGREJA, nome: 'B', escopo: ['estoque_saldo'], dias: 30 })).json()
    expect(a.token).not.toBe(b.token)
  })
  it('sem sessao ou sem permissao: nao chega ao banco', async () => {
    for (const s of [401, 403] as const) {
      estado.auth.negar = s
      expect((await criar({ church_id: IGREJA, nome: 'A', escopo: ['estoque_saldo'], dias: 30 })).status).toBe(s)
    }
    expect(estado.chamadas).toEqual([])
  })
  it('pedido invalido: 400 sem checar sessao nem tocar no banco', async () => {
    expect((await criar({ church_id: IGREJA, nome: '', escopo: ['estoque_saldo'], dias: 30 })).status).toBe(400)
    expect((await criar({ church_id: IGREJA, nome: 'A', escopo: ['estoque_saldo'], dias: 400 })).status).toBe(400)
    expect(estado.chamadas).toEqual([])
  })
  it('origem de outro site: 403', async () => {
    expect((await criar({ church_id: IGREJA, nome: 'A', escopo: ['estoque_saldo'], dias: 30 }, 'https://outro.example.invalid')).status).toBe(403)
    expect(estado.chamadas).toEqual([])
  })
  it('erros do banco viram status e mensagem amigavel, sem token', async () => {
    for (const [code, status] of [['42501', 403], ['54000', 409], ['22023', 400], ['XX000', 500]] as const) {
      estado.rpc = { data: null, error: { code } }
      const r = await criar({ church_id: IGREJA, nome: 'A', escopo: ['estoque_saldo'], dias: 30 })
      const j = await r.json()
      expect(r.status).toBe(status); expect(j.token).toBeUndefined()
    }
  })
})

describe('PATCH /api/relatorios-publicos/[id]', () => {
  it('revoga com o usuario da sessao', async () => {
    estado.rpc = { data: true, error: null }
    const r = await agir({ acao: 'revogar' })
    expect(r.status).toBe(200)
    expect(estado.chamadas[0]).toEqual({ fn: 'relatorio_link_revogar', args: { p_id: LINK, p_user: 'admin-1' } })
  })
  it('renova e devolve a nova validade', async () => {
    estado.rpc = { data: '2027-01-29T00:00:00Z', error: null }
    const r = await agir({ acao: 'renovar', dias: 30 })
    expect(await r.json()).toEqual({ ok: true, expira_em: '2027-01-29T00:00:00Z' })
    expect(estado.chamadas[0]).toEqual({ fn: 'relatorio_link_renovar', args: { p_id: LINK, p_dias: 30, p_user: 'admin-1' } })
  })
  it('link inexistente, revogado ou de outra igreja: 404/403 sem detalhe', async () => {
    estado.rpc = { data: false, error: null }
    expect((await agir({ acao: 'revogar' })).status).toBe(404)
    estado.rpc = { data: null, error: null }
    expect((await agir({ acao: 'renovar', dias: 5 })).status).toBe(404)
    estado.rpc = { data: null, error: { code: '42501' } }
    expect((await agir({ acao: 'revogar' })).status).toBe(403)
  })
  it('id invalido, acao invalida e validade fora do limite: 400 sem banco', async () => {
    expect((await agir({ acao: 'revogar' }, "x'; drop table y; --")).status).toBe(400)
    expect((await agir({ acao: 'apagar' })).status).toBe(400)
    expect((await agir({ acao: 'renovar', dias: 91 })).status).toBe(400)
    expect(estado.chamadas).toEqual([])
  })
  it('sem sessao: 401 e nada no banco', async () => {
    estado.auth.negar = 401
    expect((await agir({ acao: 'revogar' })).status).toBe(401)
    expect(estado.chamadas).toEqual([])
  })
})
