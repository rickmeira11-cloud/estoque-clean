import { describe, it, expect } from 'vitest'
import { endpointDePushConfiavel, inscricaoValida } from '@/lib/inscricao-push'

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

describe('endpointDePushConfiavel', () => {
  it('aceita os servicos de push dos navegadores', () => {
    for (const u of ['https://fcm.googleapis.com/fcm/send/abc', 'https://updates.push.services.mozilla.com/wpush/v2/abc', 'https://web.push.apple.com/abc',
      'https://wns2-par02p.notify.windows.com/w/?token=abc', 'https://jmt17.push.apple.com/3/device/abc', 'https://FCM.googleapis.com:443/x']) expect(endpointDePushConfiavel(u)).toBe(true)
  })
  it('recusa destino proprio, rede interna, http, portas e credenciais', () => {
    for (const u of ['https://push.example.invalid/abc', 'http://fcm.googleapis.com/x', 'https://169.254.169.254/latest/meta-data', 'https://localhost/x',
      'https://fcm.googleapis.com:8443/x', 'https://user:pw@fcm.googleapis.com/x', 'https://fcm.googleapis.com.evil.invalid/x', 'https://evilfcm.googleapis.com.invalid/x',
      'https://notify.windows.com/x', 'https://x.notify.windows.com.evil.invalid/x', 'https://evil.invalid/fcm.googleapis.com', 'ftp://fcm.googleapis.com/x']) expect(endpointDePushConfiavel(u)).toBe(false)
  })
  it('recusa o que nao e texto de URL', () => {
    for (const v of [null, undefined, 5, {}, [], '', 'nao e url', 'https://fcm.googleapis.com/' + 'a'.repeat(2000)] as unknown[]) expect(endpointDePushConfiavel(v)).toBe(false)
  })
})
