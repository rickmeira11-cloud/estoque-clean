import { describe, it, expect, afterEach, vi } from 'vitest'
import { generateKeyPairSync, createVerify } from 'node:crypto'
import { credentialsFromEnv, buildJwt, valuesToRows, readSheetRows, SheetsError } from '@/lib/google-sheets'

const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 })
const pem = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString()
const creds = credentialsFromEnv({
  GOOGLE_SERVICE_ACCOUNT_EMAIL: ' sa@proj.iam.gserviceaccount.com ',
  GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY: '"' + pem.replace(/\n/g, '\\n') + '"',
})!

afterEach(() => vi.unstubAllGlobals())

describe('credentialsFromEnv', () => {
  it('apara o e-mail e converte \\n literal em quebra de linha', () => {
    expect(creds.email).toBe('sa@proj.iam.gserviceaccount.com')
    expect(creds.privateKey.trim()).toBe(pem.trim())
  })
  it('sem chave ou sem e-mail devolve null', () => {
    expect(credentialsFromEnv({ GOOGLE_SERVICE_ACCOUNT_EMAIL: 'x' })).toBeNull()
    expect(credentialsFromEnv({ GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY: 'x' })).toBeNull()
  })
})

describe('buildJwt', () => {
  const [h, b, s] = buildJwt(creds, 1000).split('.')
  const claims = JSON.parse(Buffer.from(b, 'base64url').toString())
  it('cabeçalho RS256', () => expect(JSON.parse(Buffer.from(h, 'base64url').toString())).toEqual({ alg: 'RS256', typ: 'JWT' }))
  it('escopo somente leitura e validade de 1h', () => {
    expect(claims.iss).toBe('sa@proj.iam.gserviceaccount.com')
    expect(claims.scope).toBe('https://www.googleapis.com/auth/spreadsheets.readonly')
    expect(claims.exp - claims.iat).toBe(3600)
  })
  it('assinatura verificável com a chave pública', () =>
    expect(createVerify('RSA-SHA256').update(`${h}.${b}`).verify(publicKey, Buffer.from(s, 'base64url'))).toBe(true))
})

describe('valuesToRows', () => {
  const rows = valuesToRows([
    ['Carimbo', 'Nome', 'Filhos', 'Filhos', 'Obs'],
    ['01/01/2026 10:00:00', 'Ana', 'Pedro 3', 'x'],
    ['', '', ''],
    ['02/01/2026 11:00:00', 'Bia'],
  ])
  it('descarta linhas vazias', () => expect(rows).toHaveLength(2))
  it('cabeçalho repetido ganha sufixo e não sobrescreve', () => expect([rows[0]['Filhos'], rows[0]['Filhos_1']]).toEqual(['Pedro 3', 'x']))
  it('célula cortada no fim vira vazio', () => expect([rows[1]['Nome'], rows[1]['Obs']]).toEqual(['Bia', '']))
  it('matriz vazia', () => expect(valuesToRows([])).toEqual([]))
})

describe('readSheetRows (API simulada)', () => {
  function fakeApi(handler: (url: string, init: any) => Response) {
    const calls: string[] = []
    vi.stubGlobal('fetch', async (url: any, init: any = {}) => {
      calls.push(String(url))
      if (String(url).startsWith('https://oauth2.googleapis.com/token')) {
        const assertion = new URLSearchParams(init.body).get('assertion')
        return new Response(JSON.stringify(assertion?.split('.').length === 3 ? { access_token: 'TOK' } : {}), { status: 200 })
      }
      return handler(String(url), init)
    })
    return calls
  }

  it('lê a primeira aba e escapa apóstrofo no nome', async () => {
    const calls = fakeApi((url, init) => {
      if (init.headers?.Authorization !== 'Bearer TOK') return new Response('{}', { status: 401 })
      if (url.includes('fields=sheets.properties.title')) return new Response(JSON.stringify({ sheets: [{ properties: { title: "Respostas do 'form'" } }] }))
      if (url.includes('/values/')) return new Response(JSON.stringify({ values: [['Nome completo'], ['Ana']] }))
      return new Response('{}', { status: 404 })
    })
    expect(await readSheetRows('ID123', creds)).toEqual([{ 'Nome completo': 'Ana' }])
    expect(calls.some(u => u.includes(encodeURIComponent("'Respostas do ''form'''")))).toBe(true)
  })
  it('com aba informada não consulta os metadados', async () => {
    const calls = fakeApi(() => new Response(JSON.stringify({ values: [['A'], ['1']] })))
    await readSheetRows('ID', creds, 'Aba2')
    expect(calls.filter(u => u.includes('fields=sheets'))).toHaveLength(0)
  })
  it('403 explica que falta compartilhar a planilha', async () => {
    fakeApi(() => new Response('{}', { status: 403 }))
    await expect(readSheetRows('ID', creds, 'A')).rejects.toSatisfy((e: any) => e instanceof SheetsError && /Visualizador/.test(e.message))
  })
  it('credencial recusada pelo Google', async () => {
    vi.stubGlobal('fetch', async () => new Response('{}', { status: 400 }))
    await expect(readSheetRows('ID', creds, 'A')).rejects.toThrow(/recusou as credenciais/)
  })
  it('chave privada inválida', async () => {
    await expect(readSheetRows('ID', { email: 'a', privateKey: 'lixo' }, 'A')).rejects.toThrow(/Chave privada/)
  })
})
