'use client'
import { confirmDialog, alertDialog } from '@/components/ConfirmDialog'
import Button from '@/components/ui/Button'
import Card from '@/components/ui/Card'
import Modal from '@/components/ui/Modal'
import Table from '@/components/ui/Table'
import Icon from '@/components/ui/Icon'
import PageHeader from '@/components/ui/PageHeader'
import SearchInput from '@/components/ui/SearchInput'
import StatusBadge, { ActiveBadge } from '@/components/ui/StatusBadge'
import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { useProfile } from '@/hooks/useProfile'

type Rule = {
  id: string; name: string; weekday: number; description: string | null; is_active: boolean
  frequency: 'semanal' | 'quinzenal' | 'mensal'; anchor_date: string | null; month_week: number | null; lead_days: number
  event_time: string | null; event_type_id: string | null
}
type EventType = { id: string; name: string }

const WEEKDAYS = ['Domingo','Segunda','Terça','Quarta','Quinta','Sexta','Sábado']
const FREQ_LABEL: Record<string,string> = { semanal:'Semanal', quinzenal:'Quinzenal', mensal:'Mensal' }
const WEEK_LABEL: Record<number,string> = { 1:'1ª', 2:'2ª', 3:'3ª', 4:'4ª', [-1]:'Última' }

