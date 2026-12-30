import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

type Chamada = { fn: string; args: Record<string, unknown> }
const estado = vi.hoisted(() => ({
  chamadas: [] as { fn: string; args: Record<string, unknown> }[],
  resolver: { data: [] as { o_link_id: string; o_church_id: string }[] | null, error: null as { code: string } | null },
  relatorio: { data: { ok: 1 } as unknown, error: null as { code: string } | null },
  link: { nome: 'Painel', escopo: ['estoque_saldo'], expires_at: '2027-01-30T00:00:00Z' } as Record<string, unknown> | null,
  igreja: { name: 'Igreja Teste' } as Record<string, unknown> | null,
}))

vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({
    rpc: async (fn: string, args: Record<string, unknown>) => {
      estado.chamadas.push({ fn, args })
      return fn === 'relatorio_link_resolver' ? estado.resolver : estado.relatorio
    },
    from: (tabela: string) => ({
      select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: tabela === 'churches' ? estado.igreja : estado.link }) }) }),
    }),
  }),
}))

import { POST } from '@/app/api/p/dados/route'

const TOKEN = 'Zx9_-Kq3LmN7pRsT1uVwXyZaBcDeFgHiJkLmNoPqRsT'.slice(0, 43)
const pedir = (corpo: unknown, cab: Record<string, string> = {}) =>
  POST(new Request('http://localhost/api/p/dados', { method: 'POST', headers: cab, body: typeof corpo === 'string' ? corpo : JSON.stringify(corpo) }))
const chamou = (fn: string): Chamada | undefined => estado.chamadas.find(c => c.fn === fn)

beforeEach(() => {
  estado.chamadas.length = 0
  estado.resolver = { data: [{ o_link_id: 'link-1', o_church_id: 'igreja-do-link' }], error: null }
  estado.relatorio = { data: { ok: 1 }, error: null }
  estado.link = { nome: 'Painel', escopo: ['estoque_saldo'], expires_at: '2027-01-30T00:00:00Z' }
  estado.igreja = { name: 'Igreja Teste' }
  process.env.NEXT_PUBLIC_SUPABASE_URL = 'http://supabase.test'
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'chave-de-servico-de-teste'
})
afterEach(() => { vi.restoreAllMocks() })

function cabecalhosOk(r: Response) {
  expect(r.headers.get('Cache-Control')).toContain('no-store')
  expect(r.headers.get('X-Robots-Tag')).toContain('noindex')
  expect(r.headers.get('Referrer-Policy')).toBe('no-referrer')
}

