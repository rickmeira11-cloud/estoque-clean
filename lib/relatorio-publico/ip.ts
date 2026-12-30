// IP do visitante para o limite de tentativas. Nunca guardamos o IP: so um HMAC do PREFIXO (IPv4 /24, IPv6 /48),
// com chave do servidor. Sem a chave nao ha como voltar ao endereco, e vizinhos de rede caem no mesmo balde.
import { createHmac } from 'node:crypto'
import { isIP } from 'node:net'

/** Primeiro IP confiavel do pedido (na Vercel, x-real-ip e x-forwarded-for sao definidos pela propria plataforma). */
export function ipDoPedido(h: Headers): string | null {
  const real = h.get('x-real-ip')?.trim()
  if (real && isIP(real)) return real
  const primeiro = h.get('x-forwarded-for')?.split(',')[0]?.trim()
  return primeiro && isIP(primeiro) ? primeiro : null
}

function expandirV6(ip: string): number[] | null {
  let semZona = ip.split('%')[0]
  // cauda em IPv4 (::ffff:203.0.113.9): vira dois grupos hexadecimais
  const v4 = semZona.match(/^(.*:)(\d+)\.(\d+)\.(\d+)\.(\d+)$/)
  if (v4) {
    const [b1, b2, b3, b4] = v4.slice(2).map(Number)
    if ([b1, b2, b3, b4].some(n => n > 255)) return null
    semZona = v4[1] + ((b1 << 8) | b2).toString(16) + ':' + ((b3 << 8) | b4).toString(16)
  }
  const [esq, dir, resto] = semZona.split('::')
  if (resto !== undefined) return null
  const grupos = (t: string) => (t === '' ? [] : t.split(':'))
  const a = grupos(esq), b = dir === undefined ? [] : grupos(dir)
  if (dir === undefined && a.length !== 8) return null
  const faltam = 8 - a.length - b.length
  if (faltam < 0 || (dir !== undefined && faltam < 1)) return null
  const todos = [...a, ...Array<string>(dir === undefined ? 0 : faltam).fill('0'), ...b]
  const nums = todos.map(g => parseInt(g, 16))
  return nums.length === 8 && nums.every(n => Number.isInteger(n) && n >= 0 && n <= 0xffff) ? nums : null
}

/** "203.0.113.0/24" ou "2001:db8:1::/48"; null se nao for um IP. */
export function prefixoDoIp(ip: string): string | null {
  const v = isIP(ip.split('%')[0])
  if (v === 4) { const p = ip.split('.'); return `${p[0]}.${p[1]}.${p[2]}.0/24` }
  if (v === 6) {
    const g = expandirV6(ip)
    if (!g) return null
    // IPv4 mapeado (::ffff:a.b.c.d): trata como IPv4
    if (g.slice(0, 5).every(n => n === 0) && g[5] === 0xffff) return prefixoDoIp(`${g[6] >> 8}.${g[6] & 255}.${g[7] >> 8}.${g[7] & 255}`)
    return `${g[0].toString(16)}:${g[1].toString(16)}:${g[2].toString(16)}::/48`
  }
  return null
}

/** HMAC-SHA256 (hex, 64 caracteres) do prefixo; 'sem-ip' (que o banco trata como balde unico) se nao houver IP. */
export function hashDoIp(ip: string | null, chave: string): string {
  const prefixo = ip ? prefixoDoIp(ip) : null
  return prefixo ? createHmac('sha256', chave).update(prefixo, 'utf8').digest('hex') : 'sem-ip'
}
