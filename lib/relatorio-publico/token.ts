// Token do link secreto de relatorios: 32 bytes aleatorios (256 bits) em base64url (43 caracteres).
// So o hash (sha256) vai ao banco; o token aparece uma unica vez, para quem criou o link, e nunca e gravado nem logado.
import { createHash, randomBytes } from 'node:crypto'

export const TOKEN_BYTES = 32
const FORMATO = /^[A-Za-z0-9_-]{43}$/

/** sha256 em hex, no formato que o PostgREST aceita para bytea ("\x" + hex). */
function hashHex(texto: string): string {
  return '\\x' + createHash('sha256').update(texto, 'utf8').digest('hex')
}

export function gerarToken(): { token: string; hash: string } {
  const token = randomBytes(TOKEN_BYTES).toString('base64url')
  return { token, hash: hashHex(token) }
}

export function tokenComFormatoValido(valor: unknown): valor is string {
  return typeof valor === 'string' && FORMATO.test(valor)
}

/**
 * Hash para consulta. Texto fora do formato tambem e hasheado (limitado a 200 caracteres): assim ele passa pelo mesmo
 * caminho do banco, conta como falha no limite por IP e nao se distingue de um token valido que nao existe.
 */
export function hashDoToken(token: string): string {
  return hashHex(token.slice(0, 200))
}
