import { describe, it, expect } from 'vitest'
import { gerarToken, hashDoToken, tokenComFormatoValido, TOKEN_BYTES } from '@/lib/relatorio-publico/token'
import { lerRequisicao } from '@/lib/relatorio-publico/filtros'
import { hashDoIp, ipDoPedido, prefixoDoIp } from '@/lib/relatorio-publico/ip'
import { CABECALHOS_PRIVADOS } from '@/lib/relatorio-publico/resposta'

const T = 'A'.repeat(43)

describe('token', () => {
  it('tem 32 bytes de entropia (43 caracteres base64url) e nunca se repete', () => {
    const vistos = new Set<string>()
    for (let i = 0; i < 200; i++) {
      const { token } = gerarToken()
      expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/)
      expect(Buffer.from(token, 'base64url').length).toBe(TOKEN_BYTES)
      vistos.add(token)
    }
    expect(vistos.size).toBe(200)
  })
  it('o hash e sha256 em formato bytea (\\x + 64 hex), deterministico, e nao contem o token', () => {
    const { token, hash } = gerarToken()
    expect(hash).toMatch(/^\\x[0-9a-f]{64}$/)
    expect(hashDoToken(token)).toBe(hash)
    expect(hash).not.toContain(token)
  })
  it('sha256 conhecido', () => {
    // sha256("abc")
    expect(hashDoToken('abc')).toBe('\\xba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad')
  })
  it('valida o formato e limita o texto hasheado', () => {
    expect(tokenComFormatoValido(T)).toBe(true)
    for (const ruim of ['', 'curto', 'A'.repeat(44), 'A'.repeat(42) + '=', 'A'.repeat(42) + '/', 42, null, undefined, {}]) expect(tokenComFormatoValido(ruim)).toBe(false)
    expect(hashDoToken('x'.repeat(500))).toBe(hashDoToken('x'.repeat(200)))
  })
})

describe('lerRequisicao (lista fechada)', () => {
  it('aceita os 8 relatorios e o indice', () => {
    for (const r of ['estoque_saldo', 'estoque_movimentacoes', 'patrimonio_resumo', 'presenca_cultos', 'igreja_membros', 'igreja_ministerios', 'igreja_grupos', 'igreja_eventos', 'indice']) {
      expect(lerRequisicao({ token: T, relatorio: r })).toEqual({ token: T, relatorio: r })
    }
  })
  it('periodo vale em igreja_eventos e e descartado nos demais relatorios da Igreja', () => {
    expect(lerRequisicao({ token: T, relatorio: 'igreja_eventos', inicio: '2026-12-01', fim: '2026-12-30' })).toEqual({ token: T, relatorio: 'igreja_eventos', inicio: '2026-12-01', fim: '2026-12-30' })
    expect(lerRequisicao({ token: T, relatorio: 'igreja_eventos', inicio: '2025-01-01', fim: '2026-12-30' })).toBeNull() // mais de 366 dias
    for (const r of ['igreja_membros', 'igreja_ministerios', 'igreja_grupos']) {
      expect(lerRequisicao({ token: T, relatorio: r, inicio: '2026-12-01', fim: '2026-12-30' })).toEqual({ token: T, relatorio: r })
    }
  })
  it('recusa corpo, token e relatorio fora da lista', () => {
    for (const c of [null, 'x', 1, [], {}, { token: T }, { relatorio: 'indice' }, { token: '', relatorio: 'indice' }, { token: 1, relatorio: 'indice' },
      { token: 'x'.repeat(201), relatorio: 'indice' }, { token: T, relatorio: 'membros' }, { token: T, relatorio: 'INDICE' }, { token: T, relatorio: ['indice'] },
      { token: T, relatorio: 'estoque_saldo; drop table x' }]) expect(lerRequisicao(c)).toBeNull()
  })
  it('ignora campos extras: igreja, ids, colunas e ordenacao nunca passam', () => {
    const r = lerRequisicao({ token: T, relatorio: 'estoque_saldo', church_id: 'x', churchId: 'x', id: 1, order: 'a', select: '*', filtro: 'x', inicio: '2026-01-01', fim: '2026-01-02' })
    expect(r).toEqual({ token: T, relatorio: 'estoque_saldo' })
  })
  it('periodo so vale onde existe e e validado', () => {
    expect(lerRequisicao({ token: T, relatorio: 'presenca_cultos', inicio: '2026-01-01', fim: '2026-03-31' })).toEqual({ token: T, relatorio: 'presenca_cultos', inicio: '2026-01-01', fim: '2026-03-31' })
    expect(lerRequisicao({ token: T, relatorio: 'estoque_movimentacoes', inicio: '2026-12-01', fim: '2026-12-01' })).toMatchObject({ inicio: '2026-12-01' })
    expect(lerRequisicao({ token: T, relatorio: 'patrimonio_resumo', inicio: 'lixo', fim: 'lixo' })).toEqual({ token: T, relatorio: 'patrimonio_resumo' })
    for (const p of [{ inicio: '2026-01-01' }, { fim: '2026-01-01' }, { inicio: '2026-02-30', fim: '2026-03-01' }, { inicio: '2026-01-02', fim: '2026-01-01' },
      { inicio: '2025-01-01', fim: '2026-12-31' }, { inicio: '2026-1-1', fim: '2026-01-02' }, { inicio: 20260101, fim: '2026-01-02' }, { inicio: "2026-01-01'; --", fim: '2026-01-02' }]) {
      expect(lerRequisicao({ token: T, relatorio: 'presenca_cultos', ...p })).toBeNull()
    }
  })
  it('aceita exatamente 366 dias e recusa 367', () => {
    expect(lerRequisicao({ token: T, relatorio: 'presenca_cultos', inicio: '2025-12-30', fim: '2026-12-31' })).not.toBeNull() // 366
    expect(lerRequisicao({ token: T, relatorio: 'presenca_cultos', inicio: '2025-12-29', fim: '2026-12-31' })).toBeNull() // 367
  })
})

