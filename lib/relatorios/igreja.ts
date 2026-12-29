import { exportPhone } from '@/lib/members-gestao'
import { estimateChildrenCount } from '@/lib/criancas'
import type { ReportBlock } from '@/lib/report-export'

export type Member = {
  id: string; full_name: string; is_active: boolean; neighborhood: string | null; birth_date: string | null
  phone: string | null; wants_to_serve_other_ministry: string | null; submitted_at: string | null
  accepts_communication: boolean | null; wants_to_host_group: string | null; spouse_name: string | null; children_info: string | null
}
export type Ministry = { id: string; name: string; is_active: boolean }
export type MinistryMember = { ministry_id: string; member_id: string; is_active: boolean; role: string }
export type SmallGroup = { id: string; name: string; is_active: boolean; address: string | null }
export type GroupMember = { small_group_id: string; member_id: string; role: string }
export type EventType = { id: string; name: string }

export type PeriodoCrescimento = '6m' | '12m' | 'year'

export const MONTHS = ['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro']

export function normalizeName(s: string): string {
  return s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z\s]/g, '').trim().replace(/\s+/g, ' ')
}

export function namesToBlock(title: string, header: string, names: string[]): ReportBlock {
  return {
    title,
    columns: [{ key: 'v', label: header }],
    rows: [...names].sort((a, b) => a.localeCompare(b)).map(v => ({ v })),
  }
}

export type BaseIgreja = {
  members: Member[]; ministries: Ministry[]; ministryMembers: MinistryMember[]
  smallGroups: SmallGroup[]; groupMembers: GroupMember[]
}

