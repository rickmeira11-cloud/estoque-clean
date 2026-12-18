'use client'
import { useEffect, useState, type ReactNode } from 'react'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'
import { misturaCriterios, tendenciaPresenca, CRITERIO_DATA } from '@/lib/presenca-tendencia'
import { buscarItens, buscarResumo } from '@/lib/pendencias-api'
import { nomesDosItens } from '@/lib/pendencias-dashboard'
import type { PendenciaItem, ResumoRow } from '@/lib/pendencias'

// Destaque do Dashboard: membros, pendências, agenda e ministérios/grupos.
// As regras de "sem líder" e "sem vínculo" são as mesmas de relatorios/IgrejaReports.

const AGENDA_URL = 'https://calendariopoiema.vercel.app/'
const AGENDA_DIAS = 7
const CULTOS_DIAS = 30
const PRESENCA_DIAS = 45 // cobre o último domingo e os 4 anteriores
const DIAS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb']

// Data local (toISOString mudaria o dia à noite no fuso do Brasil)
const isoDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const addDays = (d: Date, n: number) => { const x = new Date(d); x.setDate(x.getDate() + n); return x }
const brDay = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`

type Named = { id: string; name: string }
type EventItem = { id: string; name: string; event_date: string; event_time: string | null; event_type: { name: string } | null; presencaPendente?: boolean }
type ChurchData = {
  ativos: number
  novosMes: number
  aniversariantes: { id: string; name: string; dia: string }[]
  semVinculo: Named[]
  cultosSemPresenca: { id: string; name: string; date: string }[]
  ministerios: number
  grupos: number
  emMinisterio: number
  emGrupo: number
  distribuicao: { name: string; value: number }[]
  possiveisLideres: Named[]
  presenca: {
    domingo: string | null; total: number; adultosCriancas: number
    media: number | null; semanas: number; variacao: number | null
    domingoPendente: string | null
    criterioMudou: boolean
  }
}

async function loadEvents(churchId: string): Promise<EventItem[]> {
  const hoje = new Date()
  const { data, error } = await createClient().from('events')
    .select('id,name,event_date,event_time,event_type_id,event_type:event_types(name)')
    .eq('church_id', churchId).eq('is_active', true)
    .gte('event_date', isoDay(hoje)).lte('event_date', isoDay(addDays(hoje, AGENDA_DIAS)))
    .order('event_date').order('event_time')
  if (error) throw error
  const events = (data || []) as unknown as (EventItem & { event_type_id: string | null })[]
  // Presença pendente: só para eventos de hoje, que já podem ter o público lançado.
  // Campo "Pessoas servindo" fica de fora (mesma regra do restante do Dashboard).
  const hojeIso = isoDay(hoje)
  const doDia = events.filter(e => e.event_date <= hojeIso && e.event_type_id)
  if (doDia.length) {
    const sb = createClient()
    const fields = await sb.from('event_type_fields').select('id, event_type_id, field_key')
      .in('event_type_id', [...new Set(doDia.map(e => e.event_type_id!))]).eq('field_type', 'number').eq('is_active', true)
    if (fields.error) throw fields.error
    const values = await sb.from('event_field_values').select('event_id, field_id, value_number').in('event_id', doDia.map(e => e.id))
    if (values.error) throw values.error
    const preenchidos = new Set((values.data || []).filter((v: any) => v.value_number != null).map((v: any) => `${v.event_id}:${v.field_id}`))
    for (const e of doDia) {
      const exigidos = (fields.data || []).filter((f: any) => f.event_type_id === e.event_type_id && f.field_key !== 'pessoas_servindo')
      e.presencaPendente = exigidos.length > 0 && exigidos.some((f: any) => !preenchidos.has(`${e.id}:${f.id}`))
    }
  }
  return events as EventItem[]
}

async function loadChurch(churchId: string): Promise<ChurchData> {
  const sb = createClient()
  const hoje = new Date()
  const results = await Promise.all([
    sb.from('members').select('id, full_name, birth_date, submitted_at, wants_to_host_group').eq('church_id', churchId).eq('is_active', true),
    sb.from('ministries').select('id, name').eq('church_id', churchId).eq('is_active', true),
    sb.from('small_groups').select('id, name').eq('church_id', churchId).eq('is_active', true),
    sb.from('event_types').select('id, name').eq('church_id', churchId),
    sb.from('events').select('id, name, event_date, event_type_id').eq('church_id', churchId).eq('is_active', true)
      .gte('event_date', isoDay(addDays(hoje, -PRESENCA_DIAS))).lte('event_date', isoDay(hoje)).order('event_date', { ascending: false }),
  ])
  const failed = results.find(r => r.error)
  if (failed?.error) throw failed.error
  const [members, ministries, groups, types, past] = results.map(r => (r.data || []) as any[])
  // Vínculos só dos ministérios e grupos desta igreja (a RLS devolve as duas igrejas a quem tem dois vínculos)
  const [mmRes, gmRes] = await Promise.all([
    ministries.length ? sb.from('ministry_members').select('ministry_id, member_id, role').eq('is_active', true).in('ministry_id', ministries.map(m => m.id)) : Promise.resolve({ data: [], error: null }),
    groups.length ? sb.from('small_group_members').select('small_group_id, member_id, role').in('small_group_id', groups.map(g => g.id)) : Promise.resolve({ data: [], error: null }),
  ])
  if (mmRes.error) throw mmRes.error
  if (gmRes.error) throw gmRes.error
  const minMembers = (mmRes.data || []) as any[]
  const grpMembers = (gmRes.data || []) as any[]

  // Cultos sem presença: faltando qualquer campo numérico do tipo "culto"
  const cultoType = types.find(t => t.name.toLowerCase().includes('culto'))
  const cultos = cultoType ? past.filter(e => e.event_type_id === cultoType.id) : []
  let cultosSemPresenca: ChurchData['cultosSemPresenca'] = []
  const presenca: ChurchData['presenca'] = { domingo: null, total: 0, adultosCriancas: 0, media: null, semanas: 0, variacao: null, domingoPendente: null, criterioMudou: false }
  if (cultos.length) {
    // Critério de presença mudou em 2026-12-15: "Adultos presentes" passou a ser só a congregação e quem serve
    // vai no campo "Pessoas servindo". Esse campo fica de fora da presença (e da checagem de preenchimento),
    // senão cultos antigos, sem esse valor, seriam tratados como incompletos. Dados anteriores a essa data
    // incluem quem servia em "Adultos presentes"; os novos não, então a comparação entre épocas não é exata.
    const fields = await sb.from('event_type_fields').select('id, field_key').eq('event_type_id', cultoType.id).eq('field_type', 'number').eq('is_active', true)
    if (fields.error) throw fields.error
    const fieldIds = (fields.data || []).filter((f: any) => f.field_key !== 'pessoas_servindo').map((f: any) => f.id as string)
    if (fieldIds.length) {
      const values = await sb.from('event_field_values').select('event_id, field_id, value_number').in('event_id', cultos.map(c => c.id))
      if (values.error) throw values.error
      const filled = new Map<string, number>((values.data || []).filter((v: any) => v.value_number != null)
        .map((v: any) => [`${v.event_id}:${v.field_id}`, Number(v.value_number)]))
      const completo = (id: string) => fieldIds.every(f => filled.has(`${id}:${f}`))

      const limite = isoDay(addDays(hoje, -CULTOS_DIAS))
      cultosSemPresenca = cultos.filter(c => c.event_date >= limite && c.event_date < isoDay(hoje) && !completo(c.id))
        .map(c => ({ id: c.id, name: c.name, date: c.event_date }))

      // Público por domingo: soma de todos os cultos do dia. Domingo com culto
      // sem preenchimento fica de fora, para não parecer queda.
      const porDomingo = new Map<string, any[]>()
      for (const c of cultos) {
        if (new Date(c.event_date + 'T12:00:00').getDay() !== 0) continue
        porDomingo.set(c.event_date, [...(porDomingo.get(c.event_date) || []), c])
      }
      const domingos = [...porDomingo.keys()].sort().reverse()
      const ok = domingos.filter(d => porDomingo.get(d)!.every(c => completo(c.id)))
      const soma = (d: string) => porDomingo.get(d)!.reduce((t, c) => t + fieldIds.reduce((a, f) => a + filled.get(`${c.id}:${f}`)!, 0), 0)
      const ultimo = ok[0]
      if (ultimo) {
        const anteriores = ok.slice(1, 5)
        presenca.domingo = ultimo
        presenca.total = soma(ultimo)
        presenca.semanas = anteriores.length
        presenca.criterioMudou = misturaCriterios([ultimo, ...anteriores])
        if (anteriores.length) {
          presenca.media = anteriores.reduce((t, d) => t + soma(d), 0) / anteriores.length
          if (presenca.media > 0) presenca.variacao = (presenca.total - presenca.media) / presenca.media * 100
        }
      }
      presenca.domingoPendente = domingos.find(d => d < isoDay(hoje) && (!ultimo || d > ultimo)) ?? null
    }
  }

  const ativosIds = new Set(members.map(m => m.id))
  const minIds = new Set(ministries.map(m => m.id))
  const grpIds = new Set(groups.map(g => g.id))
  const minLinks = minMembers.filter(l => minIds.has(l.ministry_id))
  const grpLinks = grpMembers.filter(l => grpIds.has(l.small_group_id))
  const emMinisterio = new Set(minLinks.map(l => l.member_id).filter(id => ativosIds.has(id)))
  const emGrupo = new Set(grpLinks.map(l => l.member_id).filter(id => ativosIds.has(id)))

  const lideresDeGrupo = new Set(grpMembers.filter(l => l.role === 'leader').map(l => l.member_id))

  // Semana atual, de segunda a domingo (compara só mês e dia)
  const segunda = addDays(hoje, -((hoje.getDay() + 6) % 7))
  const semana = Array.from({ length: 7 }, (_, i) => isoDay(addDays(segunda, i)).slice(5))
  const mes = isoDay(hoje).slice(0, 7)

  return {
    ativos: members.length,
    novosMes: members.filter(m => m.submitted_at && isoDay(new Date(m.submitted_at)).startsWith(mes)).length,
    aniversariantes: members.filter(m => m.birth_date && semana.includes(m.birth_date.slice(5, 10)))
      .sort((a, b) => semana.indexOf(a.birth_date.slice(5, 10)) - semana.indexOf(b.birth_date.slice(5, 10)))
      .map(m => ({ id: m.id, name: m.full_name, dia: brDay(m.birth_date) })),
    semVinculo: members.filter(m => !emMinisterio.has(m.id) && !emGrupo.has(m.id))
      .map(m => ({ id: m.id, name: m.full_name })).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')),
    cultosSemPresenca,
    presenca,
    possiveisLideres: members.filter(m => m.wants_to_host_group === 'Sim' && !lideresDeGrupo.has(m.id))
      .map(m => ({ id: m.id, name: m.full_name })).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')),
    ministerios: ministries.length,
    grupos: groups.length,
    emMinisterio: emMinisterio.size,
    emGrupo: emGrupo.size,
    distribuicao: ministries
      .map(m => ({ name: m.name, value: new Set(minLinks.filter(l => l.ministry_id === m.id && ativosIds.has(l.member_id)).map(l => l.member_id)).size }))
      .filter(m => m.value > 0).sort((a, b) => b.value - a.value).slice(0, 6),
  }
}

const panel: React.CSSProperties = { background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: 'var(--radius)', padding: '20px', minWidth: 0 }
const title: React.CSSProperties = { fontSize: '13px', fontWeight: 600, color: 'var(--text-1)', marginBottom: '14px', display: 'flex', justifyContent: 'space-between', gap: '8px' }
const muted: React.CSSProperties = { fontSize: '12px', color: 'var(--text-3)' }
const link: React.CSSProperties = { fontSize: '12px', fontWeight: 500, color: 'var(--brand-light)', textDecoration: 'none' }
const grid = (min: number): React.CSSProperties => ({ display: 'grid', gridTemplateColumns: `repeat(auto-fit, minmax(min(100%, ${min}px), 1fr))`, gap: '14px', marginBottom: '14px' })

function BigNumber({ label, value, sub, href, children }: { label: string; value: number; sub?: string; href: string; children?: ReactNode }) {
  return (
    <div style={{ ...panel, borderTop: '3px solid var(--brand)' }}>
      <Link href={href} style={{ textDecoration: 'none' }}>
        <div style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-3)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>{label}</div>
        <div style={{ fontSize: '38px', fontWeight: 700, color: 'var(--text-1)', lineHeight: 1.2, fontFamily: 'var(--font-mono)' }}>{value}</div>
        {sub && <div style={muted}>{sub}</div>}
      </Link>
      {children}
    </div>
  )
}

function Presenca({ p }: { p: ChurchData['presenca'] }) {
  const v = p.variacao
  const t = tendenciaPresenca(v, p.criterioMudou)
  const trend = t && { ...t, cor: t.tom === 'ok' ? 'var(--ok)' : t.tom === 'alerta' ? 'var(--empty)' : 'var(--text-3)' }
  return (
    <div style={{ ...panel, borderTop: '3px solid var(--brand)' }}>
      <Link href="/relatorios?area=igreja" style={{ textDecoration: 'none' }}>
        <div style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-3)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>Presença nos cultos</div>
        <div style={{ fontSize: '38px', fontWeight: 700, color: 'var(--text-1)', lineHeight: 1.2, fontFamily: 'var(--font-mono)' }}>{p.domingo ? p.total : '—'}</div>
        <div style={muted}>{p.domingo ? `domingo ${brDay(p.domingo)} · adultos + crianças` : 'nenhum domingo preenchido'}</div>
        {trend && v != null && (
          <div style={{ fontSize: '12px', color: trend.cor, fontWeight: 600, marginTop: '4px' }}>
            {trend.seta} {trend.texto} {v > 0 ? '+' : ''}{Math.round(v)}%
            <span style={{ ...muted, fontWeight: 400 }}> vs média {Math.round(p.media!)} ({p.semanas} {p.semanas === 1 ? 'domingo' : 'domingos'})</span>
            {p.criterioMudou && <span title={`Até ${CRITERIO_DATA.split('-').reverse().join('/')}, adultos incluía quem servia`} style={{ marginLeft: '6px', padding: '1px 6px', borderRadius: '99px', fontSize: '10px', fontWeight: 600, background: 'var(--low-dim)', color: 'var(--low)' }}>critério mudou</span>}
          </div>
        )}
        {p.domingo && v == null && <div style={muted}>sem domingos anteriores para comparar</div>}
        {p.domingoPendente && <div style={{ fontSize: '12px', color: 'var(--low)', marginTop: '4px' }}>Falta preencher {brDay(p.domingoPendente)}</div>}
      </Link>
    </div>
  )
}

function Pendencia({ label, items, href, action = 'Resolver', tone = 'alerta' }: { label: string; items: string[]; href: string; action?: string; tone?: 'alerta' | 'oportunidade' }) {
  const n = items.length
  return (
    <details style={{ borderTop: '1px solid var(--border)' }}>
      <summary style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '10px 0', cursor: n ? 'pointer' : 'default', listStyle: 'none' }}>
        <span style={{ minWidth: '34px', textAlign: 'center', padding: '2px 8px', borderRadius: '99px', fontSize: '12px', fontWeight: 700, background: tone === 'oportunidade' ? 'var(--brand-dim)' : n ? 'var(--low-dim)' : 'var(--ok-dim)', color: tone === 'oportunidade' ? 'var(--brand-light)' : n ? 'var(--low)' : 'var(--ok)' }}>{n || (tone === 'alerta' ? '✓' : 0)}</span>
        <span style={{ fontSize: '13px', color: 'var(--text-1)', flex: 1 }}>{label}</span>
        {n > 0 && <span style={muted}>ver ▾</span>}
      </summary>
      {n > 0 && (
        <div style={{ padding: '0 0 10px 44px' }}>
          <ul style={{ ...muted, margin: '0 0 6px', padding: 0, listStyle: 'none', maxHeight: '160px', overflowY: 'auto', color: 'var(--text-2)' }}>
            {items.map((t, i) => <li key={i} style={{ padding: '2px 0' }}>{t}</li>)}
          </ul>
          <Link href={href} style={link}>{action} →</Link>
        </div>
      )}
    </details>
  )
}

// Pendência cuja contagem vem de pendencias_resumo e cuja lista (pendencias_itens) só é buscada ao expandir
function PendenciaLazy({ label, count, carregar, href, action = 'Resolver' }: { label: string; count: number | null; carregar: () => Promise<string[] | null>; href: string; action?: string }) {
  const [items, setItems] = useState<string[] | null>(null)
  const [estado, setEstado] = useState<'ocioso' | 'carregando' | 'erro'>('ocioso')
  const n = count ?? 0
  function aoAbrir(e: React.SyntheticEvent<HTMLDetailsElement>) {
    if (!e.currentTarget.open || items || estado === 'carregando') return
    setEstado('carregando')
    carregar().then(r => { if (r) { setItems(r); setEstado('ocioso') } else setEstado('erro') })
  }
  return (
    <details onToggle={aoAbrir} style={{ borderTop: '1px solid var(--border)' }}>
      <summary style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '10px 0', cursor: n ? 'pointer' : 'default', listStyle: 'none' }}>
        <span style={{ minWidth: '34px', textAlign: 'center', padding: '2px 8px', borderRadius: '99px', fontSize: '12px', fontWeight: 700, background: count === null ? 'var(--bg-3)' : n ? 'var(--low-dim)' : 'var(--ok-dim)', color: count === null ? 'var(--text-3)' : n ? 'var(--low)' : 'var(--ok)' }}>{count === null ? '…' : n || '✓'}</span>
        <span style={{ fontSize: '13px', color: 'var(--text-1)', flex: 1 }}>{label}</span>
        {n > 0 && <span style={muted}>ver ▾</span>}
      </summary>
      {n > 0 && (
        <div style={{ padding: '0 0 10px 44px' }}>
          {estado === 'carregando' && <div style={muted}>Carregando...</div>}
          {estado === 'erro' && <div style={{ ...muted, color: 'var(--empty)' }}>Não foi possível carregar a lista.</div>}
          {items && <ul style={{ ...muted, margin: '0 0 6px', padding: 0, listStyle: 'none', maxHeight: '160px', overflowY: 'auto', color: 'var(--text-2)' }}>
            {items.map((t, i) => <li key={i} style={{ padding: '2px 0' }}>{t}</li>)}
          </ul>}
          <Link href={href} style={link}>{action} →</Link>
        </div>
      )}
    </details>
  )
}

export default function ChurchOverview({ churchId, isAdmin }: { churchId: string; isAdmin: boolean }) {
  const [data, setData] = useState<ChurchData | null>(null)
  const [events, setEvents] = useState<EventItem[] | null>(null)
  const [error, setError] = useState(false)
  // Contagens das pendências (pendencias_resumo, só admin); a lista de cada uma vem ao expandir
  const [resumo, setResumo] = useState<ResumoRow[] | null>(null)
  const qtd = (tipo: string): number | null => (resumo ? resumo.find(r => r.tipo === tipo)?.qtd ?? 0 : null)
  const listar = (tipo: string, mapa: (i: PendenciaItem[]) => string[] = nomesDosItens) => async () => {
    const r = await buscarItens(churchId, tipo)
    return r.erro ? null : mapa(r.itens)
  }

  useEffect(() => {
    let alive = true
    setError(false)
    loadEvents(churchId).then(e => alive && setEvents(e)).catch(() => alive && setError(true))
    if (isAdmin) loadChurch(churchId).then(d => alive && setData(d)).catch(() => alive && setError(true))
    if (isAdmin) buscarResumo(churchId).then(r => { if (!alive) return; if (r.erro) setError(true); else setResumo(r.rows) })
    return () => { alive = false }
  }, [churchId, isAdmin])

  const skeleton = <div className="skeleton" style={{ height: '120px', borderRadius: '12px', marginBottom: '14px' }}/>

  const agenda = (
    <div style={panel}>
      <div style={title}>
        <span>Próximos eventos <span style={{ ...muted, fontWeight: 400 }}>· {AGENDA_DIAS} dias</span></span>
        <a href={AGENDA_URL} target="_blank" rel="noopener noreferrer" style={link}>Ver agenda →</a>
      </div>
      {!events ? <div style={muted}>Carregando...</div> : events.length === 0 ? (
        <div style={muted}>Nenhum evento nos próximos {AGENDA_DIAS} dias.</div>
      ) : (
        <div style={{ maxHeight: '330px', overflowY: 'auto' }}>
          {events.map(ev => (
            <div key={ev.id} style={{ display: 'flex', alignItems: 'center', gap: '12px', padding: '8px 0', borderTop: '1px solid var(--border)' }}>
              <div style={{ textAlign: 'center', minWidth: '40px' }}>
                <div style={{ fontSize: '14px', fontWeight: 700, color: 'var(--brand-light)', fontFamily: 'var(--font-mono)' }}>{brDay(ev.event_date)}</div>
                <div style={{ fontSize: '10px', color: 'var(--text-3)', textTransform: 'uppercase' }}>{DIAS[new Date(ev.event_date + 'T12:00:00').getDay()]}</div>
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: '13px', color: 'var(--text-1)' }}>{ev.name}</div>
                {ev.event_time && <div style={muted}>{ev.event_time.slice(0, 5)}</div>}
              </div>
              {ev.presencaPendente && <span className="dt-badge" style={{ background: 'var(--low-dim)', color: 'var(--low)' }}>presença pendente</span>}
              {ev.event_type && <span className="dt-badge dt-badge-brand">{ev.event_type.name}</span>}
            </div>
          ))}
        </div>
      )}
    </div>
  )

  return (
    <section>
      {error && <div style={{ marginBottom: '14px', padding: '10px 14px', borderRadius: '8px', background: 'var(--empty-dim)', color: 'var(--empty)', fontSize: '13px' }}>Não foi possível carregar parte dos dados da igreja. Recarregue a página.</div>}

      {!isAdmin ? <div style={{ marginBottom: '14px' }}>{agenda}</div> : !data ? (error ? null : skeleton) : (
        <>
          <div style={grid(220)}>
            <Presenca p={data.presenca}/>
            <BigNumber label="Membros ativos" value={data.ativos} href="/membros"/>
            <BigNumber label="Novos no mês" value={data.novosMes} sub="cadastros recebidos neste mês" href="/membros"/>
            <BigNumber label="Aniversariantes da semana" value={data.aniversariantes.length} href="/relatorios?area=igreja">
              <div style={{ marginTop: '6px', maxHeight: '76px', overflowY: 'auto' }}>
                {data.aniversariantes.map(a => <div key={a.id} style={{ fontSize: '12px', color: 'var(--text-2)' }}><b>{a.dia}</b> · {a.name}</div>)}
              </div>
            </BigNumber>
          </div>

          <div style={grid(320)}>
            <div style={panel}>
              <div style={title}><span>Pendências que pedem ação</span></div>
              <PendenciaLazy label="Ministérios sem líder" count={qtd('min_sem_lider')} carregar={listar('min_sem_lider')} href="/ministerios"/>
              <PendenciaLazy label="2ou+ sem líder" count={qtd('grupo_sem_lider')} carregar={listar('grupo_sem_lider')} href="/admin/grupos"/>
              <Pendencia label="Membros sem ministério e sem 2ou+" items={data.semVinculo.map(m => m.name)} href="/relatorios?area=igreja"/>
              <Pendencia label={`Cultos sem presença (últimos ${CULTOS_DIAS} dias)`} items={data.cultosSemPresenca.map(c => `${brDay(c.date)} · ${c.name}`)} href="/admin/eventos"/>
            </div>
            {agenda}
          </div>

          <div style={{ ...panel, marginBottom: '14px' }}>
            <div style={title}><span>Ministérios e 2ou+</span></div>
            <div style={{ marginBottom: '14px' }}>
              <Pendencia label="Possíveis novos líderes (querem anfitriar um 2ou+)" items={data.possiveisLideres.map(m => m.name)} href="/admin/grupos" action="Ver grupos" tone="oportunidade"/>
            </div>
            <div style={{ ...grid(260), marginBottom: 0, gap: '24px' }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                {[
                  { label: 'ministérios ativos', n: data.ministerios, com: data.emMinisterio, href: '/ministerios' },
                  { label: '2ou+ ativos', n: data.grupos, com: data.emGrupo, href: '/admin/grupos' },
                ].map(x => {
                  const pct = data.ativos ? Math.round(x.com / data.ativos * 100) : 0
                  return (
                    <Link key={x.href} href={x.href} style={{ textDecoration: 'none' }}>
                      <div style={{ color: 'var(--text-1)', fontSize: '13px' }}><b style={{ fontSize: '22px', fontFamily: 'var(--font-mono)' }}>{x.n}</b> {x.label}</div>
                      <div style={{ height: '6px', background: 'var(--bg-3)', borderRadius: '99px', overflow: 'hidden', margin: '6px 0 4px' }}>
                        <div style={{ width: `${pct}%`, height: '100%', background: 'var(--brand)' }}/>
                      </div>
                      <div style={muted}>{x.com} de {data.ativos} membros participam ({pct}%)</div>
                    </Link>
                  )
                })}
              </div>
              <div>
                <div style={{ ...muted, marginBottom: '8px' }}>Maiores ministérios</div>
                {data.distribuicao.length === 0 && <div style={muted}>Nenhum membro vinculado.</div>}
                {data.distribuicao.map(m => (
                  <div key={m.name} style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
                    <span style={{ width: '110px', fontSize: '12px', color: 'var(--text-2)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{m.name}</span>
                    <div style={{ flex: 1, height: '6px', background: 'var(--bg-3)', borderRadius: '99px', overflow: 'hidden' }}>
                      <div style={{ width: `${m.value / data.distribuicao[0].value * 100}%`, height: '100%', background: 'var(--brand)' }}/>
                    </div>
                    <span style={{ ...muted, fontFamily: 'var(--font-mono)', minWidth: '22px', textAlign: 'right' }}>{m.value}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </>
      )}
    </section>
  )
}
