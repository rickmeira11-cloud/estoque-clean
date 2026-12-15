// Leitura de planilha privada pela Google Sheets API com conta de serviço.
// Sem dependência nova: assina o JWT (RS256) com node:crypto e chama a API REST oficial.
import { createSign } from 'node:crypto'

const TOKEN_URL = 'https://oauth2.googleapis.com/token'
const SHEETS_URL = 'https://sheets.googleapis.com/v4/spreadsheets'
const SCOPE = 'https://www.googleapis.com/auth/spreadsheets.readonly'

export class SheetsError extends Error {
  status: number
  constructor(message: string, status = 502) { super(message); this.status = status }
}

export type SheetsCredentials = { email: string; privateKey: string }

/** Credenciais vindas do ambiente; null quando alguma das duas não está configurada. */
export function credentialsFromEnv(env: Record<string, string | undefined> = process.env): SheetsCredentials | null {
  const email = env.GOOGLE_SERVICE_ACCOUNT_EMAIL?.trim()
  // Na Vercel a chave costuma ser colada com "\n" literal em vez de quebras de linha
  const privateKey = env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY?.trim().replace(/^"|"$/g, '').replace(/\\n/g, '\n')
  return email && privateKey ? { email, privateKey } : null
}

const b64url = (b: Buffer | string) => Buffer.from(b).toString('base64url')

export function buildJwt(c: SheetsCredentials, nowSec = Math.floor(Date.now() / 1000)): string {
  const head = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }))
  const body = b64url(JSON.stringify({ iss: c.email, scope: SCOPE, aud: TOKEN_URL, iat: nowSec, exp: nowSec + 3600 }))
  const sig = createSign('RSA-SHA256').update(`${head}.${body}`).sign(c.privateKey)
  return `${head}.${body}.${b64url(sig)}`
}

async function accessToken(c: SheetsCredentials): Promise<string> {
  let jwt: string
  try { jwt = buildJwt(c) } catch { throw new SheetsError('Chave privada da conta de serviço inválida (GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY).', 500) }
  const res = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: jwt }),
    cache: 'no-store',
  })
  if (!res.ok) throw new SheetsError(`Google recusou as credenciais da conta de serviço (HTTP ${res.status}).`)
  const json: any = await res.json()
  if (!json.access_token) throw new SheetsError('Google não devolveu o token de acesso.')
  return json.access_token as string
}

async function sheetsGet(path: string, token: string): Promise<any> {
  const res = await fetch(`${SHEETS_URL}/${path}`, { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' })
  if (res.status === 403 || res.status === 404) {
    throw new SheetsError(`A conta de serviço não consegue ler a planilha (HTTP ${res.status}). Confira o ID da planilha e se ela foi compartilhada com o e-mail da conta de serviço como Visualizador.`)
  }
  if (!res.ok) throw new SheetsError(`Falha ao ler a planilha pela Google Sheets API (HTTP ${res.status}).`)
  return res.json()
}

/** Converte a matriz da API em objetos por cabeçalho (mesmo formato do papaparse com header:true). */
export function valuesToRows(values: string[][]): Record<string, string>[] {
  if (!values.length) return []
  const seen = new Map<string, number>()
  const headers = values[0].map(h => {
    const base = String(h ?? '')
    const n = seen.get(base) ?? 0
    seen.set(base, n + 1)
    return n === 0 ? base : `${base}_${n}` // cabeçalho repetido não sobrescreve o anterior
  })
  const rows: Record<string, string>[] = []
  for (const line of values.slice(1)) {
    if (!line.some(c => String(c ?? '').trim() !== '')) continue // linha vazia
    const row: Record<string, string> = {}
    headers.forEach((h, i) => { row[h] = String(line[i] ?? '') }) // a API corta células vazias no fim da linha
    rows.push(row)
  }
  return rows
}

/** Lê uma aba inteira. Sem `tab`, usa a primeira aba da planilha. */
export async function readSheetRows(spreadsheetId: string, creds: SheetsCredentials, tab?: string): Promise<Record<string, string>[]> {
  const token = await accessToken(creds)
  const id = encodeURIComponent(spreadsheetId)
  let name = tab?.trim()
  if (!name) {
    const meta = await sheetsGet(`${id}?fields=sheets.properties.title`, token)
    name = meta?.sheets?.[0]?.properties?.title
    if (!name) throw new SheetsError('A planilha não tem nenhuma aba.')
  }
  const range = encodeURIComponent(`'${name.replace(/'/g, "''")}'`)
  const data = await sheetsGet(`${id}/values/${range}?valueRenderOption=FORMATTED_VALUE&majorDimension=ROWS`, token)
  return valuesToRows(data?.values || [])
}
