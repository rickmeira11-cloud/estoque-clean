import { describe, it, expect } from 'vitest'
import { RELATORIOS } from '@/lib/relatorio-publico/filtros'
import { ESCOPO_INICIAL, GRUPOS_RELATORIO, ROTULOS_RELATORIO, lerCriacao, lerAcao, statusDoLink, urlDoLink, erroDoBanco, mesmaOrigem, idValido } from '@/lib/relatorio-publico/admin'

const IGREJA = '8db14705-9da8-4844-8b01-a73845297831'
const ok = { church_id: IGREJA, nome: '  Painel  ', escopo: ['estoque_saldo', 'presenca_cultos'], dias: 30 }

describe('lerCriacao', () => {
  it('aceita um pedido valido, limpando nome e repetidos', () => {
    expect(lerCriacao({ ...ok, escopo: ['estoque_saldo', 'estoque_saldo'] })).toEqual({ ok: true, valor: { church_id: IGREJA, nome: 'Painel', escopo: ['estoque_saldo'], dias: 30 } })
  })
  it('recusa o que foge da lista', () => {
    const ruins: unknown[] = [null, 'x', [], {}, { ...ok, church_id: 'nao-uuid' }, { ...ok, church_id: undefined }, { ...ok, nome: '   ' }, { ...ok, nome: 'x'.repeat(81) },
      { ...ok, nome: 5 }, { ...ok, escopo: [] }, { ...ok, escopo: 'estoque_saldo' }, { ...ok, escopo: ['membros'] }, { ...ok, escopo: ['estoque_saldo', 'indice'] },
      { ...ok, dias: 0 }, { ...ok, dias: 91 }, { ...ok, dias: 1.5 }, { ...ok, dias: '30' }, { ...ok, dias: null }]
    for (const r of ruins) expect(lerCriacao(r).ok).toBe(false)
  })
  it('aceita os relatorios da Igreja, que nao vem marcados de inicio', () => {
    const r = lerCriacao({ ...ok, escopo: ['igreja_membros', 'igreja_eventos'] })
    expect(r.ok && r.valor.escopo).toEqual(['igreja_membros', 'igreja_eventos'])
    expect(ESCOPO_INICIAL.some(e => e.startsWith('igreja_'))).toBe(false)
    expect(ESCOPO_INICIAL.length).toBe(4)
    expect(lerCriacao({ ...ok, escopo: ['igreja_membros', 'membros'] }).ok).toBe(false)
  })
  it('todo relatorio tem rotulo e pertence a exatamente um grupo do modal', () => {
    const todos = GRUPOS_RELATORIO.flatMap(g => [...g.itens])
    expect([...todos].sort()).toEqual([...RELATORIOS].sort())
    for (const r of RELATORIOS) expect(ROTULOS_RELATORIO[r]).toBeTruthy()
  })
  it('limites de validade: 1 e 90 passam', () => {
    expect(lerCriacao({ ...ok, dias: 1 }).ok).toBe(true)
    expect(lerCriacao({ ...ok, dias: 90 }).ok).toBe(true)
  })
  it('ignora campos extras (created_by, token_hash, expires_at nao entram)', () => {
    const r = lerCriacao({ ...ok, created_by: 'x', token_hash: 'y', expires_at: '2099-01-01', revoked_at: null })
    expect(r.ok && Object.keys(r.valor).sort()).toEqual(['church_id', 'dias', 'escopo', 'nome'])
  })
})

describe('lerAcao', () => {
  it('revogar e renovar', () => {
    expect(lerAcao({ acao: 'revogar' })).toEqual({ ok: true, valor: { acao: 'revogar' } })
    expect(lerAcao({ acao: 'renovar', dias: 60 })).toEqual({ ok: true, valor: { acao: 'renovar', dias: 60 } })
  })
  it('recusa acao desconhecida e validade fora de 1..90', () => {
    for (const r of [null, {}, { acao: 'apagar' }, { acao: 'renovar' }, { acao: 'renovar', dias: 91 }, { acao: 'renovar', dias: 0 }, { acao: 'renovar', dias: '5' }]) expect(lerAcao(r).ok).toBe(false)
  })
})

describe('status, url, erros e origem', () => {
  const agora = new Date('2026-12-30T12:00:00Z')
  it('status do link', () => {
    expect(statusDoLink({ revoked_at: null, expires_at: '2027-01-10T00:00:00Z' }, agora)).toBe('ativo')
    expect(statusDoLink({ revoked_at: null, expires_at: '2026-12-29T00:00:00Z' }, agora)).toBe('expirado')
    expect(statusDoLink({ revoked_at: '2026-12-01T00:00:00Z', expires_at: '2027-01-10T00:00:00Z' }, agora)).toBe('revogado')
  })
  it('o token fica no fragmento, nunca no caminho nem na query', () => {
    const u = urlDoLink('https://app.example.invalid/', 'TOKEN123')
    expect(u).toBe('https://app.example.invalid/p#TOKEN123')
    expect(new URL(u).pathname).toBe('/p'); expect(new URL(u).search).toBe('')
  })
  it('traduz erros do banco sem vazar detalhe', () => {
    expect(erroDoBanco('42501').status).toBe(403)
    expect(erroDoBanco('22023').status).toBe(400)
    expect(erroDoBanco('54000').status).toBe(409)
    expect(erroDoBanco('XX000').status).toBe(500)
    expect(erroDoBanco(undefined).status).toBe(500)
  })
  it('so aceita escrita do proprio site', () => {
    const r = (origin?: string) => new Request('https://app.example.invalid/api/x', { method: 'POST', headers: origin ? { origin } : {} })
    expect(mesmaOrigem(r())).toBe(true)
    expect(mesmaOrigem(r('https://app.example.invalid'))).toBe(true)
    expect(mesmaOrigem(r('https://outro.example.invalid'))).toBe(false)
    expect(mesmaOrigem(r('lixo'))).toBe(false)
  })
  it('valida o id', () => {
    expect(idValido(IGREJA)).toBe(true)
    for (const i of ['', 'abc', IGREJA + 'x', "1' or '1'='1"]) expect(idValido(i)).toBe(false)
  })
})
