import { useEffect, useMemo, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import {
  derivarIgreja,
  type EventType, type GroupMember, type Member, type Ministry, type MinistryMember, type PeriodoCrescimento, type SmallGroup,
} from '@/lib/relatorios/igreja'

// Dados do relatório da Igreja (membros, ministérios, 2ou+ e tipos de evento) da igreja logada, mais o que
// as abas calculam deles. O mês de aniversário e o período do crescimento ficam aqui para sobreviverem à troca de aba.
export function useIgrejaBase(churchId: string | undefined) {
  const [members, setMembers] = useState<Member[]>([])
  const [ministries, setMinistries] = useState<Ministry[]>([])
  const [ministryMembers, setMinistryMembers] = useState<MinistryMember[]>([])
  const [smallGroups, setSmallGroups] = useState<SmallGroup[]>([])
  const [groupMembers, setGroupMembers] = useState<GroupMember[]>([])
  const [eventTypes, setEventTypes] = useState<EventType[]>([])
  const [loading, setLoading] = useState(true)

  const [birthMonth, setBirthMonth] = useState(new Date().getMonth() + 1)
  const [growthPeriod, setGrowthPeriod] = useState<PeriodoCrescimento>('6m')

  async function loadBase(church_id: string) {
    setLoading(true)
    const sb = createClient()
    const [
      { data: mem }, { data: mins },
      { data: groups }, { data: types },
    ] = await Promise.all([
      sb.from('members').select('id, full_name, is_active, neighborhood, birth_date, phone, wants_to_serve_other_ministry, submitted_at, accepts_communication, wants_to_host_group, spouse_name, children_info').eq('church_id', church_id),
      sb.from('ministries').select('id, name, is_active').eq('church_id', church_id),
      sb.from('small_groups').select('id, name, is_active, address').eq('church_id', church_id),
      sb.from('event_types').select('id, name').eq('church_id', church_id),
    ])
    // Vínculos só dos ministérios e grupos desta igreja (a RLS devolve as duas igrejas a quem tem dois vínculos)
    const minIds = (mins || []).map(m => m.id)
    const grpIds = (groups || []).map(g => g.id)
    const [{ data: minMem }, { data: grpMem }] = await Promise.all([
      minIds.length ? sb.from('ministry_members').select('ministry_id, member_id, is_active, role').in('ministry_id', minIds) : Promise.resolve({ data: [] }),
      grpIds.length ? sb.from('small_group_members').select('small_group_id, member_id, role').in('small_group_id', grpIds) : Promise.resolve({ data: [] }),
    ])
    setMembers((mem || []) as Member[])
    setMinistries((mins || []) as Ministry[])
    setMinistryMembers(((minMem || []) as MinistryMember[]).filter(m => m.is_active))
    setSmallGroups((groups || []) as SmallGroup[])
    setGroupMembers((grpMem || []) as GroupMember[])
    setEventTypes((types || []) as EventType[])

    setLoading(false)
  }

  useEffect(() => { if (churchId) loadBase(churchId) }, [churchId])

  const derivados = useMemo(
    () => derivarIgreja({ members, ministries, ministryMembers, smallGroups, groupMembers }, birthMonth, growthPeriod, new Date()),
    [members, ministries, ministryMembers, smallGroups, groupMembers, birthMonth, growthPeriod],
  )

  return { loading, eventTypes, ministries, derivados, birthMonth, setBirthMonth, growthPeriod, setGrowthPeriod }
}
