'use client'
import { exportPhone } from '@/lib/members-gestao'
import { useEffect, useState, useMemo, useRef } from 'react'
import { createClient } from '@/lib/supabase/client'
import { useProfile } from '@/hooks/useProfile'
import dynamic from 'next/dynamic'
import { BlockExport } from './BlockExport'
import Card from '@/components/ui/Card'
import Button from '@/components/ui/Button'
import Icon, { type IconName } from '@/components/ui/Icon'
import { exportBlocksToExcel, exportBlocksToPDF, todayStamp, type ReportBlock } from '@/lib/report-export'
const RelatoriosBarChart = dynamic(() => import('@/components/charts/RelatoriosBarChart'), { ssr: false })
const IgrejaTrendLineChart = dynamic(() => import('@/components/charts/IgrejaTrendLineChart'), { ssr: false })
import { estimateChildrenCount } from '@/lib/criancas'
import { buildCultoRows, resumoCultos } from '@/lib/cultos-relatorio'
import { abrirAnexo } from '@/lib/anexos-evento'

type Tab = 'membros' | 'ministerios' | 'grupos' | 'eventos'
const TABS: { id: Tab; label: string; icon: IconName }[] = [
  { id: 'membros',     label: 'Membros',     icon: 'members' },
  { id: 'ministerios', label: 'Ministérios', icon: 'church' },
  { id: 'grupos',      label: '2ou+',        icon: 'groups' },
  { id: 'eventos',     label: 'Eventos',     icon: 'calendar' },
]

type Member = {
  id: string; full_name: string; is_active: boolean; neighborhood: string | null; birth_date: string | null
  phone: string | null; wants_to_serve_other_ministry: string | null; submitted_at: string | null
  accepts_communication: boolean | null; wants_to_host_group: string | null; spouse_name: string | null; children_info: string | null
}
type Ministry = { id: string; name: string; is_active: boolean }
type MinistryMember = { ministry_id: string; member_id: string; is_active: boolean; role: string }
type SmallGroup = { id: string; name: string; is_active: boolean; address: string | null }
type GroupMember = { small_group_id: string; member_id: string; role: string }
type EventType = { id: string; name: string }
type EventTypeField = { id: string; event_type_id: string; field_key: string; label: string; field_type: string }
type EventRow = { id: string; name: string; event_date: string | null; event_time: string | null; event_type_id: string | null }
type Attachment = { id: string; event_id: string; file_path: string; file_name: string }

const MONTHS = ['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro']

const miniTable: React.CSSProperties = { width: '100%', borderCollapse: 'collapse' }
const nameFoneTable: React.CSSProperties = { ...miniTable, tableLayout: 'fixed' }
const thStyle: React.CSSProperties = { padding: 'var(--space-2) var(--space-3)', textAlign: 'left', fontSize: 'var(--fs-caption)', color: 'var(--text-3)', fontWeight: 'var(--fw-bold)', textTransform: 'uppercase', letterSpacing: '0.05em', borderBottom: '1px solid var(--border)' }
const tdStyle: React.CSSProperties = { padding: 'var(--space-2) var(--space-3)', fontSize: 'var(--fs-body)', color: 'var(--text-1)', borderBottom: '1px solid var(--border)' }

function Notice({ children }: { children: React.ReactNode }) {
  return <div className="ui-alert ui-alert-info" style={{ marginBottom: 0 }}>{children}</div>
}

function NameListTable({ header, names }: { header: string; names: string[] }) {
  return (
    <table style={miniTable}>
      <thead><tr><th style={thStyle}>{header}</th></tr></thead>
      <tbody>
        {[...names].sort((a, b) => a.localeCompare(b)).map((name, i) => <tr key={i}><td style={tdStyle}>{name}</td></tr>)}
      </tbody>
    </table>
  )
}

function namesToBlock(title: string, header: string, names: string[]): ReportBlock {
  return {
    title,
    columns: [{ key: 'v', label: header }],
    rows: [...names].sort((a, b) => a.localeCompare(b)).map(v => ({ v })),
  }
}

function normalizeName(s: string): string {
  return s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z\s]/g, '').trim().replace(/\s+/g, ' ')
}

function PanelHead({ title, count, getBlock, churchName, period, extra }: {
  title: string; count?: number
  getBlock: () => ReportBlock; churchName: string; period?: string
  extra?: React.ReactNode
}) {
  return (
    <div className="ui-panel-head">
      <span className="ui-panel-title">{title}{count !== undefined ? ` (${count})` : ''}</span>
      <div className="ui-toolbar">
        {extra}
        <BlockExport getBlock={getBlock} churchName={churchName} period={period}/>
      </div>
    </div>
  )
}

function ExportAllButton({ label, getBlocks, filename, churchName, period }: {
  label: string; getBlocks: () => ReportBlock[]; filename: string; churchName: string; period?: string
}) {
  async function onExcel() { await exportBlocksToExcel(getBlocks(), `${filename}-${todayStamp()}.xlsx`) }
  async function onPDF() { await exportBlocksToPDF(getBlocks(), { filename: `${filename}-${todayStamp()}.pdf`, reportTitle: label, churchName, period }) }
  return (
    <div className="ui-toolbar">
      <Button size="sm" icon="excel" onClick={onExcel}>Exportar Excel</Button>
      <Button size="sm" icon="pdf" onClick={onPDF}>Exportar PDF</Button>
    </div>
  )
}