describe('ip', () => {
  it('usa o prefixo: vizinhos de rede caem no mesmo balde', () => {
    expect(prefixoDoIp('203.0.113.77')).toBe('203.0.113.0/24')
    expect(hashDoIp('203.0.113.1', 'k')).toBe(hashDoIp('203.0.113.200', 'k'))
    expect(hashDoIp('203.0.113.1', 'k')).not.toBe(hashDoIp('203.0.114.1', 'k'))
  })
  it('IPv6 /48, formas compactas e IPv4 mapeado', () => {
    expect(prefixoDoIp('2001:db8:1:2:3:4:5:6')).toBe('2001:db8:1::/48')
    expect(prefixoDoIp('2001:db8:1::9')).toBe('2001:db8:1::/48')
    expect(prefixoDoIp('::1')).toBe('0:0:0::/48')
    expect(prefixoDoIp('::ffff:203.0.113.9')).toBe('203.0.113.0/24')
    expect(hashDoIp('2001:db8:1:ffff::1', 'k')).toBe(hashDoIp('2001:db8:1:0:0:0:0:2', 'k'))
  })
  it('o hash tem 64 hex, depende da chave e nao contem o IP', () => {
    const h = hashDoIp('203.0.113.1', 'chave-a')
    expect(h).toMatch(/^[0-9a-f]{64}$/)
    expect(h).not.toBe(hashDoIp('203.0.113.1', 'chave-b'))
    expect(h).not.toContain('203')
  })
  it('sem IP valido vira o balde unico "sem-ip"', () => {
    expect(hashDoIp(null, 'k')).toBe('sem-ip')
    expect(prefixoDoIp('nao-e-ip')).toBeNull()
  })
  it('le x-real-ip, depois o primeiro do x-forwarded-for, e ignora lixo', () => {
    expect(ipDoPedido(new Headers({ 'x-real-ip': '198.51.100.4', 'x-forwarded-for': '1.1.1.1' }))).toBe('198.51.100.4')
    expect(ipDoPedido(new Headers({ 'x-forwarded-for': '198.51.100.9, 10.0.0.1' }))).toBe('198.51.100.9')
    expect(ipDoPedido(new Headers({ 'x-forwarded-for': 'lixo' }))).toBeNull()
    expect(ipDoPedido(new Headers())).toBeNull()
  })
})

describe('cabecalhos', () => {
  it('sem cache, sem indexacao, sem referrer', () => {
    expect(CABECALHOS_PRIVADOS['Cache-Control']).toContain('no-store')
    expect(CABECALHOS_PRIVADOS['X-Robots-Tag']).toContain('noindex')
    expect(CABECALHOS_PRIVADOS['Referrer-Policy']).toBe('no-referrer')
  })
})