// Tudo o que as abas Membros, Ministérios e 2ou+ mostram, calculado a partir dos dados carregados.
// `hoje` entra como parâmetro para o cálculo não depender do relógio.
export function derivarIgreja({ members, ministries, ministryMembers, smallGroups, groupMembers }: BaseIgreja, birthMonth: number, growthPeriod: PeriodoCrescimento, now: Date) {
  const activeMembers = members.filter(m => m.is_active)
  const inactiveCount = members.length - activeMembers.length

  const birthdays = activeMembers
    .filter(m => {
      if (!m.birth_date) return false
      const month = parseInt(m.birth_date.slice(5, 7), 10)
      return month === birthMonth
    })
    .map(m => ({ ...m, phone: exportPhone(m), day: parseInt(m.birth_date!.slice(8, 10), 10) }))
    .sort((a, b) => a.day - b.day)

  const bairroDist = (() => {
    const map: Record<string, number> = {}
    activeMembers.forEach(m => {
      const b = m.neighborhood?.trim() || 'Não informado'
      map[b] = (map[b] || 0) + 1
    })
    return Object.entries(map).sort(([, a], [, b]) => b - a).map(([name, value]) => ({ name, value }))
  })()

  const activeMinistryMemberIds = new Set(ministryMembers.map(m => m.member_id))
  const activeGroupMemberIds = new Set(groupMembers.map(m => m.member_id))

  const membersWithoutMinistry = activeMembers.filter(m => !activeMinistryMemberIds.has(m.id)).map(m => ({ ...m, phone: exportPhone(m) }))
  const membersWithoutGroup = activeMembers.filter(m => !activeGroupMemberIds.has(m.id))

  const memberNameById: Record<string, string> = {}
  members.forEach(m => { memberNameById[m.id] = m.full_name })
  const memberById: Record<string, Member> = {}
  members.forEach(m => { memberById[m.id] = m })

  const ministryCounts = ministries
    .filter(m => m.is_active)
    .map(m => {
      const memberIds = [...new Set(ministryMembers.filter(mm => mm.ministry_id === m.id).map(mm => mm.member_id))]
      const rows = memberIds
        .map(id => ({ id, name: memberNameById[id] || id, phone: exportPhone(memberById[id]) }))
        .sort((a, b) => a.name.localeCompare(b.name))
      return { id: m.id, name: m.name, value: memberIds.length, rows }
    })
    .filter(m => m.value > 0)
    .sort((a, b) => b.value - a.value)

  const ministriesEmpty = (() => {
    const withMembers = new Set(ministryMembers.map(m => m.ministry_id))
    return ministries.filter(m => m.is_active && !withMembers.has(m.id))
  })()

  const activeGroups = smallGroups.filter(g => g.is_active)
  const groupCounts = activeGroups.map(g => {
    const memberIds = [...new Set(groupMembers.filter(gm => gm.small_group_id === g.id).map(gm => gm.member_id))]
    const rows = memberIds
      .map(id => ({ id, name: memberNameById[id] || id, phone: exportPhone(memberById[id]) }))
      .sort((a, b) => a.name.localeCompare(b.name))
    return { id: g.id, name: g.name, count: memberIds.length, rows }
  }).sort((a, b) => b.count - a.count)

  // Crescimento de membros por período
  const growthData = (() => {
    const months = growthPeriod === '6m' ? 6 : 12
    const buckets: { key: string; label: string; value: number }[] = []
    if (growthPeriod === 'year') {
      const year = now.getFullYear()
      for (let m = 0; m < 12; m++) buckets.push({ key: `${year}-${String(m + 1).padStart(2, '0')}`, label: MONTHS[m].slice(0, 3), value: 0 })
    } else {
      for (let i = months - 1; i >= 0; i--) {
        const d = new Date(now.getFullYear(), now.getMonth() - i, 1)
        buckets.push({ key: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`, label: `${MONTHS[d.getMonth()].slice(0, 3)}/${String(d.getFullYear()).slice(2)}`, value: 0 })
      }
    }
    const byKey: Record<string, number> = {}
    buckets.forEach(b => { byKey[b.key] = 0 })
    members.forEach(m => {
      if (!m.submitted_at) return
      const key = m.submitted_at.slice(0, 7)
      if (key in byKey) byKey[key]++
    })
    return buckets.map(b => ({ name: b.label, value: byKey[b.key] }))
  })()

  // Dupla ausência (sem ministério E sem 2ou+)
  const duplaAusencia = activeMembers.filter(m => !activeMinistryMemberIds.has(m.id) && !activeGroupMemberIds.has(m.id))

  // Ministérios e grupos sem líder
  const ministriesSemLider = (() => {
    const comLider = new Set(ministryMembers.filter(mm => mm.role === 'lider').map(mm => mm.ministry_id))
    return ministries.filter(m => m.is_active && !comLider.has(m.id))
  })()
  const groupsSemLider = (() => {
    const comLider = new Set(groupMembers.filter(gm => gm.role === 'leader').map(gm => gm.small_group_id))
    return activeGroups.filter(g => !comLider.has(g.id))
  })()

  // Faixa etária
  const faixaEtaria = (() => {
    const ranges: { label: string; min: number; max: number }[] = [
      { label: '0-12', min: 0, max: 12 }, { label: '13-17', min: 13, max: 17 },
      { label: '18-25', min: 18, max: 25 }, { label: '26-40', min: 26, max: 40 },
      { label: '41-60', min: 41, max: 60 }, { label: '60+', min: 61, max: 999 },
    ]
    const counts = ranges.map(r => ({ name: r.label, value: 0, min: r.min, max: r.max }))
    let semData = 0
    const today = now
    activeMembers.forEach(m => {
      if (!m.birth_date) { semData++; return }
      const bd = new Date(m.birth_date + 'T12:00:00')
      let age = today.getFullYear() - bd.getFullYear()
      const hasHadBirthday = (today.getMonth() > bd.getMonth()) || (today.getMonth() === bd.getMonth() && today.getDate() >= bd.getDate())
      if (!hasHadBirthday) age--
      const bucket = counts.find(c => age >= c.min && age <= c.max)
      if (bucket) bucket.value++
    })
    return { data: counts.map(({ name, value }) => ({ name, value })), semData }
  })()

  // Aceita comunicação
  const comunicacaoStats = (() => {
    const aceita = activeMembers.filter(m => m.accepts_communication === true).length
    const naoAceita = activeMembers.filter(m => m.accepts_communication === false).length
    const semInfo = activeMembers.length - aceita - naoAceita
    return { aceita, naoAceita, semInfo, total: activeMembers.length }
  })()

  // Potencial de liderança — quer anfitriar 2ou+ mas não é líder de nenhum grupo hoje
  const groupLeaderIds = new Set(groupMembers.filter(gm => gm.role === 'leader').map(gm => gm.member_id))
  const potencialLideranca = activeMembers.filter(m => m.wants_to_host_group === 'Sim' && !groupLeaderIds.has(m.id))

  // Casais cadastrados — correspondência aproximada por nome (texto livre), sujeita a falso positivo/negativo
  const casaisPares = (() => {
    const byNorm: Record<string, Member[]> = {}
    activeMembers.forEach(m => { const k = normalizeName(m.full_name); (byNorm[k] ||= []).push(m) })
    const pairs: { a: string; b: string }[] = []
    const seen = new Set<string>()
    activeMembers.forEach(m => {
      if (!m.spouse_name?.trim()) return
      const spouse = (byNorm[normalizeName(m.spouse_name)] || []).find(x => x.id !== m.id)
      if (!spouse) return
      const pairKey = [m.id, spouse.id].sort().join('|')
      if (seen.has(pairKey)) return
      seen.add(pairKey)
      pairs.push({ a: m.full_name, b: spouse.full_name })
    })
    return pairs
  })()
  const casaisComSpouseInfo = activeMembers.filter(m => m.spouse_name?.trim()).length
  const casaisSoUmLado = casaisComSpouseInfo - casaisPares.length * 2

  // Crianças por família — estimativa a partir de texto livre (children_info), não é contagem exata
  const criancasPorFamilia = (() => {
    const rows = activeMembers
      .filter(m => m.children_info?.trim())
      .map(m => ({ name: m.full_name, info: m.children_info!, estimate: estimateChildrenCount(m.children_info!, m.full_name) }))
    const total = rows.reduce((s, r) => s + r.estimate, 0)
    return { rows, total }
  })()

  // Densidade por bairro vs cobertura de 2ou+ (comparação de texto, aproximada)
  const bairroCobertura = bairroDist.map(b => {
    const bairroNorm = normalizeName(b.name)
    const temGrupo = bairroNorm !== 'nao informado' && activeGroups.some(g => {
      const addr = normalizeName(g.address || '')
      return !!addr && (addr.includes(bairroNorm) || bairroNorm.includes(addr))
    })
    return { bairro: b.name, membros: b.value, temGrupo }
  })

  return {
    activeMembers, inactiveCount, birthdays, bairroDist, membersWithoutMinistry, membersWithoutGroup,
    ministryCounts, ministriesEmpty, activeGroups, groupCounts, growthData, duplaAusencia,
    ministriesSemLider, groupsSemLider, faixaEtaria, comunicacaoStats, potencialLideranca,
    casaisPares, casaisSoUmLado, criancasPorFamilia, bairroCobertura,
  }
}
export type DerivadosIgreja = ReturnType<typeof derivarIgreja>
