// Regras dos eventos recorrentes. O job roda so segunda e sexta (vercel.json), entao cada execucao olha os proximos dias,
// e nao uma data unica: a segunda cobre ate a proxima segunda e a sexta ate a proxima sexta. A criacao e idempotente
// (a rota ignora evento que ja existe com o mesmo nome e data), entao a sobreposicao entre as duas execucoes nao duplica nada.

export type RegraRecorrente = { weekday: number; frequency: string; anchor_date: string | null; month_week: number | null }

export const HORIZONTE_MINIMO_DIAS = 7

// Datas (AAAA-MM-DD) de amanha ate hoje + horizonte. "hoje" vem de todayInSaoPaulo; usa UTC para nao sofrer com fuso nem horario de verao.
export function datasDoHorizonte(hoje: string, leadDays: number | null | undefined): string[] {
  const dias = Math.max(HORIZONTE_MINIMO_DIAS, Number.isInteger(leadDays) ? (leadDays as number) : 0)
  const [a, m, d] = hoje.split('-').map(Number)
  const base = Date.UTC(a, m - 1, d)
  return Array.from({ length: dias }, (_, i) => new Date(base + (i + 1) * 86400000).toISOString().slice(0, 10))
}

export function deveCriar(regra: RegraRecorrente, dataIso: string): boolean {
  const [a, m, d] = dataIso.split('-').map(Number)
  const alvo = Date.UTC(a, m - 1, d)
  const dt = new Date(alvo)
  if (regra.weekday !== dt.getUTCDay()) return false

  if (regra.frequency === 'semanal') return true

  if (regra.frequency === 'quinzenal') {
    if (!regra.anchor_date) return false
    const [aa, am, ad] = regra.anchor_date.split('-').map(Number)
    const dif = Math.round((alvo - Date.UTC(aa, am - 1, ad)) / 86400000)
    return dif >= 0 && dif % 14 === 0
  }

  if (regra.frequency === 'mensal') {
    const semana = regra.month_week || 1
    if (semana === -1) return new Date(alvo + 7 * 86400000).getUTCMonth() !== dt.getUTCMonth()
    return Math.ceil(d / 7) === semana
  }
  return false
}
