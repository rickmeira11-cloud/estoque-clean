// Lista fechada do que a rota publica aceita. Tudo o que nao esta aqui (igreja, ids, colunas, ordenacao, texto livre) e ignorado.
// A igreja nunca vem do pedido: sai do link, resolvido no servidor.

export const RELATORIOS = [
  'estoque_saldo', 'estoque_movimentacoes', 'patrimonio_resumo', 'presenca_cultos',
  'igreja_membros', 'igreja_ministerios', 'igreja_grupos', 'igreja_eventos',
] as const
export type Relatorio = (typeof RELATORIOS)[number]
export type Chamada = Relatorio | 'indice'

const COM_PERIODO: readonly Chamada[] = ['estoque_movimentacoes', 'presenca_cultos', 'igreja_eventos']
export const PERIODO_MAXIMO_DIAS = 366

export type Requisicao = { token: string; relatorio: Chamada; inicio?: string; fim?: string }

const DATA = /^\d{4}-\d{2}-\d{2}$/

function diaUtc(texto: string): number | null {
  if (!DATA.test(texto)) return null
  const [a, m, d] = texto.split('-').map(Number)
  const t = Date.UTC(a, m - 1, d)
  const dt = new Date(t)
  return dt.getUTCFullYear() === a && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d ? t : null
}

/** Lê o corpo do POST. Devolve null se algo estiver fora da lista (a rota responde 400, sem tocar no banco). */
export function lerRequisicao(corpo: unknown): Requisicao | null {
  if (typeof corpo !== 'object' || corpo === null || Array.isArray(corpo)) return null
  const c = corpo as Record<string, unknown>
  if (typeof c.token !== 'string' || c.token.length === 0 || c.token.length > 200) return null
  const relatorio = c.relatorio
  if (relatorio !== 'indice' && !(RELATORIOS as readonly unknown[]).includes(relatorio)) return null
  const r: Requisicao = { token: c.token, relatorio: relatorio as Chamada }
  if (!COM_PERIODO.includes(r.relatorio)) return r // periodo so vale onde existe; nos demais e descartado

  const temInicio = c.inicio !== undefined && c.inicio !== null
  const temFim = c.fim !== undefined && c.fim !== null
  if (!temInicio && !temFim) return r
  if (!temInicio || !temFim || typeof c.inicio !== 'string' || typeof c.fim !== 'string') return null
  const ini = diaUtc(c.inicio), fim = diaUtc(c.fim)
  if (ini === null || fim === null || fim < ini || (fim - ini) / 86_400_000 > PERIODO_MAXIMO_DIAS) return null
  return { ...r, inicio: c.inicio, fim: c.fim }
}
