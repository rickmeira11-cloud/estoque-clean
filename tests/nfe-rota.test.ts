import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { NextResponse } from 'next/server'

const estado = vi.hoisted(() => ({ logado: true }))
vi.mock('@/lib/api-auth', () => ({
  requireMember: async () => estado.logado ? { userId: 'u1' } : { error: NextResponse.json({ ok: false, error: 'unauthorized' }, { status: 401 }) },
}))

import { GET } from '@/app/api/nfe/route'
import { chaveNfeValida } from '@/lib/nfe-chave'
import { NextRequest } from 'next/server'

const CHAVE = '1'.repeat(44)
const pedir = (chave?: string) => GET(new NextRequest(`http://localhost/api/nfe${chave === undefined ? '' : `?chave=${encodeURIComponent(chave)}`}`))

describe('chaveNfeValida', () => {
  it('so aceita 44 digitos', () => {
    expect(chaveNfeValida(CHAVE)).toBe(true)
    for (const v of ['', '1'.repeat(43), '1'.repeat(45), '1'.repeat(43) + 'a', '1'.repeat(42) + '&x', ' ' + '1'.repeat(43), null, undefined, 44, {}] as unknown[]) expect(chaveNfeValida(v)).toBe(false)
  })
})

describe('GET /api/nfe', () => {
  const fetchMock = vi.fn()
  beforeEach(() => { estado.logado = true; fetchMock.mockReset().mockResolvedValue({ ok: false }); vi.stubGlobal('fetch', fetchMock) })
  afterEach(() => { vi.unstubAllGlobals() })

  it('sem login: 401 e nenhuma consulta a SEFAZ', async () => {
    estado.logado = false
    expect((await pedir(CHAVE)).status).toBe(401)
    expect(fetchMock).not.toHaveBeenCalled()
  })
  it('chave fora do formato: 400 sem consultar a SEFAZ', async () => {
    for (const c of [undefined, '123', '1'.repeat(43) + 'a', '1'.repeat(40) + '&a=b']) expect((await pedir(c)).status).toBe(400)
    expect(fetchMock).not.toHaveBeenCalled()
  })
  it('logado e chave valida: consulta so o host da SEFAZ com a chave', async () => {
    const r = await pedir(CHAVE)
    expect(r.status).toBe(422) // SEFAZ simulada sem XML: orienta o upload manual
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(String(fetchMock.mock.calls[0][0])).toBe(`https://www.nfe.fazenda.gov.br/portal/downloadNFe.aspx?chave=${CHAVE}`)
  })
  it('devolve o XML quando a SEFAZ entrega uma nota', async () => {
    fetchMock.mockResolvedValue({ ok: true, text: async () => '<nfeProc></nfeProc>' })
    const r = await pedir(CHAVE)
    expect(r.status).toBe(200)
    expect(await r.json()).toEqual({ xml: '<nfeProc></nfeProc>' })
  })
})