export default function IgrejaReports() {
  const { profile } = useProfile()
  const churchName = (profile as any)?.church?.name || 'Igreja'
  const [tab, setTab] = useState<Tab>('membros')

  const [members, setMembers] = useState<Member[]>([])
  const [ministries, setMinistries] = useState<Ministry[]>([])
  const [ministryMembers, setMinistryMembers] = useState<MinistryMember[]>([])
  const [smallGroups, setSmallGroups] = useState<SmallGroup[]>([])
  const [groupMembers, setGroupMembers] = useState<GroupMember[]>([])
  const [eventTypes, setEventTypes] = useState<EventType[]>([])
  const [loading, setLoading] = useState(true)

  const [birthMonth, setBirthMonth] = useState(new Date().getMonth() + 1)
  const [growthPeriod, setGrowthPeriod] = useState<'6m' | '12m' | 'year'>('6m')
  const growthChartRef = useRef<HTMLDivElement>(null)
  const faixaChartRef = useRef<HTMLDivElement>(null)

  useEffect(() => { if (profile?.church_id) loadBase() }, [profile?.church_id])

  async function loadBase() {
    setLoading(true)
    const sb = createClient()
    const [
      { data: mem }, { data: mins },
      { data: groups }, { data: types },
    ] = await Promise.all([
      sb.from('members').select('id, full_name, is_active, neighborhood, birth_date, phone, wants_to_serve_other_ministry, submitted_at, accepts_communication, wants_to_host_group, spouse_name, children_info').eq('church_id', profile!.church_id),
      sb.from('ministries').select('id, name, is_active').eq('church_id', profile!.church_id),
      sb.from('small_groups').select('id, name, is_active, address').eq('church_id', profile!.church_id),
      sb.from('event_types').select('id, name').eq('church_id', profile!.church_id),
    ])
    // Vínculos só dos ministérios e grupos desta igreja (a RLS devolve as duas igrejas a quem tem dois vínculos)
    const minIds = (mins || []).map((m: any) => m.id)
    const grpIds = (groups || []).map((g: any) => g.id)
    const [{ data: minMem }, { data: grpMem }] = await Promise.all([
      minIds.length ? sb.from('ministry_members').select('ministry_id, member_id, is_active, role').in('ministry_id', minIds) : Promise.resolve({ data: [] as any[] }),
      grpIds.length ? sb.from('small_group_members').select('small_group_id, member_id, role').in('small_group_id', grpIds) : Promise.resolve({ data: [] as any[] }),
    ])
    setMembers(mem || [])
    setMinistries(mins || [])
    setMinistryMembers((minMem || []).filter((m: any) => m.is_active))
    setSmallGroups(groups || [])
    setGroupMembers(grpMem || [])
    setEventTypes(types || [])

    setLoading(false)
  }

  const activeMembers = useMemo(() => members.filter(m => m.is_active), [members])
  const inactiveCount = members.length - activeMembers.length

  const birthdays = useMemo(() => {
    return activeMembers
      .filter(m => {
        if (!m.birth_date) return false
        const month = parseInt(m.birth_date.slice(5, 7), 10)
        return month === birthMonth
      })
      .map(m => ({ ...m, phone: exportPhone(m), day: parseInt(m.birth_date!.slice(8, 10), 10) }))
      .sort((a, b) => a.day - b.day)
  }, [activeMembers, birthMonth])

  const bairroDist = useMemo(() => {
    const map: Record<string, number> = {}
    activeMembers.forEach(m => {
      const b = m.neighborhood?.trim() || 'Não informado'
      map[b] = (map[b] || 0) + 1
    })
    return Object.entries(map).sort(([, a], [, b]) => b - a).map(([name, value]) => ({ name, value }))
  }, [activeMembers])

  const activeMinistryMemberIds = useMemo(() => new Set(ministryMembers.map(m => m.member_id)), [ministryMembers])
  const activeGroupMemberIds = useMemo(() => new Set(groupMembers.map(m => m.member_id)), [groupMembers])

  const membersWithoutMinistry = useMemo(() => activeMembers.filter(m => !activeMinistryMemberIds.has(m.id)).map(m => ({ ...m, phone: exportPhone(m) })), [activeMembers, activeMinistryMemberIds])
  const membersWithoutGroup    = useMemo(() => activeMembers.filter(m => !activeGroupMemberIds.has(m.id)), [activeMembers, activeGroupMemberIds])

  const memberNameById = useMemo(() => {
    const map: Record<string, string> = {}
    members.forEach(m => { map[m.id] = m.full_name })
    return map
  }, [members])

  const memberById = useMemo(() => {
    const map: Record<string, Member> = {}
    members.forEach(m => { map[m.id] = m })
    return map
  }, [members])

  const ministryCounts = useMemo(() => {
    return ministries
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
  }, [ministries, ministryMembers, memberNameById, memberById])

  const ministriesEmpty = useMemo(() => {
    const withMembers = new Set(ministryMembers.map(m => m.ministry_id))
    return ministries.filter(m => m.is_active && !withMembers.has(m.id))
  }, [ministries, ministryMembers])

  const activeGroups = useMemo(() => smallGroups.filter(g => g.is_active), [smallGroups])
  const groupCounts = useMemo(() => {
    return activeGroups.map(g => {
      const memberIds = [...new Set(groupMembers.filter(gm => gm.small_group_id === g.id).map(gm => gm.member_id))]
      const rows = memberIds
        .map(id => ({ id, name: memberNameById[id] || id, phone: memberById[id]?.phone || null }))
        .sort((a, b) => a.name.localeCompare(b.name))
      return { id: g.id, name: g.name, count: memberIds.length, rows }
    }).sort((a, b) => b.count - a.count)
  }, [activeGroups, groupMembers, memberNameById, memberById])

  // F: crescimento de membros por período
  const growthData = useMemo(() => {
    const months = growthPeriod === '6m' ? 6 : 12
    const now = new Date()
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
  }, [members, growthPeriod])

  // F: dupla ausência (sem ministério E sem 2ou+)
  const duplaAusencia = useMemo(
    () => activeMembers.filter(m => !activeMinistryMemberIds.has(m.id) && !activeGroupMemberIds.has(m.id)),
    [activeMembers, activeMinistryMemberIds, activeGroupMemberIds]
  )

  // F: ministérios e grupos sem líder
  const ministriesSemLider = useMemo(() => {
    const comLider = new Set(ministryMembers.filter(mm => mm.role === 'lider').map(mm => mm.ministry_id))
    return ministries.filter(m => m.is_active && !comLider.has(m.id))
  }, [ministries, ministryMembers])

  const groupsSemLider = useMemo(() => {
    const comLider = new Set(groupMembers.filter(gm => gm.role === 'leader').map(gm => gm.small_group_id))
    return activeGroups.filter(g => !comLider.has(g.id))
  }, [activeGroups, groupMembers])

  // F: faixa etária
  const faixaEtaria = useMemo(() => {
    const ranges: { label: string; min: number; max: number }[] = [
      { label: '0-12', min: 0, max: 12 }, { label: '13-17', min: 13, max: 17 },
      { label: '18-25', min: 18, max: 25 }, { label: '26-40', min: 26, max: 40 },
      { label: '41-60', min: 41, max: 60 }, { label: '60+', min: 61, max: 999 },
    ]
    const counts = ranges.map(r => ({ name: r.label, value: 0, min: r.min, max: r.max }))
    let semData = 0
    const today = new Date()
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
  }, [activeMembers])

  // G1: aceita comunicação
  const comunicacaoStats = useMemo(() => {
    const aceita = activeMembers.filter(m => m.accepts_communication === true).length
    const naoAceita = activeMembers.filter(m => m.accepts_communication === false).length
    const semInfo = activeMembers.length - aceita - naoAceita
    return { aceita, naoAceita, semInfo, total: activeMembers.length }
  }, [activeMembers])

  // G2: potencial de liderança — quer anfitriar 2ou+ mas não é líder de nenhum grupo hoje
  const groupLeaderIds = useMemo(() => new Set(groupMembers.filter(gm => gm.role === 'leader').map(gm => gm.member_id)), [groupMembers])
  const potencialLideranca = useMemo(
    () => activeMembers.filter(m => m.wants_to_host_group === 'Sim' && !groupLeaderIds.has(m.id)),
    [activeMembers, groupLeaderIds]
  )

  // G3: casais cadastrados — correspondência aproximada por nome (texto livre), sujeita a falso positivo/negativo
  const casaisPares = useMemo(() => {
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
  }, [activeMembers])
  const casaisComSpouseInfo = useMemo(() => activeMembers.filter(m => m.spouse_name?.trim()).length, [activeMembers])
  const casaisSoUmLado = casaisComSpouseInfo - casaisPares.length * 2

  // G4: crianças por família — estimativa a partir de texto livre (children_info), não é contagem exata
  const criancasPorFamilia = useMemo(() => {
    const rows = activeMembers
      .filter(m => m.children_info?.trim())
      .map(m => ({ name: m.full_name, info: m.children_info!, estimate: estimateChildrenCount(m.children_info!, m.full_name) }))
    const total = rows.reduce((s, r) => s + r.estimate, 0)
    return { rows, total }
  }, [activeMembers])

  // G6: densidade por bairro vs cobertura de 2ou+ (comparação de texto, aproximada)
  const bairroCobertura = useMemo(() => {
    return bairroDist.map(b => {
      const bairroNorm = normalizeName(b.name)
      const temGrupo = bairroNorm !== 'nao informado' && activeGroups.some(g => {
        const addr = normalizeName(g.address || '')
        return !!addr && (addr.includes(bairroNorm) || bairroNorm.includes(addr))
      })
      return { bairro: b.name, membros: b.value, temGrupo }
    })
  }, [bairroDist, activeGroups])

  if (loading) {
    return <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>{[1,2,3].map(i => <div key={i} className="skeleton" style={{ height: '48px', borderRadius: '8px' }}/>)}</div>
  }

  return (
    <div>
      <div className="ui-tabs report-tabs" role="tablist">
        {TABS.map(t => (
          <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} className="ui-tab" onClick={() => setTab(t.id)}>
            <Icon name={t.icon} size={14} />{t.label}
          </button>
        ))}
      </div>

      {tab === 'membros' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
            <Card style={{ flex: 1, minWidth: '160px' }}>
              <div className="ui-stat-label">Membros ativos</div>
              <div className="ui-stat-value" style={{ color: 'var(--ok)' }}>{activeMembers.length}</div>
            </Card>
            <Card style={{ flex: 1, minWidth: '160px' }}>
              <div className="ui-stat-label">Membros inativos</div>
              <div className="ui-stat-value" style={{ color: 'var(--text-3)' }}>{inactiveCount}</div>
            </Card>
          </div>

          <Notice>Lista completa de membros disponível em <a href="/membros" style={{ color: 'var(--brand-light)' }}>Membros</a>.</Notice>

          <Card>
            <PanelHead
              title={`Aniversariantes de ${MONTHS[birthMonth - 1]}`}
              churchName={churchName}
              extra={
                <select value={birthMonth} onChange={e => setBirthMonth(parseInt(e.target.value))}>
                  {MONTHS.map((m, i) => <option key={i} value={i + 1}>{m}</option>)}
                </select>
              }
              getBlock={() => ({
                title: `Aniversariantes de ${MONTHS[birthMonth - 1]}`,
                columns: [{ key: 'day', label: 'Dia' }, { key: 'full_name', label: 'Nome' }, { key: 'phone', label: 'Telefone' }],
                rows: birthdays.map(m => ({ day: m.day, full_name: m.full_name, phone: m.phone || '—' })),
              })}
            />
            {birthdays.length === 0 ? <Notice>Nenhum aniversariante em {MONTHS[birthMonth - 1]}.</Notice> : (
              <table style={miniTable}>
                <thead><tr><th style={thStyle}>Dia</th><th style={thStyle}>Nome</th><th style={thStyle}>Telefone</th></tr></thead>
                <tbody>{birthdays.map(m => <tr key={m.id}><td style={tdStyle}>{m.day}</td><td style={tdStyle}>{m.full_name}</td><td style={tdStyle}>{m.phone || '—'}</td></tr>)}</tbody>
              </table>
            )}
          </Card>

          <Card>
            <PanelHead
              title="Distribuição por bairro"
              count={bairroDist.length}
              churchName={churchName}
              getBlock={() => ({
                title: 'Distribuição por bairro',
                columns: [{ key: 'name', label: 'Bairro' }, { key: 'value', label: 'Membros' }, { key: 'pct', label: '%' }],
                rows: bairroDist.map(b => ({ name: b.name, value: b.value, pct: (activeMembers.length ? ((b.value / activeMembers.length) * 100).toFixed(0) : 0) + '%' })),
              })}
            />
            {bairroDist.length === 0 ? <Notice>Sem dados.</Notice> : (
              <table style={miniTable}>
                <thead><tr><th style={thStyle}>Bairro</th><th style={thStyle}>Membros</th><th style={thStyle}>%</th></tr></thead>
                <tbody>
                  {bairroDist.map(b => (
                    <tr key={b.name}>
                      <td style={tdStyle}>{b.name}</td>
                      <td style={tdStyle}>{b.value}</td>
                      <td style={tdStyle}>{activeMembers.length ? ((b.value / activeMembers.length) * 100).toFixed(0) : 0}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Card>

          <Card>
            <PanelHead title="Membros sem ministério" count={membersWithoutMinistry.length} churchName={churchName}
              getBlock={() => namesToBlock('Membros sem ministério', 'Nome', membersWithoutMinistry.map(m => m.full_name))} />
            {membersWithoutMinistry.length === 0 ? <Notice>Todos os membros ativos estão em algum ministério.</Notice> : (
              <NameListTable header="Nome" names={membersWithoutMinistry.map(m => m.full_name)} />
            )}
          </Card>

          <Card>
            <PanelHead title="Membros sem 2ou+" count={membersWithoutGroup.length} churchName={churchName}
              getBlock={() => namesToBlock('Membros sem 2ou+', 'Nome', membersWithoutGroup.map(m => m.full_name))} />
            {membersWithoutGroup.length === 0 ? <Notice>Todos os membros ativos estão em algum 2ou+.</Notice> : (
              <NameListTable header="Nome" names={membersWithoutGroup.map(m => m.full_name)} />
            )}
          </Card>

          <Card>
            <PanelHead title="Dupla ausência — sem ministério e sem 2ou+" count={duplaAusencia.length} churchName={churchName}
              getBlock={() => namesToBlock('Dupla ausência', 'Nome', duplaAusencia.map(m => m.full_name))} />
            {duplaAusencia.length === 0 ? <Notice>Nenhum membro ativo está ausente das duas frentes ao mesmo tempo.</Notice> : (
              <NameListTable header="Nome" names={duplaAusencia.map(m => m.full_name)} />
            )}
          </Card>

          <Card>
            <PanelHead
              title="Crescimento — novos membros por período"
              churchName={churchName}
              period={growthPeriod === '6m' ? 'Últimos 6 meses' : growthPeriod === '12m' ? 'Últimos 12 meses' : 'Este ano'}
              extra={
                <select value={growthPeriod} onChange={e => setGrowthPeriod(e.target.value as any)}>
                  <option value="6m">Últimos 6 meses</option>
                  <option value="12m">Últimos 12 meses</option>
                  <option value="year">Este ano</option>
                </select>
              }
              getBlock={() => ({
                title: 'Crescimento — novos membros por período',
                columns: [{ key: 'name', label: 'Mês' }, { key: 'value', label: 'Novos membros' }],
                rows: growthData,
                chartElement: growthChartRef.current,
              })}
            />
            {growthData.every(g => g.value === 0) ? <Notice>Sem dados de cadastro (submitted_at) no período.</Notice> : (
              <div ref={growthChartRef} style={{ height: 240 }}>
                <RelatoriosBarChart data={growthData} layout="horizontal" barSize={24}/>
              </div>
            )}
          </Card>

          <Card>
            <PanelHead
              title={`Distribuição por faixa etária${faixaEtaria.semData > 0 ? ` (${faixaEtaria.semData} sem data de nascimento informada)` : ''}`}
              churchName={churchName}
              getBlock={() => ({
                title: 'Distribuição por faixa etária',
                columns: [{ key: 'name', label: 'Faixa' }, { key: 'value', label: 'Membros' }],
                rows: faixaEtaria.data,
                summary: [{ name: 'Sem data de nascimento', value: faixaEtaria.semData }],
                chartElement: faixaChartRef.current,
              })}
            />
            <div ref={faixaChartRef} style={{ height: 220 }}>
              <RelatoriosBarChart data={faixaEtaria.data} layout="horizontal" barSize={28}/>
            </div>
          </Card>

          <Card>
            <PanelHead
              title="Aceita comunicação"
              churchName={churchName}
              getBlock={() => ({
                title: 'Aceita comunicação',
                columns: [{ key: 'name', label: 'Indicador' }, { key: 'value', label: 'Membros' }, { key: 'pct', label: '%' }],
                rows: [
                  { name: 'Aceita', value: comunicacaoStats.aceita, pct: comunicacaoStats.total ? ((comunicacaoStats.aceita / comunicacaoStats.total) * 100).toFixed(0) + '%' : '—' },
                  { name: 'Não aceita', value: comunicacaoStats.naoAceita, pct: comunicacaoStats.total ? ((comunicacaoStats.naoAceita / comunicacaoStats.total) * 100).toFixed(0) + '%' : '—' },
                  { name: 'Sem informação', value: comunicacaoStats.semInfo, pct: comunicacaoStats.total ? ((comunicacaoStats.semInfo / comunicacaoStats.total) * 100).toFixed(0) + '%' : '—' },
                ],
              })}
            />
            <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
              <div style={{ flex: 1, minWidth: '140px' }}>
                <div style={{ fontSize: '12px', color: 'var(--text-3)' }}>Aceita</div>
                <div style={{ fontSize: '24px', fontWeight: '700', color: 'var(--ok)' }}>{comunicacaoStats.aceita}{comunicacaoStats.total ? ` (${((comunicacaoStats.aceita / comunicacaoStats.total) * 100).toFixed(0)}%)` : ''}</div>
              </div>
              <div style={{ flex: 1, minWidth: '140px' }}>
                <div style={{ fontSize: '12px', color: 'var(--text-3)' }}>Não aceita</div>
                <div style={{ fontSize: '24px', fontWeight: '700', color: 'var(--empty)' }}>{comunicacaoStats.naoAceita}{comunicacaoStats.total ? ` (${((comunicacaoStats.naoAceita / comunicacaoStats.total) * 100).toFixed(0)}%)` : ''}</div>
              </div>
              {comunicacaoStats.semInfo > 0 && (
                <div style={{ flex: 1, minWidth: '140px' }}>
                  <div style={{ fontSize: '12px', color: 'var(--text-3)' }}>Sem informação</div>
                  <div style={{ fontSize: '24px', fontWeight: '700', color: 'var(--text-3)' }}>{comunicacaoStats.semInfo}</div>
                </div>
              )}
            </div>
          </Card>

          <Card>
            <PanelHead
              title="Casais cadastrados (correspondência aproximada por nome)"
              count={casaisPares.length}
              churchName={churchName}
              getBlock={() => ({
                title: 'Casais cadastrados',
                columns: [{ key: 'a', label: 'Membro' }, { key: 'b', label: 'Cônjuge (membro)' }],
                rows: casaisPares,
                summary: [{ a: 'Só um lado cadastrado', b: String(casaisSoUmLado) }],
              })}
            />
            <Notice>Correspondência por texto livre (nome informado em "cônjuge") — pode haver falso positivo/negativo. Confira manualmente.</Notice>
            {casaisPares.length === 0 ? <Notice>Nenhum par encontrado.</Notice> : (
              <table style={{ ...miniTable, marginTop: '10px' }}>
                <thead><tr><th style={thStyle}>Membro</th><th style={thStyle}>Cônjuge (membro)</th></tr></thead>
                <tbody>{casaisPares.map((p, i) => <tr key={i}><td style={tdStyle}>{p.a}</td><td style={tdStyle}>{p.b}</td></tr>)}</tbody>
              </table>
            )}
            {casaisSoUmLado > 0 && <div style={{ fontSize: '12px', color: 'var(--text-3)', marginTop: '8px' }}>{casaisSoUmLado} membro(s) informaram cônjuge, mas o cônjuge não foi encontrado como membro cadastrado.</div>}
          </Card>

          <Card>
            <PanelHead
              title="Crianças por família (estimativa a partir de texto livre)"
              count={criancasPorFamilia.rows.length}
              churchName={churchName}
              getBlock={() => ({
                title: 'Crianças por família',
                columns: [{ key: 'name', label: 'Membro' }, { key: 'info', label: 'Informado' }, { key: 'estimate', label: 'Estimativa' }],
                rows: criancasPorFamilia.rows,
                summary: [{ name: 'Total estimado', estimate: criancasPorFamilia.total }],
              })}
            />
            <Notice>Estimativa baseada em texto livre (children_info) — não é contagem exata. Pode contar a mesma criança duas vezes quando ambos os cônjuges são membros e cada um lista o(s) filho(s) no próprio cadastro.</Notice>
            {criancasPorFamilia.rows.length === 0 ? <Notice>Nenhuma informação de crianças cadastrada.</Notice> : (
              <table style={{ ...miniTable, marginTop: '10px' }}>
                <thead><tr><th style={thStyle}>Membro</th><th style={thStyle}>Informado</th><th style={thStyle}>Estimativa</th></tr></thead>
                <tbody>{criancasPorFamilia.rows.map((r, i) => <tr key={i}><td style={tdStyle}>{r.name}</td><td style={tdStyle}>{r.info}</td><td style={tdStyle}>{r.estimate}</td></tr>)}</tbody>
              </table>
            )}
            <div style={{ fontSize: '12px', color: 'var(--text-3)', marginTop: '8px' }}>Total estimado: <strong style={{ color: 'var(--text-1)' }}>{criancasPorFamilia.total}</strong></div>
          </Card>

          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <ExportAllButton
              label="Relatório Igreja — Membros"
              churchName={churchName}
              filename="igreja-membros"
              getBlocks={() => [
                { title: 'Aniversariantes', columns: [{ key: 'day', label: 'Dia' }, { key: 'full_name', label: 'Nome' }, { key: 'phone', label: 'Telefone' }], rows: birthdays.map(m => ({ day: m.day, full_name: m.full_name, phone: m.phone || '—' })) },
                { title: 'Distribuição por bairro', columns: [{ key: 'name', label: 'Bairro' }, { key: 'value', label: 'Membros' }], rows: bairroDist },
                namesToBlock('Membros sem ministério', 'Nome', membersWithoutMinistry.map(m => m.full_name)),
                namesToBlock('Membros sem 2ou+', 'Nome', membersWithoutGroup.map(m => m.full_name)),
                namesToBlock('Dupla ausência', 'Nome', duplaAusencia.map(m => m.full_name)),
                { title: 'Crescimento', columns: [{ key: 'name', label: 'Mês' }, { key: 'value', label: 'Novos membros' }], rows: growthData, chartElement: growthChartRef.current },
                { title: 'Faixa etária', columns: [{ key: 'name', label: 'Faixa' }, { key: 'value', label: 'Membros' }], rows: faixaEtaria.data, chartElement: faixaChartRef.current },
                { title: 'Aceita comunicação', columns: [{ key: 'name', label: 'Indicador' }, { key: 'value', label: 'Membros' }], rows: [{ name: 'Aceita', value: comunicacaoStats.aceita }, { name: 'Não aceita', value: comunicacaoStats.naoAceita }, { name: 'Sem informação', value: comunicacaoStats.semInfo }] },
                { title: 'Casais cadastrados', columns: [{ key: 'a', label: 'Membro' }, { key: 'b', label: 'Cônjuge' }], rows: casaisPares },
                { title: 'Crianças por família', columns: [{ key: 'name', label: 'Membro' }, { key: 'info', label: 'Informado' }, { key: 'estimate', label: 'Estimativa' }], rows: criancasPorFamilia.rows },
              ]}
            />
          </div>
        </div>
      )}

      {tab === 'ministerios' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
            <Card style={{ flex: 1, minWidth: '160px' }}>
              <div className="ui-stat-label">Ministérios ativos</div>
              <div className="ui-stat-value" style={{ color: 'var(--brand-light)' }}>{ministries.filter(m => m.is_active).length}</div>
            </Card>
            <Card style={{ flex: 1, minWidth: '160px' }}>
              <div className="ui-stat-label">Com membros vinculados</div>
              <div className="ui-stat-value" style={{ color: 'var(--ok)' }}>{ministryCounts.length}</div>
            </Card>
          </div>
          <Card>
            <PanelHead
              title="Membros por ministério"
              churchName={churchName}
              getBlock={() => ({
                title: 'Membros por ministério',
                columns: [{ key: 'ministry', label: 'Ministério' }, { key: 'name', label: 'Nome' }, { key: 'phone', label: 'Telefone' }],
                rows: ministryCounts.flatMap(m => m.rows.map(r => ({ ministry: m.name, name: r.name, phone: r.phone || '—' }))),
              })}
            />
            {ministryCounts.length === 0 ? <Notice>Nenhum ministério com membros vinculados.</Notice> : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
                {ministryCounts.map(m => (
                  <div key={m.id}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: '6px' }}>
                      <span style={{ fontSize: '13px', fontWeight: '600', color: 'var(--text-1)' }}>{m.name}</span>
                      <span style={{ fontSize: '12px', color: 'var(--text-3)' }}>{m.value} membro{m.value !== 1 ? 's' : ''}</span>
                    </div>
                    <table style={nameFoneTable}>
                      <colgroup><col style={{ width: '70%' }} /><col style={{ width: '30%' }} /></colgroup>
                      <thead><tr><th style={thStyle}>Nome</th><th style={thStyle}>Telefone</th></tr></thead>
                      <tbody>
                        {m.rows.map(r => <tr key={r.id}><td style={tdStyle}>{r.name}</td><td style={tdStyle}>{r.phone || '—'}</td></tr>)}
                      </tbody>
                    </table>
                  </div>
                ))}
              </div>
            )}
          </Card>
          <Card>
            <PanelHead title="Ministérios ativos sem líder" count={ministriesSemLider.length} churchName={churchName}
              getBlock={() => namesToBlock('Ministérios ativos sem líder', 'Ministério', ministriesSemLider.map(m => m.name))} />
            {ministriesSemLider.length === 0 ? <Notice>Todos os ministérios ativos têm ao menos um líder.</Notice> : (
              <NameListTable header="Ministério" names={ministriesSemLider.map(m => m.name)} />
            )}
          </Card>
          <Card>
            <PanelHead title="Ministérios sem nenhum membro vinculado" count={ministriesEmpty.length} churchName={churchName}
              getBlock={() => namesToBlock('Ministérios sem membro vinculado', 'Ministério', ministriesEmpty.map(m => m.name))} />
            {ministriesEmpty.length === 0 ? <Notice>Todos os ministérios têm ao menos um membro.</Notice> : (
              <NameListTable header="Ministério" names={ministriesEmpty.map(m => m.name)} />
            )}
          </Card>
          <Card>
            <PanelHead
              title="Membros que não servem em nenhum ministério"
              count={membersWithoutMinistry.length}
              churchName={churchName}
              getBlock={() => ({
                title: 'Membros sem ministério — desejo de servir',
                columns: [{ key: 'full_name', label: 'Nome' }, { key: 'phone', label: 'Telefone' }, { key: 'wants', label: 'Ministério que deseja participar' }],
                rows: membersWithoutMinistry.map(m => ({ full_name: m.full_name, phone: m.phone || '—', wants: m.wants_to_serve_other_ministry || '—' })),
              })}
            />
            {membersWithoutMinistry.length === 0 ? <Notice>Todos os membros ativos estão em algum ministério.</Notice> : (
              <table style={miniTable}>
                <thead><tr><th style={thStyle}>Nome</th><th style={thStyle}>Telefone</th><th style={thStyle}>Ministério que deseja participar</th></tr></thead>
                <tbody>
                  {membersWithoutMinistry.map(m => (
                    <tr key={m.id}>
                      <td style={tdStyle}>{m.full_name}</td>
                      <td style={tdStyle}>{m.phone || '—'}</td>
                      <td style={tdStyle}>{m.wants_to_serve_other_ministry || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Card>
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <ExportAllButton
              label="Relatório Igreja — Ministérios"
              churchName={churchName}
              filename="igreja-ministerios"
              getBlocks={() => [
                { title: 'Membros por ministério', columns: [{ key: 'ministry', label: 'Ministério' }, { key: 'name', label: 'Nome' }, { key: 'phone', label: 'Telefone' }], rows: ministryCounts.flatMap(m => m.rows.map(r => ({ ministry: m.name, name: r.name, phone: r.phone || '—' }))) },
                namesToBlock('Ministérios ativos sem líder', 'Ministério', ministriesSemLider.map(m => m.name)),
                namesToBlock('Ministérios sem membro vinculado', 'Ministério', ministriesEmpty.map(m => m.name)),
                { title: 'Membros sem ministério', columns: [{ key: 'full_name', label: 'Nome' }, { key: 'phone', label: 'Telefone' }, { key: 'wants', label: 'Deseja participar' }], rows: membersWithoutMinistry.map(m => ({ full_name: m.full_name, phone: m.phone || '—', wants: m.wants_to_serve_other_ministry || '—' })) },
              ]}
            />
          </div>
        </div>
      )}

      {tab === 'grupos' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <Card style={{ maxWidth: '220px' }}>
            <div className="ui-stat-label">2ou+ ativos</div>
            <div className="ui-stat-value" style={{ color: 'var(--brand-light)' }}>{activeGroups.length}</div>
          </Card>
          <Card>
            <PanelHead
              title="Membros por 2ou+"
              churchName={churchName}
              getBlock={() => ({
                title: 'Membros por 2ou+',
                columns: [{ key: 'group', label: '2ou+' }, { key: 'name', label: 'Nome' }, { key: 'phone', label: 'Telefone' }],
                rows: groupCounts.flatMap(g => g.rows.map(r => ({ group: g.name, name: r.name, phone: r.phone || '—' }))),
              })}
            />
            {groupCounts.length === 0 ? <Notice>Nenhum 2ou+ cadastrado.</Notice> : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
                {groupCounts.map(g => (
                  <div key={g.id}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: '6px' }}>
                      <span style={{ fontSize: '13px', fontWeight: '600', color: 'var(--text-1)' }}>{g.name}</span>
                      <span style={{ fontSize: '12px', color: 'var(--text-3)' }}>{g.count} membro{g.count !== 1 ? 's' : ''}</span>
                    </div>
                    {g.rows.length === 0 ? <Notice>Nenhum membro vinculado.</Notice> : (
                      <table style={nameFoneTable}>
                        <colgroup><col style={{ width: '70%' }} /><col style={{ width: '30%' }} /></colgroup>
                        <thead><tr><th style={thStyle}>Nome</th><th style={thStyle}>Telefone</th></tr></thead>
                        <tbody>
                          {g.rows.map(r => <tr key={r.id}><td style={tdStyle}>{r.name}</td><td style={tdStyle}>{r.phone || '—'}</td></tr>)}
                        </tbody>
                      </table>
                    )}
                  </div>
                ))}
              </div>
            )}
          </Card>
          <Card>
            <PanelHead title="2ou+ ativos sem líder" count={groupsSemLider.length} churchName={churchName}
              getBlock={() => namesToBlock('2ou+ ativos sem líder', '2ou+', groupsSemLider.map(g => g.name))} />
            {groupsSemLider.length === 0 ? <Notice>Todos os 2ou+ ativos têm ao menos um líder.</Notice> : (
              <NameListTable header="2ou+" names={groupsSemLider.map(g => g.name)} />
            )}
          </Card>
          <Card>
            <PanelHead title="Membros sem 2ou+" count={membersWithoutGroup.length} churchName={churchName}
              getBlock={() => namesToBlock('Membros sem 2ou+', 'Nome', membersWithoutGroup.map(m => m.full_name))} />
            {membersWithoutGroup.length === 0 ? <Notice>Todos os membros ativos estão em algum 2ou+.</Notice> : (
              <NameListTable header="Nome" names={membersWithoutGroup.map(m => m.full_name)} />
            )}
          </Card>

          <Card>
            <PanelHead title="Potencial de liderança — quer anfitriar 2ou+ e ainda não lidera nenhum" count={potencialLideranca.length} churchName={churchName}
              getBlock={() => namesToBlock('Potencial de liderança', 'Nome', potencialLideranca.map(m => m.full_name))} />
            {potencialLideranca.length === 0 ? <Notice>Nenhum membro nessa condição.</Notice> : (
              <NameListTable header="Nome" names={potencialLideranca.map(m => m.full_name)} />
            )}
          </Card>

          <Card>
            <PanelHead
              title="Densidade por bairro x cobertura de 2ou+ (comparação aproximada por texto)"
              churchName={churchName}
              getBlock={() => ({
                title: 'Densidade por bairro x cobertura de 2ou+',
                columns: [{ key: 'bairro', label: 'Bairro' }, { key: 'membros', label: 'Membros' }, { key: 'temGrupo', label: 'Tem 2ou+ detectado' }],
                rows: bairroCobertura.map(b => ({ bairro: b.bairro, membros: b.membros, temGrupo: b.temGrupo ? 'Sim' : 'Não' })),
              })}
            />
            <Notice>Comparação por texto livre do endereço dos 2ou+ — pode haver falso positivo/negativo. Bairros com membros e sem 2ou+ detectado estão destacados.</Notice>
            <table style={{ ...miniTable, marginTop: '10px' }}>
              <thead><tr><th style={thStyle}>Bairro</th><th style={thStyle}>Membros</th><th style={thStyle}>Tem 2ou+ detectado</th></tr></thead>
              <tbody>
                {bairroCobertura.map(b => (
                  <tr key={b.bairro} style={!b.temGrupo ? { background: 'var(--low-dim)' } : undefined}>
                    <td style={tdStyle}>{b.bairro}</td>
                    <td style={tdStyle}>{b.membros}</td>
                    <td style={tdStyle}>{b.temGrupo ? 'Sim' : 'Não'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>

          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <ExportAllButton
              label="Relatório Igreja — 2ou+"
              churchName={churchName}
              filename="igreja-2ou-mais"
              getBlocks={() => [
                { title: 'Membros por 2ou+', columns: [{ key: 'group', label: '2ou+' }, { key: 'name', label: 'Nome' }, { key: 'phone', label: 'Telefone' }], rows: groupCounts.flatMap(g => g.rows.map(r => ({ group: g.name, name: r.name, phone: r.phone || '—' }))) },
                namesToBlock('2ou+ ativos sem líder', '2ou+', groupsSemLider.map(g => g.name)),
                namesToBlock('Membros sem 2ou+', 'Nome', membersWithoutGroup.map(m => m.full_name)),
                namesToBlock('Potencial de liderança', 'Nome', potencialLideranca.map(m => m.full_name)),
                { title: 'Densidade por bairro x cobertura de 2ou+', columns: [{ key: 'bairro', label: 'Bairro' }, { key: 'membros', label: 'Membros' }, { key: 'temGrupo', label: 'Tem 2ou+' }], rows: bairroCobertura.map(b => ({ bairro: b.bairro, membros: b.membros, temGrupo: b.temGrupo ? 'Sim' : 'Não' })) },
              ]}
            />
          </div>
        </div>
      )}

      {tab === 'eventos' && <EventosReport eventTypes={eventTypes} churchName={churchName} />}
    </div>
  )
}

// ── Sub-componente: relatório de eventos ──────────────────────────
type PeriodOpt = 'month' | 'quarter' | 'year' | 'custom'

function periodRange(opt: PeriodOpt, from: string, to: string): { from: string; to: string } {
  const now = new Date()
  if (opt === 'custom') return { from, to }
  const start = new Date(now)
  if (opt === 'month') start.setDate(1)
  else if (opt === 'quarter') { start.setMonth(Math.floor(now.getMonth() / 3) * 3); start.setDate(1) }
  else if (opt === 'year') { start.setMonth(0); start.setDate(1) }
  return { from: start.toISOString().split('T')[0], to: now.toISOString().split('T')[0] }
}

const PERIOD_OPT_LABEL: Record<PeriodOpt, string> = { month: 'Este mês', quarter: 'Este trimestre', year: 'Este ano', custom: 'Personalizado' }

function EventosReport({ eventTypes, churchName }: { eventTypes: EventType[]; churchName: string }) {
  const { profile } = useProfile()
  const [periodOpt, setPeriodOpt] = useState<PeriodOpt>('month')
  const [customFrom, setCustomFrom] = useState(() => { const d = new Date(); d.setDate(1); return d.toISOString().split('T')[0] })
  const [customTo, setCustomTo] = useState(() => new Date().toISOString().split('T')[0])
  const { from, to } = periodRange(periodOpt, customFrom, customTo)

  const [events, setEvents] = useState<EventRow[]>([])
  const [allFields, setAllFields] = useState<EventTypeField[]>([])
  const [fieldValues, setFieldValues] = useState<any[]>([])
  const [fieldMembers, setFieldMembers] = useState<any[]>([])
  const [attachments, setAttachments] = useState<Attachment[]>([])
  const [memberNames, setMemberNames] = useState<Record<string, string>>({})
  const [ataSearch, setAtaSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const cultoChartRef = useRef<HTMLDivElement>(null)

  useEffect(() => { if (profile?.church_id) load() }, [profile?.church_id, from, to])

  async function load() {
    setLoading(true)
    const sb = createClient()
    const { data: evs } = await sb.from('events').select('id, name, event_date, event_time, event_type_id')
      .eq('church_id', profile!.church_id)
      .gte('event_date', from).lte('event_date', to)
    const evList = evs || []
    setEvents(evList)

    const typeIds = eventTypes.map(t => t.id)
    const { data: fields } = typeIds.length
      ? await sb.from('event_type_fields').select('id, event_type_id, field_key, label, field_type').in('event_type_id', typeIds)
      : { data: [] as EventTypeField[] }
    setAllFields(fields || [])

    const eventIds = evList.map(e => e.id)
    if (eventIds.length) {
      const [{ data: vals }, { data: mems }, { data: atts }] = await Promise.all([
        sb.from('event_field_values').select('*').in('event_id', eventIds),
        sb.from('event_field_members').select('*').in('event_id', eventIds),
        sb.from('event_attachments').select('id, event_id, file_path, file_name').in('event_id', eventIds),
      ])
      setFieldValues(vals || [])
      setFieldMembers(mems || [])
      setAttachments(atts || [])

      const memberIds = [...new Set((mems || []).map((m: any) => m.member_id))]
      if (memberIds.length) {
        const { data: memData } = await sb.from('members').select('id, full_name').in('id', memberIds)
        const map: Record<string, string> = {}
        ;(memData || []).forEach((m: any) => { map[m.id] = m.full_name })
        setMemberNames(map)
      } else setMemberNames({})
    } else {
      setFieldValues([]); setFieldMembers([]); setAttachments([]); setMemberNames({})
    }
    setLoading(false)
  }

  const byType = useMemo(() => {
    const map: Record<string, number> = {}
    events.forEach(e => {
      const name = eventTypes.find(t => t.id === e.event_type_id)?.name || 'Sem tipo'
      map[name] = (map[name] || 0) + 1
    })
    return Object.entries(map).sort(([, a], [, b]) => b - a).map(([name, value]) => ({ name, value }))
  }, [events, eventTypes])

  const cultoType = useMemo(() => eventTypes.find(t => t.name.toLowerCase().includes('culto')), [eventTypes])
  const cultoFields = useMemo(() => allFields.filter(f => f.event_type_id === cultoType?.id && f.field_type === 'number'), [allFields, cultoType])
  // Critério mudou em 2026-12-15: "Adultos presentes" antes incluía quem servia; a partir daí é só a congregação
  // (quem serve vai em "pessoas_servindo", que não entra aqui). Dados antigos não foram reprocessados.
  const adultosField = cultoFields.find(f => f.field_key.includes('adult'))
  const criancasField = cultoFields.find(f => f.field_key.includes('crian'))
  const servindoField = cultoFields.find(f => f.field_key === 'pessoas_servindo')

  const cultoChartData = useMemo(() => {
    if (!cultoType || !adultosField || !criancasField) return []
    return buildCultoRows(
      events.filter(e => e.event_type_id === cultoType.id), fieldValues as any,
      { adultos: adultosField.id, criancas: criancasField.id, servindo: servindoField?.id },
    )
  }, [cultoType, adultosField, criancasField, servindoField, events, fieldValues])
  const cultoResumo = useMemo(() => resumoCultos(cultoChartData), [cultoChartData])

  const cultoColumns = [{ key: 'name', label: 'Evento' }, { key: 'label', label: 'Data' }, { key: 'adultos', label: 'Adultos' }, { key: 'criancas', label: 'Crianças' }, { key: 'total', label: 'Total (geral)' }, { key: 'servindo', label: 'Servindo' }]
  const fmt1 = (n: number | null) => n == null ? '—' : n.toFixed(1)
  const cultoSummary = [
    { name: 'Médias', adultos: fmt1(cultoResumo.mediaAdultos), criancas: fmt1(cultoResumo.mediaCriancas), servindo: fmt1(cultoResumo.mediaServindo) },
    { name: 'Total no período (igreja)', total: cultoResumo.totalCongregacao },
    { name: `Total com servindo (${cultoResumo.cultosComServindo} culto(s) com servindo informado)`, total: cultoResumo.totalGeral ?? '—' },
  ]

  const batismoType = useMemo(() => eventTypes.find(t => t.name.toLowerCase().includes('batismo')), [eventTypes])
  const batismoFields = useMemo(() => allFields.filter(f => f.event_type_id === batismoType?.id), [allFields, batismoType])
  const numberFields = batismoFields.filter(f => f.field_type === 'number')
  const qtdBatizadosField = numberFields.find(f => f.field_key.includes('batism') || f.field_key.includes('quantidade')) || numberFields[0]
  const membrosBatizadosField = batismoFields.find(f => f.field_type === 'member_relation')

  const batismoTotal = useMemo(() => {
    if (!batismoType || !qtdBatizadosField) return null
    const batismoEvents = events.filter(e => e.event_type_id === batismoType.id)
    return batismoEvents.reduce((sum, e) => sum + (fieldValues.find(v => v.event_id === e.id && v.field_id === qtdBatizadosField.id)?.value_number ?? 0), 0)
  }, [batismoType, qtdBatizadosField, events, fieldValues])

  const batizadosList = useMemo(() => {
    if (!batismoType || !membrosBatizadosField) return []
    const batismoEventIds = new Set(events.filter(e => e.event_type_id === batismoType.id).map(e => e.id))
    return fieldMembers
      .filter((fm: any) => batismoEventIds.has(fm.event_id) && fm.field_id === membrosBatizadosField.id)
      .map((fm: any) => ({ name: memberNames[fm.member_id] || fm.member_id, eventId: fm.event_id }))
  }, [batismoType, membrosBatizadosField, events, fieldMembers, memberNames])

  const ataFieldsAllTypes = useMemo(() => {
    const textareas = allFields.filter(f => f.field_type === 'textarea')
    const byType: Record<string, EventTypeField> = {}
    for (const f of textareas) if (!byType[f.event_type_id]) byType[f.event_type_id] = f
    return Object.values(byType)
  }, [allFields])

  const atas = useMemo(() => {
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
  }, [ataFieldsAllTypes, events, fieldValues, attachments, ataSearch])

  const periodLabel = periodOpt === 'custom' ? `${from} a ${to}` : PERIOD_OPT_LABEL[periodOpt]

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      <Card style={{ display: 'flex', gap: 'var(--space-3)', alignItems: 'flex-end', flexWrap: 'wrap' }}>
        <div>
          <div style={{ fontSize: '11px', color: 'var(--text-3)', marginBottom: '5px' }}>Período</div>
          <select value={periodOpt} onChange={e => setPeriodOpt(e.target.value as PeriodOpt)}>
            <option value="month">Este mês</option>
            <option value="quarter">Este trimestre</option>
            <option value="year">Este ano</option>
            <option value="custom">Personalizado</option>
          </select>
        </div>
        {periodOpt === 'custom' && (
          <>
            <div><div style={{ fontSize: '11px', color: 'var(--text-3)', marginBottom: '5px' }}>De</div><input type="date" value={customFrom} onChange={e => setCustomFrom(e.target.value)} /></div>
            <div><div style={{ fontSize: '11px', color: 'var(--text-3)', marginBottom: '5px' }}>Até</div><input type="date" value={customTo} onChange={e => setCustomTo(e.target.value)} /></div>
          </>
        )}
      </Card>

      {loading ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>{[1,2].map(i => <div key={i} className="skeleton" style={{ height: '48px', borderRadius: '8px' }}/>)}</div>
      ) : (
        <>
          <Card>
            <PanelHead
              title="Eventos por tipo"
              count={events.length}
              churchName={churchName}
              period={periodLabel}
              getBlock={() => ({
                title: 'Eventos por tipo',
                columns: [{ key: 'name', label: 'Tipo' }, { key: 'value', label: 'Qtde' }, { key: 'pct', label: '%' }],
                rows: byType.map(t => ({ name: t.name, value: t.value, pct: (events.length ? ((t.value / events.length) * 100).toFixed(0) : 0) + '%' })),
              })}
            />
            {byType.length === 0 ? <Notice>Nenhum evento no período.</Notice> : (
              <table style={miniTable}>
                <thead><tr><th style={thStyle}>Tipo</th><th style={thStyle}>Qtde</th><th style={thStyle}>%</th></tr></thead>
                <tbody>
                  {byType.map(t => (
                    <tr key={t.name}>
                      <td style={tdStyle}>{t.name}</td>
                      <td style={tdStyle}>{t.value}</td>
                      <td style={tdStyle}>{events.length ? ((t.value / events.length) * 100).toFixed(0) : 0}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Card>

          <Card>
            <PanelHead
              title="Cultos — Adultos x Crianças"
              churchName={churchName}
              period={periodLabel}
              getBlock={() => ({
                title: 'Cultos — Adultos x Crianças',
                columns: cultoColumns,
                rows: cultoChartData,
                summary: cultoSummary,
                chartElement: cultoChartRef.current,
              })}
            />
            {!cultoType ? <Notice>Nenhum tipo de evento chamado "Culto" encontrado.</Notice>
              : (!adultosField || !criancasField) ? <Notice>Faltam campos numéricos para o tipo Culto: {!adultosField && 'um com "adulto" no nome'}{!adultosField && !criancasField && ' e '}{!criancasField && 'um com "criança" no nome'}. Cadastre em Tipos de Evento.</Notice>
              : cultoChartData.length === 0 ? <Notice>Nenhum culto no período.</Notice>
              : (
                <>
                  <div ref={cultoChartRef} style={{ height: 240, marginBottom: '16px' }}>
                    <IgrejaTrendLineChart
                      data={cultoChartData}
                      lines={[{ key: 'adultos', label: 'Adultos' }, { key: 'criancas', label: 'Crianças' }, { key: 'total', label: 'Total (geral)' }, { key: 'servindo', label: 'Servindo', color: '#14b8a6', dashed: true }]}
                    />
                  </div>
                  <table style={miniTable}>
                    <thead><tr><th style={thStyle}>Evento</th><th style={thStyle}>Data</th><th style={thStyle}>Adultos</th><th style={thStyle}>Crianças</th><th style={thStyle}>Total (geral)</th><th style={thStyle}>Servindo</th></tr></thead>
                    <tbody>
                      {cultoChartData.map((c, i) => (
                        <tr key={i}>
                          <td style={tdStyle}>{c.name}</td>
                          <td style={tdStyle}>{c.label}</td>
                          <td style={tdStyle}>{c.adultos}</td>
                          <td style={tdStyle}>{c.criancas}</td>
                          <td style={tdStyle}>{c.total}</td>
                          <td style={tdStyle}>{c.servindo ?? '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', marginTop: '14px' }}>
                    <div style={{ fontSize: '12px', color: 'var(--text-3)' }}>Média adultos: <strong style={{ color: 'var(--text-1)' }}>{fmt1(cultoResumo.mediaAdultos)}</strong></div>
                    <div style={{ fontSize: '12px', color: 'var(--text-3)' }}>Média crianças: <strong style={{ color: 'var(--text-1)' }}>{fmt1(cultoResumo.mediaCriancas)}</strong></div>
                    <div style={{ fontSize: '12px', color: 'var(--text-3)' }}>Média servindo: <strong style={{ color: 'var(--text-1)' }}>{fmt1(cultoResumo.mediaServindo)}</strong>{cultoResumo.mediaServindo != null && <> ({cultoResumo.cultosComServindo} de {cultoChartData.length} cultos)</>}</div>
                    <div style={{ fontSize: '12px', color: 'var(--text-3)' }}>Total no período (igreja): <strong style={{ color: 'var(--text-1)' }}>{cultoResumo.totalCongregacao}</strong></div>
                    <div style={{ fontSize: '12px', color: 'var(--text-3)' }}>Total com servindo: <strong style={{ color: 'var(--text-1)' }}>{cultoResumo.totalGeral ?? '—'}</strong>{cultoResumo.totalGeral != null && <> (só os {cultoResumo.cultosComServindo} cultos com servindo informado)</>}</div>
                  </div>
                  <div className="ui-hint" style={{ marginTop: '8px' }}>Até 14/12/2026, "Adultos" incluía quem servia; a partir de 15/12/2026 é só a igreja e quem serve é contado em "Servindo". "—" = não informado (diferente de zero).</div>
                </>
              )}
          </Card>

          <Card>
            <PanelHead
              title="Batismos"
              churchName={churchName}
              period={periodLabel}
              getBlock={() => ({
                title: 'Batismos',
                columns: [{ key: 'name', label: 'Nome' }],
                rows: batizadosList.map(b => ({ name: b.name })),
                summary: batismoTotal != null ? [{ name: `Total de batizados: ${batismoTotal}` }] : undefined,
              })}
            />
            {!batismoType ? <Notice>Nenhum tipo de evento chamado "Batismo" encontrado.</Notice> : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {!qtdBatizadosField
                  ? <Notice>Nenhum campo numérico configurado para o tipo Batismo. Cadastre em Tipos de Evento.</Notice>
                  : <div style={{ fontSize: '24px', fontWeight: '700', color: 'var(--brand-light)' }}>{batismoTotal} batizado{batismoTotal !== 1 ? 's' : ''} no período</div>}
                {!membrosBatizadosField
                  ? <Notice>Nenhum campo de relação com membros configurado para o tipo Batismo.</Notice>
                  : batizadosList.length === 0 ? <Notice>Nenhum membro vinculado a batismos no período.</Notice> : (
                    <NameListTable header="Nome" names={batizadosList.map(b => b.name)} />
                  )}
              </div>
            )}
          </Card>

          <Card>
            <PanelHead
              title="Atas de reunião"
              churchName={churchName}
              period={periodLabel}
              extra={<input value={ataSearch} onChange={e => setAtaSearch(e.target.value)} placeholder="Buscar no texto da ata..." style={{ maxWidth: '240px' }} />}
              getBlock={() => ({
                title: 'Atas de reunião',
                columns: [{ key: 'name', label: 'Evento' }, { key: 'date', label: 'Data' }, { key: 'text', label: 'Ata' }],
                rows: atas.map(a => ({ name: a.event.name, date: a.event.event_date ? new Date(a.event.event_date + 'T12:00:00').toLocaleDateString('pt-BR') : '—', text: a.text || '—' })),
              })}
            />
            {ataFieldsAllTypes.length === 0 ? <Notice>Nenhum tipo de evento tem um campo de texto longo (ata) configurado.</Notice>
              : atas.length === 0 ? <Notice>Nenhuma ata encontrada{ataSearch ? ' para essa busca' : ' no período'}.</Notice>
              : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  {atas.map(a => (
                    <div key={a.event.id} style={{ padding: '12px 14px', borderRadius: '8px', background: 'var(--bg-3)', border: '1px solid var(--border)' }}>
                      <div style={{ fontSize: '13px', fontWeight: '600', color: 'var(--text-1)' }}>{a.event.name} {a.event.event_date && `· ${new Date(a.event.event_date + 'T12:00:00').toLocaleDateString('pt-BR')}`}</div>
                      {a.text && <div style={{ fontSize: '12px', color: 'var(--text-2)', marginTop: '4px', whiteSpace: 'pre-wrap' }}>{a.text}</div>}
                      {a.attachments.length > 0 && (
                        <div style={{ display: 'flex', gap: '8px', marginTop: '8px', flexWrap: 'wrap' }}>
                          {a.attachments.map(att => <a key={att.id} href="#" onClick={e => { e.preventDefault(); abrirAnexo(createClient(), att.file_path).then(err => err && alert(err)) }} style={{ fontSize: '11px', color: 'var(--brand-light)', textDecoration: 'none' }}>📎 {att.file_name}</a>)}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
          </Card>

          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <ExportAllButton
              label="Relatório Igreja — Eventos"
              churchName={churchName}
              period={periodLabel}
              filename="igreja-eventos"
              getBlocks={() => [
                { title: 'Eventos por tipo', columns: [{ key: 'name', label: 'Tipo' }, { key: 'value', label: 'Qtde' }], rows: byType },
                { title: 'Cultos', columns: cultoColumns, rows: cultoChartData, summary: cultoSummary, chartElement: cultoChartRef.current },
                { title: 'Batismos', columns: [{ key: 'name', label: 'Nome' }], rows: batizadosList.map(b => ({ name: b.name })) },
                { title: 'Atas de reunião', columns: [{ key: 'name', label: 'Evento' }, { key: 'date', label: 'Data' }, { key: 'text', label: 'Ata' }], rows: atas.map(a => ({ name: a.event.name, date: a.event.event_date ? new Date(a.event.event_date + 'T12:00:00').toLocaleDateString('pt-BR') : '—', text: a.text || '—' })) },
              ]}
            />
          </div>
        </>
      )}
    </div>
  )
}
