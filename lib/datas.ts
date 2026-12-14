// Datas "só dia" (AAAA-MM-DD). new Date('AAAA-MM-DD') é meia-noite UTC e, no
// Brasil, vira o dia anterior; por isso elas são tratadas como texto.

// Hoje em São Paulo (toISOString usaria UTC e mudaria o dia à noite)
export function todayInSaoPaulo(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(now)
}

// AAAA-MM-DD -> DD/MM/AAAA
export function formatDate(date: string): string {
  return date.slice(0, 10).split('-').reverse().join('/')
}

// Dias de `from` até `to` (negativo = `to` já passou)
export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(to.slice(0, 10)) - Date.parse(from.slice(0, 10))) / 86400000)
}
