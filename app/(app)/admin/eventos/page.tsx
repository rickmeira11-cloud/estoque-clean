'use client'
import { todayInSaoPaulo } from '@/lib/datas'
import Modal from '@/components/ui/Modal'
import { confirmDialog } from '@/components/ConfirmDialog'
import Table from '@/components/ui/Table'
import PageHeader from '@/components/ui/PageHeader'
import Button from '@/components/ui/Button'
import Card from '@/components/ui/Card'
import Icon from '@/components/ui/Icon'
import SearchInput from '@/components/ui/SearchInput'
import StatusBadge, { ActiveBadge } from '@/components/ui/StatusBadge'
import { useEffect, useState, useRef } from 'react'
import { createClient } from '@/lib/supabase/client'
import type { TablesInsert } from '@/lib/supabase/database.types'
import { REGRAS_UPLOAD, mensagemErroUpload } from '@/lib/upload-storage'
import { BUCKET_ANEXOS, abrirAnexo, caminhoAnexo, removerArquivoAnexo, removerArquivosDoEvento } from '@/lib/anexos-evento'
import { useProfile } from '@/hooks/useProfile'
import { mensagemDeErro } from '@/lib/erro'

type FieldType = 'number' | 'text' | 'textarea' | 'boolean' | 'date' | 'member_relation'
const FIELD_TYPE_LABEL: Record<FieldType, string> = {
  number: 'Número', text: 'Texto curto', textarea: 'Texto longo',
  boolean: 'Sim/Não', date: 'Data', member_relation: 'Relação com membros',
}
type TypeField = { id: string; event_type_id: string; field_key: string; label: string; field_type: FieldType; is_required: boolean; sort_order: number; is_active: boolean; required_after_event: boolean }
type EventType = { id: string; name: string }
type Event = { id: string; name: string; event_date: string | null; event_time: string | null; description: string | null; is_active: boolean; event_type_id: string | null; event_type?: EventType | null }
type RegisteredMember = { id: string; full_name: string }
type Attachment = { id: string; file_path: string; file_name: string; file_size: number | null; created_at: string }

const blankForm = { name: '', date: '', time: '', event_type_id: '', desc: '' }

// Orientação extra de preenchimento por campo (chave do campo do tipo de evento).
// Critério a partir de 2026-12-15: "Adultos presentes" = só a congregação; quem serve vai em "Pessoas servindo".
const FIELD_HELP: Record<string, string> = {
  adultos_presentes: 'Só a igreja. Não inclua quem está servindo (isso vai em “Pessoas servindo”). Cultos anteriores a 15/12/2026 foram registrados com quem servia incluído.',
  pessoas_servindo: 'Quantas pessoas estavam servindo (ministérios) neste culto, contadas à parte da igreja.',
}

// Sempre obrigatório, ou obrigatório a partir do dia do evento. Sem data não há "depois"
function isRequired(def: TypeField, eventDate: string) {
  return def.is_required || (def.required_after_event && !!eventDate && eventDate <= todayInSaoPaulo())
}

// Primeiro e último dia do mês corrente em São Paulo
function currentMonthRange() {
  const today = todayInSaoPaulo()
  const [year, month] = today.split('-').map(Number)
  const prefix = today.slice(0, 7)
  return { from: `${prefix}-01`, to: `${prefix}-${new Date(Date.UTC(year, month, 0)).getUTCDate()}` }
}

