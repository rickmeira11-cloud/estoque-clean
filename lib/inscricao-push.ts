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
