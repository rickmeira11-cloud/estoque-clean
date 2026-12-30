// Toda resposta da area publica sai com os mesmos cabecalhos: nada em cache, fora de buscadores, sem referrer.
export const CABECALHOS_PRIVADOS: Record<string, string> = {
  'Cache-Control': 'no-store, max-age=0',
  'X-Robots-Tag': 'noindex, nofollow, noarchive',
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
}

export function respostaPrivada(corpo: unknown, status = 200): Response {
  return Response.json(corpo, { status, headers: CABECALHOS_PRIVADOS })
}

/** Corpo unico para link inexistente, expirado, revogado, fora do escopo, token mal formado ou limite excedido. */
export const INDISPONIVEL = { ok: false, error: 'indisponivel' } as const