describe('POST /api/p/dados', () => {
  it('link valido: devolve meta e dados, com cabecalhos privados', async () => {
    const r = await pedir({ token: TOKEN, relatorio: 'estoque_saldo' })
    expect(r.status).toBe(200)
    cabecalhosOk(r)
    expect(await r.json()).toEqual({ ok: true, meta: { igreja: 'Igreja Teste', nome: 'Painel', escopo: ['estoque_saldo'], expira_em: '2027-01-30T00:00:00Z' }, relatorio: 'estoque_saldo', dados: { ok: 1 } })
  })
  it('so o hash vai ao banco: o token nunca aparece nas chamadas nem na resposta', async () => {
    const r = await pedir({ token: TOKEN, relatorio: 'estoque_saldo' })
    expect(JSON.stringify(estado.chamadas)).not.toContain(TOKEN)
    expect(await r.text()).not.toContain(TOKEN)
    expect(chamou('relatorio_link_resolver')?.args.p_hash).toMatch(/^\\x[0-9a-f]{64}$/)
  })
  it('a igreja vem do link, nunca do pedido', async () => {
    await pedir({ token: TOKEN, relatorio: 'estoque_saldo', church_id: 'igreja-do-atacante', churchId: 'outra', p_church: 'outra' })
    expect(chamou('relatorio_estoque_saldo')?.args).toEqual({ p_church: 'igreja-do-link' })
    expect(JSON.stringify(estado.chamadas)).not.toContain('atacante')
  })
  it('o resolver recebe o relatorio pedido (a checagem de escopo e do banco)', async () => {
    await pedir({ token: TOKEN, relatorio: 'patrimonio_resumo' })
    expect(chamou('relatorio_link_resolver')?.args.p_relatorio).toBe('patrimonio_resumo')
    expect(chamou('relatorio_patrimonio_resumo')?.args).toEqual({ p_church: 'igreja-do-link' })
  })
  it('indice: valida o link e devolve so a meta, sem chamar relatorio algum', async () => {
    const r = await pedir({ token: TOKEN, relatorio: 'indice' })
    const j = await r.json()
    expect(j.ok).toBe(true); expect(j.meta.escopo).toEqual(['estoque_saldo']); expect(j.dados).toBeUndefined()
    expect(estado.chamadas.map(c => c.fn)).toEqual(['relatorio_link_resolver'])
  })
  it('Igreja: cada relatorio chama a sua funcao so com a igreja do link; so eventos recebe periodo', async () => {
    estado.link = { nome: 'Painel', escopo: ['igreja_membros', 'igreja_ministerios', 'igreja_grupos', 'igreja_eventos'], expires_at: '2027-01-30T00:00:00Z' }
    for (const [rel, fn] of [['igreja_membros', 'relatorio_igreja_membros'], ['igreja_ministerios', 'relatorio_igreja_ministerios'], ['igreja_grupos', 'relatorio_igreja_grupos']] as const) {
      estado.chamadas.length = 0
      const r = await pedir({ token: TOKEN, relatorio: rel, inicio: '2026-12-01', fim: '2026-12-30', church_id: 'outra' })
      expect(r.status).toBe(200)
      expect(chamou(fn)?.args).toEqual({ p_church: 'igreja-do-link' })
    }
    estado.chamadas.length = 0
    await pedir({ token: TOKEN, relatorio: 'igreja_eventos', inicio: '2026-12-01', fim: '2026-12-30' })
    expect(chamou('relatorio_igreja_eventos')?.args).toEqual({ p_church: 'igreja-do-link', p_inicio: '2026-12-01', p_fim: '2026-12-30' })
  })
  it('periodo vai so para os relatorios com periodo', async () => {
    await pedir({ token: TOKEN, relatorio: 'presenca_cultos', inicio: '2026-10-01', fim: '2026-12-01' })
    expect(chamou('relatorio_presenca_cultos')?.args).toEqual({ p_church: 'igreja-do-link', p_inicio: '2026-10-01', p_fim: '2026-12-01' })
    estado.chamadas.length = 0
    await pedir({ token: TOKEN, relatorio: 'estoque_saldo', inicio: '2026-10-01', fim: '2026-12-01' })
    expect(chamou('relatorio_estoque_saldo')?.args).toEqual({ p_church: 'igreja-do-link' })
  })
  it('invalido, expirado, revogado, fora do escopo, limite e token mal formado: mesma resposta 404', async () => {
    estado.resolver = { data: [], error: null } // o banco responde zero linhas em todos esses casos
    const respostas = await Promise.all([
      pedir({ token: TOKEN, relatorio: 'estoque_saldo' }),
      pedir({ token: 'curto', relatorio: 'estoque_saldo' }),
      pedir({ token: 'A'.repeat(43), relatorio: 'presenca_cultos' }),
      pedir({ token: 'ç'.repeat(43), relatorio: 'indice' }),
    ])
    const corpos = await Promise.all(respostas.map(async r => { cabecalhosOk(r); return [r.status, await r.text()] }))
    for (const c of corpos) expect(c).toEqual([404, JSON.stringify({ ok: false, error: 'indisponivel' })])
    expect(estado.chamadas.every(c => c.fn === 'relatorio_link_resolver')).toBe(true)
  })
  it('token mal formado tambem passa pelo banco (conta como falha no limite)', async () => {
    estado.resolver = { data: [], error: null }
    await pedir({ token: 'curto', relatorio: 'estoque_saldo' })
    expect(chamou('relatorio_link_resolver')?.args.p_hash).toMatch(/^\\x[0-9a-f]{64}$/)
  })
  it('pedido fora da lista: 400 sem tocar no banco', async () => {
    for (const c of ['nao-e-json', '{"token":', JSON.stringify({ token: TOKEN, relatorio: 'membros' }), JSON.stringify({ relatorio: 'indice' }),
      JSON.stringify({ token: TOKEN, relatorio: 'presenca_cultos', inicio: '2020-01-01', fim: '2026-01-01' }), JSON.stringify({ token: 'x'.repeat(5000), relatorio: 'indice' })]) {
      const r = await pedir(c); cabecalhosOk(r)
      expect(r.status).toBe(400)
    }
    expect(estado.chamadas).toEqual([])
  })
  it('erro do banco: 503 generico, sem detalhe e sem o token nos logs', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    estado.resolver = { data: null, error: { code: 'XX000' } }
    const r = await pedir({ token: TOKEN, relatorio: 'estoque_saldo' })
    expect(r.status).toBe(503); cabecalhosOk(r)
    expect(await r.json()).toEqual({ ok: false, error: 'erro_temporario' })
    estado.resolver = { data: [{ o_link_id: 'l', o_church_id: 'c' }], error: null }
    estado.relatorio = { data: null, error: { code: '22023' } }
    expect((await pedir({ token: TOKEN, relatorio: 'estoque_saldo' })).status).toBe(503)
    expect(JSON.stringify(log.mock.calls)).not.toContain(TOKEN)
  })
  it('o IP nunca vai inteiro ao banco: so o HMAC do prefixo', async () => {
    await pedir({ token: TOKEN, relatorio: 'indice' }, { 'x-forwarded-for': '203.0.113.50' })
    const a = chamou('relatorio_link_resolver')?.args.p_ip_hash as string
    expect(a).toMatch(/^[0-9a-f]{64}$/)
    estado.chamadas.length = 0
    await pedir({ token: TOKEN, relatorio: 'indice' }, { 'x-forwarded-for': '203.0.113.200' })
    expect(chamou('relatorio_link_resolver')?.args.p_ip_hash).toBe(a)
    expect(JSON.stringify(estado.chamadas)).not.toContain('203.0.113')
  })
  it('sem IP: balde unico sem-ip', async () => {
    await pedir({ token: TOKEN, relatorio: 'indice' })
    expect(chamou('relatorio_link_resolver')?.args.p_ip_hash).toBe('sem-ip')
  })
  it('sem a chave de servico: 500 sem chamar o banco', async () => {
    delete process.env.SUPABASE_SERVICE_ROLE_KEY
    const r = await pedir({ token: TOKEN, relatorio: 'indice' })
    expect(r.status).toBe(500); cabecalhosOk(r)
    expect(estado.chamadas).toEqual([])
  })
})
