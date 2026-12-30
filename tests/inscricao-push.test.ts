import { describe, it, expect } from 'vitest'
import { inscricaoValida } from '@/lib/inscricao-push'

const ok = { endpoint: 'https://push.example.invalid/abc', keys: { p256dh: 'chave-publica', auth: 'segredo' } }

describe('inscricaoValida', () => {
  it('aceita endpoint com as duas chaves em texto', () => {
    expect(inscricaoValida(ok)).toBe(true)
    expect(inscricaoValida({ ...ok, expirationTime: null })).toBe(true)
  })
  it('recusa o que nao e objeto', () => {
    for (const v of [null, undefined, 'texto', 42, true, []] as unknown[]) expect(inscricaoValida(v)).toBe(false)
  })
  it('recusa sem endpoint, com endpoint vazio ou fora de texto', () => {
    expect(inscricaoValida({ keys: ok.keys })).toBe(false)
    expect(inscricaoValida({ ...ok, endpoint: '' })).toBe(false)
    expect(inscricaoValida({ ...ok, endpoint: 5 })).toBe(false)
  })
  it('recusa sem keys ou com chave faltando, vazia ou fora de texto', () => {
    expect(inscricaoValida({ endpoint: ok.endpoint })).toBe(false)
    expect(inscricaoValida({ ...ok, keys: null })).toBe(false)
    expect(inscricaoValida({ ...ok, keys: { p256dh: 'x' } })).toBe(false)
    expect(inscricaoValida({ ...ok, keys: { auth: 'x' } })).toBe(false)
    expect(inscricaoValida({ ...ok, keys: { p256dh: '', auth: 'x' } })).toBe(false)
    expect(inscricaoValida({ ...ok, keys: { p256dh: 'x', auth: 1 } })).toBe(false)
  })
})