export default function EventosRecorrentesPage() {
  const { profile, isAdmin } = useProfile()
  const [rules,    setRules]    = useState<Rule[]>([])
  const [eventTypes, setEventTypes] = useState<EventType[]>([])
  const [loading,  setLoading]  = useState(true)
  const [showForm, setShowForm] = useState(false)
  const [name,     setName]     = useState('')
  const [weekday,  setWeekday]  = useState('0')
  const [freq,     setFreq]     = useState('semanal')
  const [anchor,   setAnchor]   = useState('')
  const [monthWeek,setMonthWeek]= useState('1')
  const [leadDays, setLeadDays] = useState('2')
  const [time,     setTime]     = useState('')
  const [eventTypeId, setEventTypeId] = useState('')
  const [desc,     setDesc]     = useState('')
  const [saving,   setSaving]   = useState(false)
  const [success,  setSuccess]  = useState('')
  const [search,   setSearch]   = useState('')

  useEffect(() => { if (profile?.church_id) { load(); loadTypes() } }, [profile?.church_id])

  async function loadTypes() {
    const { data } = await createClient()
      .from('event_types').select('id, name')
      .eq('church_id', profile!.church_id)
      .eq('is_active', true)
      .order('name')
    if (data) setEventTypes(data)
  }

  async function load() {
    setLoading(true)
    const { data } = await createClient().from('recurring_events').select('*').eq('church_id', profile!.church_id).order('weekday')
    if (data) setRules(data as Rule[])
    setLoading(false)
  }

  function resetForm() {
    setName(''); setWeekday('0'); setFreq('semanal'); setAnchor(''); setMonthWeek('1'); setLeadDays('2'); setTime(''); setEventTypeId(''); setDesc('')
  }

  async function handleSave() {
    if (!name.trim()) return
    if (freq === 'quinzenal' && !anchor) { setSuccess(''); alertDialog({ title: 'Falta a data base', message: 'Para quinzenal, informe a data base' }); return }
    setSaving(true)
    await createClient().from('recurring_events').insert({
      church_id: profile!.church_id, name: name.trim(), weekday: parseInt(weekday),
      frequency: freq, anchor_date: freq === 'quinzenal' ? anchor : null,
      month_week: freq === 'mensal' ? parseInt(monthWeek) : null,
      lead_days: parseInt(leadDays) || 2, event_time: time || null,
      event_type_id: eventTypeId || null, description: desc || null,
    })
    setShowForm(false); resetForm()
    setSuccess('Regra criada!'); setTimeout(() => setSuccess(''), 3000)
    await load(); setSaving(false)
  }

  async function toggle(r: Rule) {
    if (r.is_active && !(await confirmDialog({ title: 'Desativar regra', message: `Desativar a regra "${r.name}"?`, confirmLabel: 'Desativar' }))) return
    await createClient().from('recurring_events').update({ is_active: !r.is_active }).eq('id', r.id)
    await load()
  }

  async function remove(r: Rule) {
    if (!(await confirmDialog({ title: 'Excluir regra', message: 'Excluir a regra "' + r.name + '"?', confirmLabel: 'Excluir' }))) return
    await createClient().from('recurring_events').delete().eq('id', r.id)
    setSuccess('Regra excluída!'); setTimeout(() => setSuccess(''), 3000)
    await load()
  }

  function ruleDescription(r: Rule): string {
    if (r.frequency === 'semanal') return 'Toda ' + WEEKDAYS[r.weekday]
    if (r.frequency === 'quinzenal') return 'A cada 15 dias (' + WEEKDAYS[r.weekday] + ')'
    if (r.frequency === 'mensal') return (WEEK_LABEL[r.month_week || 1] || '') + ' ' + WEEKDAYS[r.weekday] + ' do mês'
    return ''
  }

  if (loading) return <div className="ui-page"><PageHeader title="Eventos Recorrentes" /><Card className="ui-empty">Carregando...</Card></div>

  const filteredRules = rules
    .filter(r => r.name.toLowerCase().includes(search.trim().toLowerCase()))
    .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))

  return (
    <div className="ui-page">
      <PageHeader title="Eventos Recorrentes" description="Regras para gerar eventos automaticamente"
        action={isAdmin && <Button variant="primary" icon="add" onClick={() => { resetForm(); setShowForm(true) }}>Nova regra</Button>} />

      {success && <div className="ui-alert ui-alert-success" role="status"><Icon name="success" />{success}</div>}

      <div className="ui-alert ui-alert-info">
        <Icon name="info" />
        <span>Os eventos são criados automaticamente com a antecedência configurada. Para datas avulsas (ex: batismos), cadastre direto em <strong>Eventos</strong>.</span>
      </div>

      {showForm && (
        <Modal title="Nova regra recorrente" busy={saving} dirty={JSON.stringify([name, weekday, freq, anchor, monthWeek, leadDays, time, eventTypeId, desc]) !== '["","0","semanal","","1","2","","",""]'}
          onClose={() => setShowForm(false)}
          footer={<>
            <Button onClick={() => setShowForm(false)} disabled={saving}>Cancelar</Button>
            <Button variant="primary" onClick={handleSave} disabled={saving}>{saving ? 'Salvando...' : 'Criar regra'}</Button>
          </>}>
          <div className="ui-form-grid">
            <div style={{ gridColumn:'1 / -1' }}><label className="ui-label">Nome do evento *</label><input value={name} onChange={e => setName(e.target.value)} placeholder="Ex: Culto de Domingo, Curso de Líderes..."/></div>
            <div>
              <label className="ui-label">Frequência *</label>
              <select value={freq} onChange={e => setFreq(e.target.value)}>
                <option value="semanal">Semanal</option>
                <option value="quinzenal">Quinzenal (15 dias)</option>
                <option value="mensal">Mensal</option>
              </select>
            </div>
            <div>
              <label className="ui-label">Dia da semana *</label>
              <select value={weekday} onChange={e => setWeekday(e.target.value)}>
                {WEEKDAYS.map((d, i) => <option key={i} value={i}>{d}</option>)}
              </select>
            </div>
            {freq === 'quinzenal' && (
              <div>
                <label className="ui-label">Data base (1ª ocorrência) *</label>
                <input type="date" value={anchor} onChange={e => setAnchor(e.target.value)}/>
              </div>
            )}
            {freq === 'mensal' && (
              <div>
                <label className="ui-label">Qual ocorrência no mês *</label>
                <select value={monthWeek} onChange={e => setMonthWeek(e.target.value)}>
                  <option value="1">1ª do mês</option>
                  <option value="2">2ª do mês</option>
                  <option value="3">3ª do mês</option>
                  <option value="4">4ª do mês</option>
                  <option value="-1">Última do mês</option>
                </select>
              </div>
            )}
            <div>
              <label className="ui-label">Antecedência (dias)</label>
              <input type="number" min="0" value={leadDays} onChange={e => setLeadDays(e.target.value)}/>
            </div>
            <div>
              <label className="ui-label">Horário</label>
              <input type="time" value={time} onChange={e => setTime(e.target.value)}/>
            </div>
            <div>
              <label className="ui-label">Tipo de evento</label>
              <select value={eventTypeId} onChange={e => setEventTypeId(e.target.value)}>
                <option value="">— Sem tipo —</option>
                {eventTypes.map(et => <option key={et.id} value={et.id}>{et.name}</option>)}
              </select>
            </div>
            <div style={{ gridColumn:'1 / -1' }}><label className="ui-label">Descrição</label><input value={desc} onChange={e => setDesc(e.target.value)} placeholder="Opcional"/></div>
          </div>
        </Modal>
      )}

      {rules.length === 0 ? (
        <Card className="ui-empty">Nenhuma regra recorrente cadastrada.</Card>
      ) : (
        <>
          <SearchInput value={search} onChange={setSearch} placeholder="Buscar por nome..." />
          {filteredRules.length === 0 ? (
            <Card className="ui-empty">Nenhuma regra encontrada para essa busca.</Card>
          ) : (
        <Table
          rows={filteredRules}
          rowKey={r => r.id}
          dimmed={r => !r.is_active}
          columns={[
            { header: 'Nome', kind: 'primary', sortValue: r => r.name, cell: r => <>{r.name}{r.description && <div style={{ fontSize: '11px', fontWeight: 400, color: 'var(--text-3)' }}>{r.description}</div>}</> },
            { header: 'Frequência', sortValue: r => FREQ_LABEL[r.frequency], cell: r => <StatusBadge tone="info">{FREQ_LABEL[r.frequency]}</StatusBadge> },
            { header: 'Tipo', cell: r => r.event_type_id ? eventTypes.find(et => et.id === r.event_type_id)?.name || 'Tipo removido' : '—' },
            { header: 'Quando', cell: r => <>{ruleDescription(r)}{r.event_time && ` às ${r.event_time.slice(0,5)}`} · cria {r.lead_days} dia(s) antes</> },
            { header: 'Status', align: 'center', cell: r => <ActiveBadge active={r.is_active} on="Ativa" off="Pausada" /> },
            ...(isAdmin ? [{ header: 'Ações', kind: 'actions' as const, cell: (r: (typeof filteredRules)[number]) => <>
              <Button size="sm" icon={r.is_active ? 'pause' : 'play'} onClick={() => toggle(r)}>{r.is_active ? 'Pausar' : 'Ativar'}</Button>
              <Button size="sm" variant="danger" icon="delete" onClick={() => remove(r)}>Excluir</Button>
            </> }] : []),
          ]}
        />
          )}
        </>
      )}
    </div>
  )
}