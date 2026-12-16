// Linhas do relatório "Cultos — Adultos x Crianças".
// Total = congregação (adultos + crianças). "Pessoas servindo" é separado e pode estar NÃO INFORMADO (null):
// culto anterior a 15/12/2026 ou ainda sem lançamento. Null não é zero: não entra em média nem vira ponto 0 no gráfico.

export type CultoEvento = { id: string; name: string; event_date: string | null; event_time: string | null }
export type ValorCampo = { event_id: string; field_id: string; value_number: number | null }

export type CultoLinha = {
  name: string
  label: string            // eixo X / coluna Data
  adultos: number
  criancas: number
  servindo: number | null
  total: number            // adultos + crianças (sem servindo)
}

export function turno(time: string | null): string {
  if (!time) return ''
  const h = Number(time.slice(0, 2))
  return h < 12 ? 'manhã' : h < 18 ? 'tarde' : 'noite'
}

const dm = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`

export function buildCultoRows(
  eventos: CultoEvento[],
  valores: ValorCampo[],
  campos: { adultos: string; criancas: string; servindo?: string },
): CultoLinha[] {
  const ordenados = [...eventos].sort((a, b) =>
    (a.event_date || '').localeCompare(b.event_date || '') || (a.event_time || '').localeCompare(b.event_time || ''))
  const porDia: Record<string, number> = {}
  ordenados.forEach(e => { if (e.event_date) porDia[e.event_date] = (porDia[e.event_date] || 0) + 1 })
  const visto: Record<string, number> = {}
  const num = (eventId: string, fieldId?: string) =>
    fieldId ? valores.find(v => v.event_id === eventId && v.field_id === fieldId)?.value_number ?? null : null

  return ordenados.map(e => {
    const adultos = num(e.id, campos.adultos) ?? 0
    const criancas = num(e.id, campos.criancas) ?? 0
    let label = e.event_date ? dm(e.event_date) : '—'
    // Dois cultos no mesmo dia: distingue pelo turno (ou pela ordem, se não há horário)
    if (e.event_date && porDia[e.event_date] > 1) {
      visto[e.event_date] = (visto[e.event_date] || 0) + 1
      label += ' ' + (turno(e.event_time) || `(${visto[e.event_date]})`)
    }
    return { name: e.name, label, adultos, criancas, servindo: num(e.id, campos.servindo), total: adultos + criancas }
  })
}

export function resumoCultos(rows: CultoLinha[]) {
  const comServindo = rows.filter(r => r.servindo != null)
  const soma = (xs: number[]) => xs.reduce((s, x) => s + x, 0)
  return {
    mediaAdultos: rows.length ? soma(rows.map(r => r.adultos)) / rows.length : 0,
    mediaCriancas: rows.length ? soma(rows.map(r => r.criancas)) / rows.length : 0,
    totalCongregacao: soma(rows.map(r => r.total)),
    cultosComServindo: comServindo.length,
    mediaServindo: comServindo.length ? soma(comServindo.map(r => r.servindo as number)) / comServindo.length : null,
    // Só dos cultos com servindo informado, para não misturar bases diferentes
    totalGeral: comServindo.length ? soma(comServindo.map(r => r.total + (r.servindo as number))) : null,
  }
}
