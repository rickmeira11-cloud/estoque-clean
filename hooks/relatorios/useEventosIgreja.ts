import { useEffect, useMemo, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import type { EventType } from '@/lib/relatorios/igreja'
import {
  derivarEventos,
  type Attachment, type EventRow, type EventTypeField, type MembroDoCampo, type ValorCampo,
} from '@/lib/relatorios/igreja-eventos'

// Eventos do período da igreja logada, com campos, valores, membros relacionados, anexos e nomes; recarrega quando o período muda.
export function useEventosIgreja(churchId: string | undefined, eventTypes: EventType[], from: string, to: string, ataSearch: string) {
  const [events, setEvents] = useState<EventRow[]>([])
  const [allFields, setAllFields] = useState<EventTypeField[]>([])
  const [fieldValues, setFieldValues] = useState<ValorCampo[]>([])
  const [fieldMembers, setFieldMembers] = useState<MembroDoCampo[]>([])
  const [attachments, setAttachments] = useState<Attachment[]>([])
  const [memberNames, setMemberNames] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(true)

  async function load(church_id: string) {
    setLoading(true)
    const sb = createClient()
    const { data: evs } = await sb.from('events').select('id, name, event_date, event_time, event_type_id')
      .eq('church_id', church_id)
      .gte('event_date', from).lte('event_date', to)
    const evList = (evs || []) as EventRow[]
    setEvents(evList)

    const typeIds = eventTypes.map(t => t.id)
    const { data: fields } = typeIds.length
      ? await sb.from('event_type_fields').select('id, event_type_id, field_key, label, field_type').in('event_type_id', typeIds)
      : { data: [] as EventTypeField[] }
    setAllFields((fields || []) as EventTypeField[])

    const eventIds = evList.map(e => e.id)
    if (eventIds.length) {
      const [{ data: vals }, { data: mems }, { data: atts }] = await Promise.all([
        sb.from('event_field_values').select('*').in('event_id', eventIds),
        sb.from('event_field_members').select('*').in('event_id', eventIds),
        sb.from('event_attachments').select('id, event_id, file_path, file_name').in('event_id', eventIds),
      ])
      setFieldValues((vals || []) as ValorCampo[])
      setFieldMembers((mems || []) as MembroDoCampo[])
      setAttachments((atts || []) as Attachment[])

      const memberIds = [...new Set(((mems || []) as MembroDoCampo[]).map(m => m.member_id))]
      if (memberIds.length) {
        const { data: memData } = await sb.from('members').select('id, full_name').in('id', memberIds)
        const map: Record<string, string> = {}
        ;(memData || []).forEach(m => { map[m.id] = m.full_name })
        setMemberNames(map)
      } else setMemberNames({})
    } else {
      setFieldValues([]); setFieldMembers([]); setAttachments([]); setMemberNames({})
    }
    setLoading(false)
  }

  useEffect(() => { if (churchId) load(churchId) }, [churchId, from, to])

  const derivados = useMemo(
    () => derivarEventos(eventTypes, { events, allFields, fieldValues, fieldMembers, attachments, memberNames }, ataSearch),
    [eventTypes, events, allFields, fieldValues, fieldMembers, attachments, memberNames, ataSearch],
  )

  return { loading, events, derivados }
}
