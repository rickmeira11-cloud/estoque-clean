// Formato que o web-push exige. A coluna push_subscriptions.subscription e jsonb e pode vir fora dele.
export type InscricaoPush = { endpoint: string; keys: { p256dh: string; auth: string } }

export function inscricaoValida(j: unknown): j is InscricaoPush {
  if (typeof j !== 'object' || j === null) return false
  const o = j as Record<string, unknown>
  const k = o.keys
  if (typeof o.endpoint !== 'string' || !o.endpoint || typeof k !== 'object' || k === null) return false
  const chaves = k as Record<string, unknown>
  return typeof chaves.p256dh === 'string' && !!chaves.p256dh && typeof chaves.auth === 'string' && !!chaves.auth
}

// O servidor envia o push por POST ao endpoint guardado. Um endpoint qualquer viraria requisicao a um destino escolhido por quem
// se inscreveu (SSRF). So os servicos de push dos navegadores sao aceitos: https, sem usuario/senha, porta padrao e host da lista.
const HOSTS_EXATOS = ['fcm.googleapis.com', 'android.googleapis.com', 'updates.push.services.mozilla.com', 'web.push.apple.com']
const SUFIXOS = ['.push.services.mozilla.com', '.notify.windows.com', '.push.apple.com']

export function endpointDePushConfiavel(endpoint: unknown): boolean {
  if (typeof endpoint !== 'string' || endpoint.length > 2000) return false
  let u: URL
  try { u = new URL(endpoint) } catch { return false }
  if (u.protocol !== 'https:' || u.username || u.password || (u.port && u.port !== '443')) return false
  const host = u.hostname.toLowerCase()
  return HOSTS_EXATOS.includes(host) || SUFIXOS.some(suf => host.endsWith(suf) && host.length > suf.length)
}
