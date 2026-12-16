// Mapeamento mural_events (projeto do calendário) -> events (Gestoque).
// Regras definidas manualmente a partir da auditoria de 2026-11-25.

export type MuralEvent = {
  id: string
  year: number
  month: number
  day: number
  text: string | null
  category: string | null
  hour: string | null
  location: string | null
}

const CATEGORIES_TO_FETCH = ['culto', 'influa', 'zadok', 'lideranca', 'especial']

export function muralCategoriesToFetch(): string[] {
  return CATEGORIES_TO_FETCH
}

// Retorna o nome do event_type (pra buscar o id real em event_types) ou null se a linha deve ser ignorada.
export function mapMuralToEventTypeName(category: string | null, text: string | null): string | null {
  const cat = (category || '').trim().toLowerCase()
  const t = (text || '').toLowerCase()

  if (cat === 'culto') return 'Culto'
  if (cat === 'influa') return 'Influa'
  if (cat === 'lideranca') return 'Reunião de Liderança'
  if (cat === 'zadok') {
    if (t.includes('local')) return 'Zadok Local'
    if (t.includes('music')) return 'Zadok Music Bnu'
    return null
  }
  if (cat === 'especial') {
    if (t.includes('curso de noivos')) return 'Curso de Noivos'
    if (t.includes('welcome coffee')) return 'Welcome Coffee'
    if (t.includes('timothy')) return 'Timothy'
    return null
  }
  // feriado, ferias, vinte, estudo e qualquer outra categoria: ignorar
  return null
}

// "10h", "18h", "19:00", "10:30h" -> "HH:MM:SS"; vazio ou não reconhecido -> null
export function parseMuralHour(hourRaw: string | null): string | null {
  const h = (hourRaw || '').trim().toLowerCase()
  if (!h) return null
  let m = h.match(/^(\d{1,2})h$/)
  if (m) return `${m[1].padStart(2, '0')}:00:00`
  m = h.match(/^(\d{1,2}):(\d{2})$/)
  if (m) return `${m[1].padStart(2, '0')}:${m[2]}:00`
  m = h.match(/^(\d{1,2}):(\d{2})h$/)
  if (m) return `${m[1].padStart(2, '0')}:${m[2]}:00`
  return null
}

export function muralEventDate(ev: MuralEvent): string | null {
  if (!ev.year || ev.year === 0 || !ev.month || !ev.day) return null
  const mm = String(ev.month).padStart(2, '0')
  const dd = String(ev.day).padStart(2, '0')
  return `${ev.year}-${mm}-${dd}`
}

// ── Reconciliação: o evento do app acompanha o do calendário ─────────────────

export type EventoVinculado = { id: string; name: string; event_date: string; event_time: string | null; description: string | null }
export type EventoDesejado = { name: string; event_date: string; event_time: string | null; description: string | null }

// Campos que mudaram no calendário (null = nada a atualizar). Hora compara só HH:MM.
export function diffEvent(atual: EventoVinculado, desejado: EventoDesejado): Partial<EventoDesejado> | null {
  const hm = (t: string | null) => (t ? t.slice(0, 5) : null)
  const patch: Partial<EventoDesejado> = {}
  if (atual.name !== desejado.name) patch.name = desejado.name
  if (atual.event_date !== desejado.event_date) patch.event_date = desejado.event_date
  if (hm(atual.event_time) !== hm(desejado.event_time)) patch.event_time = desejado.event_time
  if ((atual.description ?? null) !== (desejado.description ?? null)) patch.description = desejado.description
  return Object.keys(patch).length ? patch : null
}

export type PlanoRemocao = { remover: string[]; bloqueado: boolean; motivo: string | null }

// Quais eventos vinculados e futuros sumiram do calendário. Recusa agir quando o calendário parece
// indisponível (nenhuma linha) ou quando a remoção seria em massa (provável erro, não cancelamento).
export function planRemovals(
  vinculadosFuturos: { id: string; mural_event_id: string }[],
  idsNoCalendario: Set<string>,
  calendarioLido: boolean,
): PlanoRemocao {
  if (!calendarioLido || idsNoCalendario.size === 0) {
    return { remover: [], bloqueado: vinculadosFuturos.length > 0, motivo: 'calendário não lido ou vazio: nada foi removido' }
  }
  const sumiram = vinculadosFuturos.filter(e => !idsNoCalendario.has(e.mural_event_id)).map(e => e.id)
  const limite = Math.max(3, Math.ceil(vinculadosFuturos.length * 0.5))
  if (sumiram.length > limite) {
    return { remover: [], bloqueado: true, motivo: `${sumiram.length} de ${vinculadosFuturos.length} eventos sumiram de uma vez: nada foi removido` }
  }
  return { remover: sumiram, bloqueado: false, motivo: null }
}

// Chave de identidade de um evento: nome + data + hora (HH:MM). Dois cultos no mesmo dia (10h e 18h) são eventos distintos.
export function eventKey(name: string, date: string, time: string | null): string {
  return name + '|' + date + '|' + (time ? time.slice(0, 5) : '')
}
