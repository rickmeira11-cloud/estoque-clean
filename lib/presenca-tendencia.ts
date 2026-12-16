// Tendência de presença do Dashboard.
// Em 2026-12-15 o critério mudou: "Adultos presentes" passou a ser só a igreja (quem serve
// vai em "Pessoas servindo"). Antes disso, adultos incluía quem servia.
export const CRITERIO_DATA = '2026-12-15'
export const ESTAVEL_PCT = 5

// true se as datas (YYYY-MM-DD) ficam dos dois lados da mudança de critério
export function misturaCriterios(datas: string[]): boolean {
  return datas.some(d => d < CRITERIO_DATA) && datas.some(d => d >= CRITERIO_DATA)
}

export type Tendencia = { seta: string; texto: string; tom: 'ok' | 'alerta' | 'neutro' }

// Comparação entre épocas com critérios diferentes nunca vira alerta (nem alta): fica neutra.
export function tendenciaPresenca(variacao: number | null, criterioMudou: boolean): Tendencia | null {
  if (variacao == null) return null
  if (criterioMudou) return { seta: '→', texto: 'não comparável', tom: 'neutro' }
  if (Math.abs(variacao) <= ESTAVEL_PCT) return { seta: '→', texto: 'estável', tom: 'neutro' }
  return variacao > 0 ? { seta: '↑', texto: 'subindo', tom: 'ok' } : { seta: '↓', texto: 'caindo', tom: 'alerta' }
}