export default function EventosPage() {
  const { profile, isAdmin } = useProfile()
  const [events,     setEvents]     = useState<Event[]>([])
  const [eventTypes, setEventTypes] = useState<EventType[]>([])
  const [loading,    setLoading]    = useState(true)
  const [memberOptions, setMemberOptions] = useState<RegisteredMember[]>([])

  const [search,     setSearch]     = useState('')
  const [filterType, setFilterType] = useState('')
  const [filterFrom, setFilterFrom] = useState(() => currentMonthRange().from)
  const [filterTo,   setFilterTo]   = useState(() => currentMonthRange().to)

  const [showForm, setShowForm] = useState(false)
  const [editId,   setEditId]   = useState<string | null>(null)
  const [form,     setForm]     = useState(blankForm)
  const [saving,   setSaving]   = useState(false)
  const [error,    setError]    = useState<string | null>(null)
  const [flash,    setFlash]    = useState<string | null>(null)
  const snapshot = useRef('') // estado do formulário ao abrir/carregar: base para detectar alteração não salva
  // Salvar só libera com tudo carregado: campo ainda vazio seria gravado como apagado
  const [formLoading, setFormLoading] = useState(false)
  const [loadFailed,  setLoadFailed]  = useState(false)
  const [typeLoading, setTypeLoading] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)
  const formToken = useRef(0) // descarta respostas de um formulário já trocado
  const typeRequest = useRef(0) // trocas rápidas de tipo: vale só a última

  const [customFieldDefs, setCustomFieldDefs] = useState<TypeField[]>([])
  const [customValues,  setCustomValues]  = useState<Record<string, string>>({})
  const [customMembers, setCustomMembers] = useState<Record<string, string[]>>({})
  const formDirty = JSON.stringify({ form, customValues, customMembers }) !== snapshot.current
  const [memberSearch,  setMemberSearch]  = useState<Record<string, string>>({})
  const [memberResults, setMemberResults] = useState<Record<string, RegisteredMember[]>>({})

  const [attachments, setAttachments] = useState<Attachment[]>([])
  const [uploading,    setUploading]  = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [bulkBusy, setBulkBusy] = useState(false)

  useEffect(() => { if (profile?.church_id) { load(); loadTypes(); loadMemberOptions() } }, [profile?.church_id])

  function showFlash(msg: string) { setFlash(msg); setTimeout(() => setFlash(null), 3000) }

  const filteredEvents = events.filter(ev => {
    if (search.trim() && !ev.name.toLowerCase().includes(search.trim().toLowerCase())) return false
    if (filterType && ev.event_type_id !== filterType) return false
    if (filterFrom && (!ev.event_date || ev.event_date < filterFrom)) return false
    if (filterTo && (!ev.event_date || ev.event_date > filterTo)) return false
    return true
  })

  // Só age sobre o que está visível: um filtro novo nunca apaga eventos "escondidos" que ficaram marcados
  const selectedVisible = filteredEvents.filter(ev => selected.has(ev.id))
  const allVisibleSelected = filteredEvents.length > 0 && selectedVisible.length === filteredEvents.length
  const toggleOne = (id: string) => setSelected(prev => { const n = new Set(prev); if (n.has(id)) n.delete(id); else n.add(id); return n })
  const toggleAllVisible = () => setSelected(prev => {
    const n = new Set(prev)
    if (allVisibleSelected) filteredEvents.forEach(ev => n.delete(ev.id)); else filteredEvents.forEach(ev => n.add(ev.id))
    return n
  })

  async function loadTypes() {
    const { data } = await createClient()
      .from('event_types').select('id, name')
      .eq('church_id', profile!.church_id)
      .eq('is_active', true)
      .order('name')
    if (data) setEventTypes(data)
  }

  async function loadMemberOptions() {
    const { data } = await createClient().from('members').select('id, full_name').eq('church_id', profile!.church_id).eq('is_active', true).order('full_name')
    if (data) setMemberOptions(data)
  }

  async function load() {
    setLoading(true)
    const { data } = await createClient()
      .from('events').select('*, event_type:event_types(id, name)')
      .eq('church_id', profile!.church_id)
      .order('event_date', { ascending: true })
    if (data) setEvents(data as Event[])
    setLoading(false)
  }

  async function loadFieldDefs(eventTypeId: string): Promise<TypeField[]> {
    if (!eventTypeId) return []
    const { data, error: err } = await createClient()
      .from('event_type_fields').select('*')
      .eq('event_type_id', eventTypeId).eq('is_active', true)
      .order('sort_order')
    if (err) throw new Error(err.message)
    return (data || []) as TypeField[]
  }

  async function handleTypeChange(eventTypeId: string) {
    setForm(f => ({ ...f, event_type_id: eventTypeId }))
    const token = formToken.current
    const request = ++typeRequest.current
    const stale = () => token !== formToken.current || request !== typeRequest.current
    setTypeLoading(true)
    let defs: TypeField[]
    try { defs = await loadFieldDefs(eventTypeId) }
    catch (e) { if (!stale()) { setError('Não foi possível carregar os campos do tipo: ' + mensagemDeErro(e)); setLoadFailed(true); setTypeLoading(false) } return }
    if (stale()) return
    setTypeLoading(false)
    // Os valores ficam guardados por campo enquanto o formulário está aberto:
    // voltar ao tipo anterior os traz de volta. Só os campos exibidos são gravados.
    setCustomFieldDefs(defs)
  }

  function resetCustomState() {
    formToken.current++
    setFormLoading(false)
    setTypeLoading(false)
    setLoadFailed(false)
    setCustomFieldDefs([])
    setCustomValues({})
    setCustomMembers({})
    setMemberSearch({})
    setMemberResults({})
    setAttachments([])
  }

  function openNew() {
    setEditId(null)
    setForm(blankForm)
    setError(null)
    resetCustomState()
    snapshot.current = JSON.stringify({ form: blankForm, customValues: {}, customMembers: {} })
    setShowForm(true)
  }

  async function openEdit(ev: Event) {
    setEditId(ev.id)
    const initial = { name: ev.name, date: ev.event_date || '', time: ev.event_time?.slice(0,5) || '', event_type_id: ev.event_type_id || '', desc: ev.description || '' }
    setForm(initial)
    setError(null)
    resetCustomState()
    snapshot.current = JSON.stringify({ form: initial, customValues: {}, customMembers: {} })
    setShowForm(true)

    const token = formToken.current
    setFormLoading(true)
    const sb = createClient()
    try {
      const defs = await loadFieldDefs(ev.event_type_id || '')
      const [values, mems, atts] = await Promise.all([
        sb.from('event_field_values').select('*').eq('event_id', ev.id),
        sb.from('event_field_members').select('field_id, member_id').eq('event_id', ev.id),
        sb.from('event_attachments').select('*').eq('event_id', ev.id).order('created_at', { ascending: false }),
      ])
      const failed = values.error || mems.error || atts.error
      if (failed) throw new Error(failed.message)
      if (token !== formToken.current) return

      const valMap: Record<string, string> = {}
      for (const v of (values.data || [])) {
        const def = defs.find(d => d.id === v.field_id)
        if (!def) continue
        if (def.field_type === 'number')  valMap[v.field_id] = v.value_number != null ? String(v.value_number) : ''
        else if (def.field_type === 'boolean') valMap[v.field_id] = v.value_boolean ? 'true' : 'false'
        else if (def.field_type === 'date') valMap[v.field_id] = v.value_date || ''
        else valMap[v.field_id] = v.value_text || ''
      }
      const memMap: Record<string, string[]> = {}
      for (const m of (mems.data || [])) {
        memMap[m.field_id] = [...(memMap[m.field_id] || []), m.member_id]
      }
      setCustomFieldDefs(defs)
      setCustomValues(valMap)
      setCustomMembers(memMap)
      snapshot.current = JSON.stringify({ form: initial, customValues: valMap, customMembers: memMap })
      setAttachments((atts.data || []) as Attachment[])
      setFormLoading(false)
    } catch (e) {
      if (token !== formToken.current) return
      setError('Não foi possível carregar os dados do evento: ' + mensagemDeErro(e) + ' Feche e abra de novo.')
      setLoadFailed(true)
      setFormLoading(false)
    }
  }

  function setCustomValue(fieldId: string, value: string) {
    setCustomValues(v => ({ ...v, [fieldId]: value }))
  }

  function handleMemberSearch(fieldId: string, val: string) {
    setMemberSearch(s => ({ ...s, [fieldId]: val }))
    if (val.length < 2) { setMemberResults(r => ({ ...r, [fieldId]: [] })); return }
    const q = val.toLowerCase()
    const selected = customMembers[fieldId] || []
    setMemberResults(r => ({ ...r, [fieldId]: memberOptions.filter(o => o.full_name.toLowerCase().includes(q) && !selected.includes(o.id)).slice(0, 8) }))
  }

  function addMember(fieldId: string, memberId: string) {
    setCustomMembers(m => ({ ...m, [fieldId]: [...(m[fieldId] || []), memberId] }))
    setMemberSearch(s => ({ ...s, [fieldId]: '' }))
    setMemberResults(r => ({ ...r, [fieldId]: [] }))
  }

  function removeMember(fieldId: string, memberId: string) {
    setCustomMembers(m => ({ ...m, [fieldId]: (m[fieldId] || []).filter(id => id !== memberId) }))
  }

  function validateCustomFields(): string | null {
    for (const def of customFieldDefs) {
      if (!isRequired(def, form.date)) continue
      const message = def.is_required
        ? `O campo "${def.label}" é obrigatório.`
        : `O campo "${def.label}" é obrigatório a partir da data do evento (${form.date.split('-').reverse().join('/')}). Preencha para salvar.`
      if (def.field_type === 'member_relation') {
        if (!(customMembers[def.id] || []).length) return message
      } else {
        const v = customValues[def.id]
        if (v === undefined || v === '') return message
      }
    }
    return null
  }

  async function handleSave() {
    if (!form.name.trim()) { setError('Nome é obrigatório'); return }
    const customErr = validateCustomFields()
    if (customErr) { setError(customErr); return }

    setSaving(true); setError(null)
    const sb = createClient()
    const payload = {
      church_id:     profile!.church_id,
      name:          form.name.trim(),
      event_date:    form.date || null,
      event_time:    form.time || null,
      event_type_id: form.event_type_id || null,
      description:   form.desc || null,
    }

    let eventId = editId
    if (editId) {
      const { data, error: err } = await sb.from('events').update(payload).eq('id', editId).select('id')
      if (err || !data?.length) { setError(err?.message || 'O banco não confirmou a alteração do evento.'); setSaving(false); return }
    } else {
      const { data, error: err } = await sb.from('events').insert(payload).select('id').single()
      if (err) { setError(err.message); setSaving(false); return }
      eventId = data!.id
    }

    const fieldError = await saveCustomFields(sb, eventId!)
    setSaving(false)
    if (fieldError) {
      // O evento já existe: passa a editar este, para "Salvar" de novo não criar outro
      setEditId(eventId)
      setError(`O evento foi salvo, mas nem todos os campos do tipo foram gravados. ${fieldError}. Confira e clique em Salvar de novo.`)
      await load()
      return
    }

    setShowForm(false)
    await load()
    showFlash(editId ? 'Evento atualizado!' : 'Evento criado!')
  }

  // Devolve a primeira falha, ou null quando o banco confirmou tudo
  async function saveCustomFields(sb: ReturnType<typeof createClient>, eventId: string): Promise<string | null> {
    if (!customFieldDefs.length) return null
    const [values, mems] = await Promise.all([
      sb.from('event_field_values').select('field_id').eq('event_id', eventId),
      sb.from('event_field_members').select('field_id, member_id').eq('event_id', eventId),
    ])
    const readError = values.error || mems.error
    if (readError) return 'Falha ao ler os valores atuais: ' + readError.message
    const hasValue = new Set((values.data || []).map(v => v.field_id))
    const refused = 'o banco não confirmou a gravação'

    for (const def of customFieldDefs) {
      const fail = (msg?: string) => `Campo "${def.label}": ${msg || refused}`

      if (def.field_type === 'member_relation') {
        const wanted = customMembers[def.id] || []
        const current = (mems.data || []).filter(m => m.field_id === def.id).map(m => m.member_id)
        const toAdd = wanted.filter(id => !current.includes(id))
        const toRemove = current.filter(id => !wanted.includes(id))
        // Primeiro entra quem é novo; só com isso confirmado sai quem foi retirado
        if (toAdd.length) {
          const { data, error: err } = await sb.from('event_field_members')
            .insert(toAdd.map(mid => ({ event_id: eventId, field_id: def.id, member_id: mid }))).select('member_id')
          if (err || data?.length !== toAdd.length) return fail(err?.message)
        }
        if (toRemove.length) {
          const { data, error: err } = await sb.from('event_field_members').delete()
            .eq('event_id', eventId).eq('field_id', def.id).in('member_id', toRemove).select('member_id')
          if (err || data?.length !== toRemove.length) return fail(err?.message)
        }
        continue
      }

      const raw = customValues[def.id]
      if (raw === undefined || raw === '') {
        if (!hasValue.has(def.id)) continue
        const { data, error: err } = await sb.from('event_field_values').delete().eq('event_id', eventId).eq('field_id', def.id).select('field_id')
        if (err || !data?.length) return fail(err?.message)
        continue
      }
      const row: TablesInsert<'event_field_values'> = { event_id: eventId, field_id: def.id, value_text: null, value_number: null, value_boolean: null, value_date: null }
      if (def.field_type === 'number') row.value_number = Number(raw)
      else if (def.field_type === 'boolean') row.value_boolean = raw === 'true'
      else if (def.field_type === 'date') row.value_date = raw
      else row.value_text = raw
      const { data, error: err } = await sb.from('event_field_values').upsert(row, { onConflict: 'event_id,field_id' }).select('field_id')
      if (err || !data?.length) return fail(err?.message)
    }
    return null
  }

  // Só conta como feito se o banco devolver a linha: bloqueio por RLS não gera erro
  function confirmed(res: { data: unknown[] | null; error: { message: string } | null }, what: string) {
    if (!res.error && res.data?.length) return true
    const msg = `${what}: ${res.error?.message || 'o banco não confirmou a operação.'}`
    if (showForm) setError(msg)
    else setActionError(msg)
    return false
  }

  async function onDelete(ev: Event) {
    const message = `Excluir "${ev.name}"? A presença, os membros e os anexos registrados neste evento também serão apagados. As movimentações de estoque vinculadas continuam, mas ficam sem o evento.`
    if (!(await confirmDialog({ title: 'Excluir evento', message, confirmLabel: 'Excluir' }))) return
    setActionError(null)
    const sb = createClient()
    // arquivos dos anexos primeiro; se falhar, o evento (e os anexos) ficam
    const arq = await removerArquivosDoEvento(sb, profile!.church_id, ev.id)
    if ('erro' in arq) { setActionError('Não foi possível excluir o evento: ' + arq.erro); return }
    const res = await sb.from('events').delete().eq('id', ev.id).select('id')
    if (!confirmed(res, 'Não foi possível excluir o evento')) return
    await load()
    showFlash('Evento excluído!')
  }

  async function onToggle(ev: Event) {
    if (ev.is_active && !(await confirmDialog({ title: 'Desativar evento', message: `Desativar "${ev.name}"?`, confirmLabel: 'Desativar' }))) return
    setActionError(null)
    const res = await createClient().from('events').update({ is_active: !ev.is_active }).eq('id', ev.id).select('id')
    if (!confirmed(res, ev.is_active ? 'Não foi possível desativar o evento' : 'Não foi possível ativar o evento')) return
    await load()
  }

  const chunks = <T,>(list: T[], size = 100) => Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, i * size + size))

  async function onBulkDelete() {
    const targets = selectedVisible
    if (!targets.length || bulkBusy) return
    setActionError(null)
    setBulkBusy(true)
    try {
      const sb = createClient()
      const comDados = new Set<string>()
      for (const part of chunks(targets.map(e => e.id))) {
        for (const table of ['event_field_values', 'event_field_members', 'event_attachments', 'stock_movements'] as const) {
          const { data, error: err } = await sb.from(table).select('event_id').in('event_id', part)
          if (err) throw new Error('Não foi possível verificar os dados dos eventos: ' + err.message)
          ;(data || []).forEach(r => r.event_id && comDados.add(r.event_id))
        }
      }
      const datas = targets.map(e => e.event_date).filter(Boolean).sort() as string[]
      const fmt = (d: string) => new Date(d + 'T12:00:00').toLocaleDateString('pt-BR')
      const periodo = datas.length ? ` (de ${fmt(datas[0])} a ${fmt(datas[datas.length - 1])})` : ''
      const aviso = comDados.size
        ? `ATENÇÃO: ${comDados.size} deles já têm campos, presença, membros ou anexos registrados, que também serão apagados. As movimentações de estoque são mantidas, sem o vínculo com o evento.`
        : 'Nenhum deles tem dados registrados.'
      const ok = await confirmDialog({
        title: `Excluir ${targets.length} evento(s)`,
        message: `Excluir ${targets.length} evento(s)${periodo}? ${aviso} Esta ação não pode ser desfeita.`,
        confirmLabel: `Excluir ${targets.length}`,
      })
      if (!ok) return

      let removed = 0
      for (const part of chunks(targets.map(e => e.id))) {
        for (const id of part) {
          const arq = await removerArquivosDoEvento(sb, profile!.church_id, id)
          if ('erro' in arq) throw new Error('arquivos dos anexos: ' + arq.erro)
        }
        const res = await sb.from('events').delete().in('id', part).select('id')
        if (res.error) throw new Error(res.error.message)
        removed += res.data?.length || 0
      }
      setSelected(new Set())
      await load()
      if (removed < targets.length) setActionError(`Só ${removed} de ${targets.length} eventos foram excluídos. Atualize a página e confira os que sobraram.`)
      else showFlash(`${removed} evento(s) excluído(s)!`)
    } catch (e) {
      setActionError('Não foi possível excluir os eventos: ' + mensagemDeErro(e, 'erro desconhecido'))
      await load()
    } finally {
      setBulkBusy(false)
    }
  }

  async function onBulkToggle(active: boolean) {
    const targets = selectedVisible.filter(e => e.is_active !== active)
    if (!targets.length || bulkBusy) return
    if (!active && !(await confirmDialog({ title: `Desativar ${targets.length} evento(s)`, message: `Desativar ${targets.length} evento(s)?`, confirmLabel: 'Desativar' }))) return
    setActionError(null)
    setBulkBusy(true)
    try {
      let changed = 0
      for (const part of chunks(targets.map(e => e.id))) {
        const res = await createClient().from('events').update({ is_active: active }).in('id', part).select('id')
        if (res.error) throw new Error(res.error.message)
        changed += res.data?.length || 0
      }
      setSelected(new Set())
      await load()
      showFlash(`${changed} evento(s) ${active ? 'ativado(s)' : 'desativado(s)'}!`)
    } catch (e) {
      setActionError('Não foi possível alterar os eventos: ' + mensagemDeErro(e, 'erro desconhecido'))
      await load()
    } finally {
      setBulkBusy(false)
    }
  }

  async function handleUpload(file: File) {
    if (!editId || !profile) return
    setUploading(true)
    const sb = createClient()
    const path = caminhoAnexo(profile.church_id, editId, file.name)
    const { error: upErr } = await sb.storage.from(BUCKET_ANEXOS).upload(path, file)
    if (upErr) { setError(mensagemErroUpload(upErr, REGRAS_UPLOAD.anexo)); setUploading(false); return }
    const { data: inserted, error: insErr } = await sb.from('event_attachments').insert({
      event_id: editId,
      file_path: path,
      file_name: file.name,
      file_size: file.size,
      uploaded_by: profile.id,
    }).select('*').single()
    if (insErr) {
      await removerArquivoAnexo(sb, path) // nao deixa arquivo orfao se o registro falhou
      setError(insErr.message); setUploading(false); return
    }
    setAttachments(a => [inserted as Attachment, ...a])
    setUploading(false)
    if (fileInputRef.current) fileInputRef.current.value = ''
  }

  async function removeAttachment(att: Attachment) {
    if (!(await confirmDialog({ title: 'Remover anexo', message: `Remover anexo "${att.file_name}"?`, confirmLabel: 'Remover' }))) return
    setError(null)
    const sb = createClient()
    // 1o o arquivo no storage; se falhar, a linha fica e o erro aparece
    const del = await removerArquivoAnexo(sb, att.file_path)
    if ('erro' in del) { setError('Não foi possível remover o anexo: ' + del.erro); return }
    const res = await sb.from('event_attachments').delete().eq('id', att.id).select('id')
    if (!confirmed(res, 'Não foi possível remover o anexo')) return
    setAttachments(a => a.filter(x => x.id !== att.id))
  }

  return (
    <div className="ui-page ui-page-wide">
      <PageHeader title="Eventos" description="Gerencie os eventos para vincular movimentações"
        action={isAdmin && <Button variant="primary" icon="add" onClick={openNew}>Novo evento</Button>} />

      <div className="ui-filters">
        <SearchInput value={search} onChange={setSearch} placeholder="Buscar por nome..." />
        <select value={filterType} onChange={e => setFilterType(e.target.value)} aria-label="Tipo de evento">
          <option value="">Todos os tipos</option>
          {eventTypes.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
        </select>
        <input type="date" value={filterFrom} onChange={e => setFilterFrom(e.target.value)} title="De" />
        <input type="date" value={filterTo} onChange={e => setFilterTo(e.target.value)} title="Até" />
      </div>

      {showForm && (
        <Modal title={editId ? 'Editar evento' : 'Novo evento'} maxWidth="760px" busy={saving} dirty={formDirty} onClose={() => setShowForm(false)}
          footer={close => <>
            <Button onClick={close} disabled={saving}>Cancelar</Button>
            <Button variant="primary" onClick={handleSave} disabled={saving || formLoading || typeLoading || loadFailed}>{saving ? 'Salvando...' : formLoading || typeLoading ? 'Carregando...' : 'Salvar'}</Button>
          </>}>
          {error && <div ref={el => el?.scrollIntoView({ block: 'nearest' })} className="ui-alert ui-alert-danger" role="alert"><Icon name="error" />{error}</div>}

          <div className="ui-form-grid">
            <div>
              <label className="ui-label">Nome *</label>
              <input value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} placeholder="Ex: Culto Domingo, Retiro Jovens..." />
            </div>
            <div>
              <label className="ui-label">Data do evento</label>
              <input type="date" value={form.date} onChange={e => setForm(f => ({ ...f, date: e.target.value }))} />
            </div>
            <div>
              <label className="ui-label">Horário</label>
              <input type="time" value={form.time} onChange={e => setForm(f => ({ ...f, time: e.target.value }))} />
            </div>
            <div>
              <label className="ui-label">Tipo de evento</label>
              <select value={form.event_type_id} disabled={formLoading} onChange={e => handleTypeChange(e.target.value)}>
                <option value="">— Sem tipo —</option>
                {eventTypes.map(et => <option key={et.id} value={et.id}>{et.name}</option>)}
              </select>
            </div>
            <div>
              <label className="ui-label">Descrição</label>
              <input value={form.desc} onChange={e => setForm(f => ({ ...f, desc: e.target.value }))} placeholder="Opcional" />
            </div>
          </div>

          {/* Campos personalizados do tipo */}
          {customFieldDefs.length > 0 && (
            <div className="ui-divider">
              <div className="ui-sub-title" style={{ marginBottom: 'var(--space-3)' }}>Campos do tipo</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                {customFieldDefs.map(def => (
                  <div key={def.id}>
                    <label className="ui-label">{def.label}{isRequired(def, form.date) ? ' *' : ''}</label>
                    {FIELD_HELP[def.field_key] && <p className="ui-hint">{FIELD_HELP[def.field_key]}</p>}
                    {def.required_after_event && !isRequired(def, form.date) && <p className="ui-hint">Opcional por enquanto; obrigatório a partir da data do evento.</p>}
                    {def.field_type === 'number' && (
                      <input type="number" value={customValues[def.id] ?? ''} onChange={e => setCustomValue(def.id, e.target.value)} />
                    )}
                    {def.field_type === 'text' && (
                      <input type="text" value={customValues[def.id] ?? ''} onChange={e => setCustomValue(def.id, e.target.value)} />
                    )}
                    {def.field_type === 'textarea' && (
                      <textarea value={customValues[def.id] ?? ''} onChange={e => setCustomValue(def.id, e.target.value)} rows={4} style={{ resize: 'vertical' }} />
                    )}
                    {def.field_type === 'date' && (
                      <input type="date" value={customValues[def.id] ?? ''} onChange={e => setCustomValue(def.id, e.target.value)} />
                    )}
                    {def.field_type === 'boolean' && (
                      <select value={customValues[def.id] ?? ''} onChange={e => setCustomValue(def.id, e.target.value)}>
                        <option value="">— Não informado —</option>
                        <option value="true">Sim</option>
                        <option value="false">Não</option>
                      </select>
                    )}
                    {def.field_type === 'member_relation' && (
                      <div>
                        <input
                          value={memberSearch[def.id] ?? ''}
                          onChange={e => handleMemberSearch(def.id, e.target.value)}
                          placeholder="Buscar membro por nome..."
                         
                        />
                        {(memberResults[def.id] || []).length > 0 && (
                          <div style={{ marginTop: '4px', border: '1px solid var(--border)', borderRadius: '6px', overflow: 'hidden' }}>
                            {memberResults[def.id].map(o => (
                              <button key={o.id} onClick={() => addMember(def.id, o.id)} style={{ display: 'block', width: '100%', textAlign: 'left', padding: '7px 10px', background: 'var(--bg-card)', border: 'none', color: 'var(--text-1)', cursor: 'pointer', fontSize: '13px' }}>
                                {o.full_name}
                              </button>
                            ))}
                          </div>
                        )}
                        {memberSearch[def.id] && memberSearch[def.id].length >= 2 && (memberResults[def.id] || []).length === 0 && (
                          <p style={{ fontSize: '12px', color: 'var(--text-3)', marginTop: '6px' }}>
                            Nenhum resultado. <a href="/membros" style={{ color: 'var(--brand-light)' }}>Cadastre o membro primeiro</a>.
                          </p>
                        )}
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginTop: '8px' }}>
                          {(customMembers[def.id] || []).map(mid => {
                            const m = memberOptions.find(o => o.id === mid)
                            return (
                              <span key={mid} className="ui-badge ui-badge-info">
                                {m?.full_name || mid}
                                <button type="button" className="ui-chip-remove" aria-label={`Remover ${m?.full_name || mid}`} onClick={() => removeMember(def.id, mid)}><Icon name="close" size={12} /></button>
                              </span>
                            )
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Anexos */}
          {editId && (
            <div className="ui-divider">
              <div className="ui-sub-title" style={{ marginBottom: 'var(--space-3)' }}>Anexos</div>
              <input ref={fileInputRef} type="file" accept="application/pdf,image/*" disabled={uploading}
                onChange={e => { const f = e.target.files?.[0]; if (f) handleUpload(f) }}
                style={{ fontSize: '13px', color: 'var(--text-2)', marginBottom: '10px' }} />
              {uploading && <p style={{ fontSize: '12px', color: 'var(--text-3)' }}>Enviando...</p>}
              {attachments.length > 0 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  {attachments.map(att => (
                    <div key={att.id} className="ui-file-row">
                      <a href="#" onClick={e => { e.preventDefault(); abrirAnexo(createClient(), att.file_path).then(err => err && setError(err)) }}><Icon name="file" size={14} />{att.file_name}</a>
                      <Button size="sm" variant="danger" icon="delete" onClick={() => removeAttachment(att)}>Remover</Button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {formLoading && <p className="ui-description" role="status">Carregando os dados do evento...</p>}

        </Modal>
      )}

      {flash && (
        <div className="ui-alert ui-alert-success" role="status"><Icon name="success" />{flash}</div>
      )}

      {actionError && <div ref={el => el?.scrollIntoView({ block: 'nearest' })} className="ui-alert ui-alert-danger" role="alert"><Icon name="error" />{actionError}<Button size="sm" icon="close" aria-label="Fechar aviso" onClick={() => setActionError(null)} /></div>}

      {loading ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          {[1,2,3].map(i => <div key={i} style={{ height: '48px', background: 'var(--bg-3)', borderRadius: '8px', opacity: 0.6 }} />)}
        </div>
      ) : events.length === 0 ? (
        <Card className="ui-empty">Nenhum evento cadastrado ainda.</Card>
      ) : filteredEvents.length === 0 ? (
        <Card className="ui-empty">Nenhum evento encontrado para esse filtro.</Card>
      ) : (
        <>
        {isAdmin && selectedVisible.length > 0 && (
          <Card className="ui-toolbar" role="region" aria-label="Ações em massa" style={{ display: 'flex', gap: 'var(--space-2)', alignItems: 'center', flexWrap: 'wrap' }}>
            <strong>{selectedVisible.length} selecionado(s)</strong>
            <Button size="sm" onClick={() => onBulkToggle(true)} disabled={bulkBusy}>Ativar</Button>
            <Button size="sm" variant="danger" onClick={() => onBulkToggle(false)} disabled={bulkBusy}>Desativar</Button>
            <Button size="sm" variant="danger" icon="delete" onClick={onBulkDelete} disabled={bulkBusy}>{bulkBusy ? 'Processando...' : 'Excluir selecionados'}</Button>
            <Button size="sm" onClick={() => setSelected(new Set())} disabled={bulkBusy}>Limpar seleção</Button>
          </Card>
        )}
        <Table
          rows={filteredEvents}
          rowKey={ev => ev.id}
          dimmed={ev => !ev.is_active}
          columns={[
            ...(isAdmin ? [{
              header: 'Selecionar', width: '36px',
              headerNode: <input type="checkbox" aria-label="Selecionar todos os eventos listados" checked={allVisibleSelected} onChange={toggleAllVisible} disabled={bulkBusy} style={{ width: 'auto' }} />,
              cell: (ev: (typeof filteredEvents)[number]) => <input type="checkbox" aria-label={`Selecionar ${ev.name}`} checked={selected.has(ev.id)} onChange={() => toggleOne(ev.id)} disabled={bulkBusy} style={{ width: 'auto' }} />,
            }] : []),
            { header: 'Nome', kind: 'primary', sortValue: ev => ev.name, cell: ev => <>{ev.name}{ev.description && <div style={{ fontSize: '11px', fontWeight: 400, color: 'var(--text-3)' }}>{ev.description}</div>}</> },
            { header: 'Data', sortValue: ev => ev.event_date || '', cell: ev => ev.event_date ? new Date(ev.event_date + 'T12:00:00').toLocaleDateString('pt-BR') + (ev.event_time ? ` às ${ev.event_time.slice(0,5)}` : '') : '—' },
            { header: 'Tipo', sortValue: ev => ev.event_type?.name || '', cell: ev => ev.event_type ? <StatusBadge tone="info">{ev.event_type.name}</StatusBadge> : '—' },
            { header: 'Status', align: 'center', cell: ev => <ActiveBadge active={ev.is_active} /> },
            ...(isAdmin ? [{ header: 'Ações', kind: 'actions' as const, cell: (ev: (typeof filteredEvents)[number]) => <>
              <Button size="sm" onClick={() => openEdit(ev)}>Editar</Button>
              <Button size="sm" variant={ev.is_active ? 'danger' : 'secondary'} onClick={() => onToggle(ev)}>{ev.is_active ? 'Desativar' : 'Ativar'}</Button>
              <Button size="sm" variant="danger" icon="delete" onClick={() => onDelete(ev)} title="Excluir" aria-label="Excluir" />
            </> }] : []),
          ]}
        />
        </>
      )}
    </div>
  )
}
