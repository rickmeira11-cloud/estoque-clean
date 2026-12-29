import { buildCultoRows, resumoCultos } from '@/lib/cultos-relatorio'
import type { EventType } from '@/lib/relatorios/igreja'

export type EventTypeField = { id: string; event_type_id: string; field_key: string; label: string; field_type: string }
export type EventRow = { id: string; name: string; event_date: string | null; event_time: string | null; event_type_id: string | null }
export type Attachment = { id: string; event_id: string; file_path: string; file_name: string }
export type ValorCampo = { event_id: string; field_id: string; value_number: number | null; value_text: string | null }
export type MembroDoCampo = { event_id: string; field_id: string; member_id: string }

export type PeriodOpt = 'month' | 'quarter' | 'year' | 'custom'

export function periodRange(opt: PeriodOpt, from: string, to: string): { from: string; to: string } {
  const now = new Date()
  if (opt === 'custom') return { from, to }
  const start = new Date(now)
  if (opt === 'month') start.setDate(1)
  else if (opt === 'quarter') { start.setMonth(Math.floor(now.getMonth() / 3) * 3); start.setDate(1) }
  else if (opt === 'year') { start.setMonth(0); start.setDate(1) }
  return { from: start.toISOString().split('T')[0], to: now.toISOString().split('T')[0] }
}

export const PERIOD_OPT_LABEL: Record<PeriodOpt, string> = { month: 'Este mês', quarter: 'Este trimestre', year: 'Este ano', custom: 'Personalizado' }

export const CULTO_COLUMNS = [{ key: 'name', label: 'Evento' }, { key: 'label', label: 'Data' }, { key: 'adultos', label: 'Adultos' }, { key: 'criancas', label: 'Crianças' }, { key: 'total', label: 'Total (geral)' }, { key: 'servindo', label: 'Servindo' }]
export const fmt1 = (n: number | null) => n == null ? '—' : n.toFixed(1)

export type DadosEventos = {
  events: EventRow[]; allFields: EventTypeField[]; fieldValues: ValorCampo[]; fieldMembers: MembroDoCampo[]
  attachments: Attachment[]; memberNames: Record<string, string>
}

// Tudo o que a aba Eventos mostra, calculado a partir dos dados carregados do período.
export function derivarEventos(eventTypes: EventType[], { events, allFields, fieldValues, fieldMembers, attachments, memberNames }: DadosEventos, ataSearch: string) {
  const byType = (() => {
    const map: Record<string, number> = {}
    events.forEach(e => {
      const name = eventTypes.find(t => t.id === e.event_type_id)?.name || 'Sem tipo'
      map[name] = (map[name] || 0) + 1
    })
    return Object.entries(map).sort(([, a], [, b]) => b - a).map(([name, value]) => ({ name, value }))
  })()

  const cultoType = eventTypes.find(t => t.name.toLowerCase().includes('culto'))
  const cultoFields = allFields.filter(f => f.event_type_id === cultoType?.id && f.field_type === 'number')
  // Critério mudou em 2026-12-15: "Adultos presentes" antes incluía quem servia; a partir daí é só a congregação
  // (quem serve vai em "pessoas_servindo", que não entra aqui). Dados antigos não foram reprocessados.
  const adultosField = cultoFields.find(f => f.field_key.includes('adult'))
  const criancasField = cultoFields.find(f => f.field_key.includes('crian'))
  const servindoField = cultoFields.find(f => f.field_key === 'pessoas_servindo')

  const cultoChartData = (!cultoType || !adultosField || !criancasField) ? [] : buildCultoRows(
    events.filter(e => e.event_type_id === cultoType.id), fieldValues,
    { adultos: adultosField.id, criancas: criancasField.id, servindo: servindoField?.id },
  )
  const cultoResumo = resumoCultos(cultoChartData)
  const cultoSummary = [
    { name: 'Médias', adultos: fmt1(cultoResumo.mediaAdultos), criancas: fmt1(cultoResumo.mediaCriancas), servindo: fmt1(cultoResumo.mediaServindo) },
    { name: 'Total no período (igreja)', total: cultoResumo.totalCongregacao },
    { name: `Total com servindo (${cultoResumo.cultosComServindo} culto(s) com servindo informado)`, total: cultoResumo.totalGeral ?? '—' },
  ]

  const batismoType = eventTypes.find(t => t.name.toLowerCase().includes('batismo'))
  const batismoFields = allFields.filter(f => f.event_type_id === batismoType?.id)
  const numberFields = batismoFields.filter(f => f.field_type === 'number')
  const qtdBatizadosField = numberFields.find(f => f.field_key.includes('batism') || f.field_key.includes('quantidade')) || numberFields[0]
  const membrosBatizadosField = batismoFields.find(f => f.field_type === 'member_relation')

  const batismoTotal = (!batismoType || !qtdBatizadosField) ? null : events
    .filter(e => e.event_type_id === batismoType.id)
    .reduce((sum, e) => sum + (fieldValues.find(v => v.event_id === e.id && v.field_id === qtdBatizadosField.id)?.value_number ?? 0), 0)

  const batizadosList = (() => {
    if (!batismoType || !membrosBatizadosField) return []
    const batismoEventIds = new Set(events.filter(e => e.event_type_id === batismoType.id).map(e => e.id))
    return fieldMembers
      .filter(fm => batismoEventIds.has(fm.event_id) && fm.field_id === membrosBatizadosField.id)
      .map(fm => ({ name: memberNames[fm.member_id] || fm.member_id, eventId: fm.event_id }))
  })()

  const ataFieldsAllTypes = (() => {
    const textareas = allFields.filter(f => f.field_type === 'textarea')
    const byTipo: Record<string, EventTypeField> = {}
    for (const f of textareas) if (!byTipo[f.event_type_id]) byTipo[f.event_type_id] = f
    return Object.values(byTipo)
  })()

  const atas = (() => {
    if (!ataFieldsAllTypes.length) return []
    const fieldIdsByType: Record<string, string> = {}
    ataFieldsAllTypes.forEach(f => { fieldIdsByType[f.event_type_id] = f.id })
    return events
      .filter(e => e.event_type_id && fieldIdsByType[e.event_type_id])
      .map(e => {
        const fieldId = fieldIdsByType[e.event_type_id!]
        const val = fieldValues.find(v => v.event_id === e.id && v.field_id === fieldId)?.value_text || ''
        const atts = attachments.filter(a => a.event_id === e.id)
        return { event: e, text: val, attachments: atts }
      })
      .filter(a => !ataSearch.trim() || a.text.toLowerCase().includes(ataSearch.toLowerCase()))
  })()

  return {
    byType, cultoType, adultosField, criancasField, cultoChartData, cultoResumo, cultoSummary,
    batismoType, qtdBatizadosField, membrosBatizadosField, batismoTotal, batizadosList, ataFieldsAllTypes, atas,
  }
}
export type DerivadosEventos = ReturnType<typeof derivarEventos>
