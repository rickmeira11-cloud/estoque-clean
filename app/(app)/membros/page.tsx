'use client'
import Table from '@/components/ui/Table'
import PageHeader from '@/components/ui/PageHeader'
import Button from '@/components/ui/Button'
import Card from '@/components/ui/Card'
import Modal from '@/components/ui/Modal'
import Icon from '@/components/ui/Icon'
import SearchInput from '@/components/ui/SearchInput'
import StatusBadge, { ActiveBadge } from '@/components/ui/StatusBadge'
import { useEffect, useState, useMemo, useRef } from 'react'
import { createClient } from '@/lib/supabase/client'
import type { Json } from '@/lib/supabase/database.types'
import { useProfile } from '@/hooks/useProfile'
import { useConfirmClose } from '@/hooks/useConfirmClose'
import { confirmDialog } from '@/components/ConfirmDialog'
import { unlockConfirmOptions, restoreFromSnapshot, changedFields, auditFieldNames, filledFieldNames, mergeLocked, unlockField, memberOrigin, isAnonymized, nameMatches, anonymizeErrorMessage, type AnonymizePreview, filterMembers, distinctValues, splitMinistries, NO_FILTERS, type MemberFilters } from '@/lib/members-gestao'
import { mensagemDeErro } from '@/lib/erro'
import type { TablesInsert } from '@/lib/supabase/database.types'

type Member = {
  id: string
  full_name: string
  email: string | null
  phone: string | null
  birth_date: string | null
  birth_state: string | null
  spouse_name: string | null
  children_info: string | null
  address_street: string | null
  address_complement: string | null
  neighborhood: string | null
  city: string | null
  small_group: string | null
  wants_to_host_group: string | null
  serves_in_ministry: string | null
  wants_to_serve_other_ministry: string | null
  accepts_communication: boolean
  is_active: boolean
  submitted_at: string | null
  updated_at: string
  app_locked_fields: string[] | null
  sheet_snapshot: Json | null
  anonymized_at: string | null
}

type EditForm = {
  full_name: string
  birth_date: string
  phone: string
  neighborhood: string
  city: string
  address_street: string
  address_complement: string
  birth_state: string
  spouse_name: string
  children_info: string
  small_group: string
  wants_to_host_group: string
  serves_in_ministry: string
  wants_to_serve_other_ministry: string
  accepts_communication: boolean
  is_active: boolean
}

type CreateForm = EditForm & { email: string }

const BLANK_CREATE_FORM: CreateForm = {
  full_name: '', email: '', birth_date: '', phone: '', neighborhood: '', city: '',
  address_street: '', address_complement: '', birth_state: '', spouse_name: '',
  children_info: '', small_group: '', wants_to_host_group: '', serves_in_ministry: '',
  wants_to_serve_other_ministry: '', accepts_communication: false, is_active: true,
}

function isValidEmail(v: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim())
}

const FIELD_LABEL: Record<string, string> = {
  full_name: 'Nome', birth_date: 'Nascimento', birth_state: 'Naturalidade', spouse_name: 'Cônjuge',
  children_info: 'Filhos', address_street: 'Endereço', address_complement: 'Complemento', neighborhood: 'Bairro',
  city: 'Cidade', phone: 'Telefone', small_group: '2ou+', wants_to_host_group: 'Anfitrião de 2ou+',
  serves_in_ministry: 'Ministra em', wants_to_serve_other_ministry: 'Deseja servir em', accepts_communication: 'Aceita comunicação',
}

const MINISTRY_ROLE_LABEL: Record<string, string> = { lider: 'Líder', lider_assistente: 'Líder de Equipe', membro: 'Membro' }
const GROUP_ROLE_LABEL: Record<string, string> = { leader: 'Líder', host: 'Anfitrião', member: 'Membro' }
type MinistryLink = { ministry_id: string; ministry_name: string; role: string }
type GroupLink = { group_id: string; group_name: string; role: string }

function fmtDate(iso: string | null): string {
  if (!iso) return '—'
  const d = new Date(iso + (iso.length === 10 ? 'T12:00:00' : ''))
  return d.toLocaleDateString('pt-BR')
}

function isoToBr(iso: string): string {
  if (!iso) return ''
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})/)
  return m ? `${m[3]}/${m[2]}/${m[1]}` : iso
}

function brToIso(br: string): string {
  const m = br.match(/^(\d{2})\/(\d{2})\/(\d{4})$/)
  return m ? `${m[3]}-${m[2]}-${m[1]}` : br
}

function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime()
  const m = Math.floor(diff / 60000)
  if (m < 1)  return 'agora mesmo'
  if (m < 60) return `há ${m} min`
  const h = Math.floor(m / 60)
  if (h < 24) return `há ${h}h`
  const d = Math.floor(h / 24)
  return `há ${d} dia${d > 1 ? 's' : ''}`
}

function Avatar({ name, size = 36, inactive }: { name: string; size?: number; inactive?: boolean }) {
  const COLORS = ['#6366f1','#0f6e56','#854f0b','#185fa5','#993556','#3b6d11','#712b13','#534ab7']
  let hash = 0
  for (let i = 0; i < name.length; i++) hash = name.charCodeAt(i) + ((hash << 5) - hash)
  const bg = inactive ? '#71717a' : COLORS[Math.abs(hash) % COLORS.length]
  return (
    <div style={{ width: size, height: size, borderRadius: '50%', background: bg, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: size * 0.4, fontWeight: 700, color: '#fff', flexShrink: 0, opacity: inactive ? 0.6 : 1 }}>
      {name.charAt(0).toUpperCase()}
    </div>
  )
}

function FormField({ label, children, half }: { label: string; children: React.ReactNode; half?: boolean }) {
  return (
    <div style={{ gridColumn: half ? 'span 1' : 'span 2', marginBottom: '2px' }}>
      <label className="ui-label">{label}</label>
      {children}
    </div>
  )
}

// Filtros lado a lado: cada select divide o espaço e só quebra de linha quando não cabe
const SEL = { flex: '1 1 150px', width: 'auto', minWidth: 0 } as const

export default function MembrosPage() {
  const { profile, isAdmin } = useProfile()
  const [members,  setMembers]  = useState<Member[]>([])
  const [loading,  setLoading]  = useState(true)
  const [loadErr,  setLoadErr]  = useState<string | null>(null)
  const [search,   setSearch]   = useState('')
  const [selected, setSelected] = useState<Member | null>(null)
  const [editing,  setEditing]  = useState(false)
  const [form,     setForm]     = useState<EditForm | null>(null)
  const [saving,   setSaving]   = useState(false)
  const [saveErr,  setSaveErr]  = useState<string | null>(null)
  const [lastSync, setLastSync] = useState<string | null>(null)
  const [syncing,  setSyncing]  = useState(false)
  const [syncMsg,  setSyncMsg]  = useState<string | null>(null)
  const [showCreate, setShowCreate] = useState(false)
  const [createForm, setCreateForm] = useState<CreateForm>(BLANK_CREATE_FORM)
  const [creating,   setCreating]   = useState(false)
  const [createErr,  setCreateErr]  = useState<string | null>(null)
  const [ministryLinks, setMinistryLinks] = useState<MinistryLink[]>([])
  const [groupLinks,    setGroupLinks]    = useState<GroupLink[]>([])
  const [linksLoading,  setLinksLoading]  = useState(false)
  const [filters,   setFilters]   = useState<MemberFilters>(NO_FILTERS)
  const [linkedIds, setLinkedIds] = useState<Set<string>>(new Set())
  const [linksErr,  setLinksErr]  = useState(false)
  // Falha ao gravar o log de auditoria: a edição foi salva, mas o registro não
  const [logWarn,   setLogWarn]   = useState<string | null>(null)
  // Anonimizar membro (só admin da igreja; o banco confere de novo)
  const [anonTarget,  setAnonTarget]  = useState<Member | null>(null)
  const [anonPreview, setAnonPreview] = useState<AnonymizePreview | null>(null)
  const [anonPrevErr, setAnonPrevErr] = useState(false)
  const [anonName,    setAnonName]    = useState('')
  const [anonBusy,    setAnonBusy]    = useState(false)
  const [anonErr,     setAnonErr]     = useState<string | null>(null)

  useEffect(() => { if (profile?.church_id) load() }, [profile?.church_id])
  useEffect(() => { if (selected) loadLinks(selected.id); else { setMinistryLinks([]); setGroupLinks([]) } }, [selected?.id])

  async function loadLinks(memberId: string) {
    setLinksLoading(true)
    const sb = createClient()
    const [{ data: minData }, { data: grpData }] = await Promise.all([
      sb.from('ministry_members').select('role, ministry:ministries(id, name)').eq('member_id', memberId).eq('is_active', true),
      sb.from('small_group_members').select('role, small_group:small_groups(id, name)').eq('member_id', memberId),
    ])
    setMinistryLinks((minData || []).map((m) => ({ ministry_id: m.ministry?.id, ministry_name: m.ministry?.name || '—', role: m.role })))
    setGroupLinks((grpData || []).map((g) => ({ group_id: g.small_group?.id, group_name: g.small_group?.name || '—', role: g.role })))
    setLinksLoading(false)
  }

  async function load() {
    setLoading(true)
    setLoadErr(null)
    const sb = createClient()
    const { data, error } = await sb
      .from('members')
      .select('*')
      .eq('church_id', profile!.church_id)
      .order('full_name')
    if (error) {
      console.error('[membros] load error:', error)
      setLoadErr(error.message)
    }
    setMembers(data || [])
    const { data: runs } = await sb
      .from('audit_log')
      .select('created_at')
      .eq('church_id', profile!.church_id)
      .eq('action', 'members_synced')
      .order('created_at', { ascending: false })
      .limit(1)
    setLastSync(runs?.[0]?.created_at ?? null)

    // Quem tem vínculo ativo em ministério ou 2ou+ (para o filtro "sem vínculo")
    const [mm, gm] = await Promise.all([
      sb.from('ministry_members').select('member_id').eq('is_active', true),
      sb.from('small_group_members').select('member_id'),
    ])
    setLinksErr(!!(mm.error || gm.error))
    setLinkedIds(new Set([...(mm.data || []), ...(gm.data || [])].map((r) => r.member_id)))
    setLoading(false)
  }

  const editSnap = useRef('')
  const createDirty = showCreate && JSON.stringify(createForm) !== JSON.stringify(BLANK_CREATE_FORM)
  const editDirty = editing && !!form && JSON.stringify(form) !== editSnap.current
  const closeCreate = useConfirmClose({ dirty: createDirty, busy: creating, active: showCreate, onClose: () => setShowCreate(false) })
  const closeDetail = useConfirmClose({ dirty: editDirty, busy: saving, active: !!selected && !anonTarget, onClose: () => { setSelected(null); setEditing(false) } })
  const cancelEdit = useConfirmClose({ dirty: editDirty, busy: saving, active: false, onClose: () => setEditing(false) })

  function openEdit(m: Member) {
    const initial: EditForm = {
      full_name: m.full_name,
      birth_date: isoToBr(m.birth_date || ''),
      phone: m.phone || '',
      neighborhood: m.neighborhood || '',
      city: m.city || '',
      address_street: m.address_street || '',
      address_complement: m.address_complement || '',
      birth_state: m.birth_state || '',
      spouse_name: m.spouse_name || '',
      children_info: m.children_info || '',
      small_group: m.small_group || '',
      wants_to_host_group: m.wants_to_host_group || '',
      serves_in_ministry: m.serves_in_ministry || '',
      wants_to_serve_other_ministry: m.wants_to_serve_other_ministry || '',
      accepts_communication: m.accepts_communication,
      is_active: m.is_active,
    }
    editSnap.current = JSON.stringify(initial)
    setForm(initial)
    setEditing(true)
    setSaveErr(null)
  }

  function set(field: keyof EditForm, value: string | boolean) {
    setForm(f => f ? { ...f, [field]: value } : f)
  }

  async function handleSave() {
    if (!form || !selected || !profile) return
    setSaving(true)
    setSaveErr(null)
    const sb = createClient()

    const payload: Partial<Member> = {
      full_name: form.full_name.trim(),
      birth_date: form.birth_date.trim() ? brToIso(form.birth_date.trim()) : null,
      phone: form.phone.trim() || null,
      neighborhood: form.neighborhood.trim() || null,
      city: form.city.trim() || null,
      address_street: form.address_street.trim() || null,
      address_complement: form.address_complement.trim() || null,
      birth_state: form.birth_state.trim() || null,
      spouse_name: form.spouse_name.trim() || null,
      children_info: form.children_info.trim() || null,
      small_group: form.small_group.trim() || null,
      wants_to_host_group: form.wants_to_host_group.trim() || null,
      serves_in_ministry: form.serves_in_ministry.trim() || null,
      wants_to_serve_other_ministry: form.wants_to_serve_other_ministry.trim() || null,
      accepts_communication: form.accepts_communication,
      is_active: form.is_active,
      updated_at: new Date().toISOString(),
    }

    // Campos alterados entram em app_locked_fields: o sync deixa de sobrescrevê-los
    const changedKeys = changedFields(selected as unknown as Record<string, unknown>, payload as Record<string, unknown>)
    const locked = mergeLocked(selected.app_locked_fields, changedKeys)
    const lockChanged = locked.join() !== (selected.app_locked_fields ?? []).join()

    const { error } = await sb.from('members')
      .update(lockChanged ? { ...payload, app_locked_fields: locked } : payload)
      .eq('id', selected.id)

    if (error) {
      setSaveErr(error.message)
      setSaving(false)
      return
    }

    // Auditoria só com os nomes dos campos alterados (sem valores)
    {
      const { error: logErr } = await sb.from('audit_log').insert({
        church_id: profile.church_id,
        user_id: profile.id,
        action: 'member_updated',
        entity: 'members',
        entity_id: selected.id,
        description: `Editou membro ${selected.full_name}`,
        old_data: null,
        new_data: auditFieldNames(changedKeys),
      })
      if (logErr) setLogWarn('A edição foi salva, mas o registro no histórico (audit_log) falhou. Avise o responsável pelo sistema.')
    }

    setSaving(false)
    setEditing(false)
    setSelected(null)
    await load()
  }

  // "Voltar ao valor da planilha": remove a trava e regrava o valor do sheet_snapshot (já normalizado pelo sync).
  // Sem snapshot (membro só do app) não há valor da planilha: só a trava é removida ("Destravar campo").
  async function handleUnlock(field: string) {
    if (!selected || !profile) return
    const label = FIELD_LABEL[field] || field
    const restore = restoreFromSnapshot(selected.sheet_snapshot as Record<string, unknown> | null, field)
    if (!(await confirmDialog(unlockConfirmOptions(label, restore.ok)))) return
    const sb = createClient()
    const next = unlockField(selected.app_locked_fields, field)
    const { error } = await sb.from('members')
      .update({ app_locked_fields: next, ...(restore.ok ? { [field]: restore.value, updated_at: new Date().toISOString() } : {}) })
      .eq('id', selected.id)
    if (error) { setSaveErr(error.message); return }
    const { error: logErr } = await sb.from('audit_log').insert({
      church_id: profile.church_id, user_id: profile.id, action: 'member_unlocked', entity: 'members',
      entity_id: selected.id, description: `Removeu a trava de campo: ${field}${restore.ok ? ' (valor da planilha restaurado)' : ''}`,
      new_data: { fields: [field] },
    })
    if (logErr) setLogWarn('A trava foi removida, mas o registro no histórico (audit_log) falhou. Avise o responsável pelo sistema.')
    await load()
    setSelected(null)
  }

  async function openAnonymize(m: Member) {
    setAnonTarget(m); setAnonName(''); setAnonErr(null); setAnonPreview(null); setAnonPrevErr(false)
    const { data, error } = await createClient().rpc('members_anonymize_preview', { p_member_id: m.id })
    if (error || !data) setAnonPrevErr(true)
    else setAnonPreview(data as AnonymizePreview)
  }

  async function handleAnonymize() {
    if (!anonTarget) return
    setAnonBusy(true); setAnonErr(null)
    const { error } = await createClient().rpc('anonymize_member', { p_member_id: anonTarget.id, p_confirm_name: anonName })
    setAnonBusy(false)
    if (error) { setAnonErr(anonymizeErrorMessage(error.message)); return }
    setAnonTarget(null); setSelected(null); setEditing(false)
    await load()
  }

  function openCreate() {
    setCreateForm(BLANK_CREATE_FORM)
    setCreateErr(null)
    setShowCreate(true)
  }

  function setCreateField(field: keyof CreateForm, value: string | boolean) {
    setCreateForm(f => ({ ...f, [field]: value }))
  }

  async function handleCreate() {
    if (!profile) return
    const name = createForm.full_name.trim()
    const email = createForm.email.trim().toLowerCase()
    if (!name) { setCreateErr('Nome completo é obrigatório'); return }
    if (!email) { setCreateErr('E-mail é obrigatório'); return }
    if (!isValidEmail(email)) { setCreateErr('E-mail em formato inválido'); return }

    setCreating(true)
    setCreateErr(null)
    const sb = createClient()

    const { data: existing } = await sb
      .from('members')
      .select('id')
      .eq('church_id', profile.church_id)
      .eq('email', email)
      .maybeSingle()
    if (existing) {
      setCreateErr('Já existe um membro cadastrado com este e-mail.')
      setCreating(false)
      return
    }

    const payload: TablesInsert<'members'> = {
      church_id: profile.church_id,
      source_row_id: null,
      submitted_at: new Date().toISOString(),
      email,
      full_name: name,
      birth_date: createForm.birth_date.trim() ? brToIso(createForm.birth_date.trim()) : null,
      birth_state: createForm.birth_state.trim() || null,
      spouse_name: createForm.spouse_name.trim() || null,
      children_info: createForm.children_info.trim() || null,
      address_street: createForm.address_street.trim() || null,
      address_complement: createForm.address_complement.trim() || null,
      neighborhood: createForm.neighborhood.trim() || null,
      city: createForm.city.trim() || null,
      phone: createForm.phone.trim() || null,
      small_group: createForm.small_group.trim() || null,
      wants_to_host_group: createForm.wants_to_host_group.trim() || null,
      serves_in_ministry: createForm.serves_in_ministry.trim() || null,
      wants_to_serve_other_ministry: createForm.wants_to_serve_other_ministry.trim() || null,
      accepts_communication: createForm.accepts_communication,
      is_active: createForm.is_active,
    }

    const { data: inserted, error } = await sb.from('members').insert(payload).select('id').single()

    if (error) {
      setCreateErr(error.code === '23505' ? 'Já existe um membro cadastrado com este e-mail.' : error.message)
      setCreating(false)
      return
    }

    {
      const { error: logErr } = await sb.from('audit_log').insert({
        church_id: profile.church_id,
        user_id: profile.id,
        action: 'member_created',
        entity: 'members',
        entity_id: inserted!.id,
        description: `Cadastrou manualmente o membro ${name}`,
        old_data: null,
        new_data: auditFieldNames(filledFieldNames(payload)),
      })
      if (logErr) setLogWarn('O membro foi cadastrado, mas o registro no histórico (audit_log) falhou. Avise o responsável pelo sistema.')
    }

    setCreating(false)
    setShowCreate(false)
    await load()
  }

  async function handleSync() {
    setSyncing(true)
    setSyncMsg(null)
    try {
      const res = await fetch('/api/members/sync', { method: 'POST', credentials: 'same-origin' })
      const json = await res.json()
      if (!json.ok) {
        setSyncMsg('Erro: ' + (json.error || 'falha desconhecida'))
      } else {
        const { inserted = 0, updated = 0, unchanged = 0, conflicts = 0, skipped = 0, total = 0 } = json
        setSyncMsg(`Concluído — ${inserted} novo(s), ${updated} atualizado(s), ${unchanged} sem mudança, ${conflicts} conflito(s), ${skipped} pulado(s). Total: ${total}`)
        await load()
      }
    } catch (e) {
      setSyncMsg('Erro de rede: ' + mensagemDeErro(e))
    } finally {
      setSyncing(false)
      setTimeout(() => setSyncMsg(null), 8000)
    }
  }

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim()
    return filterMembers(members, filters, linkedIds).filter(m =>
      !q ||
      m.full_name.toLowerCase().includes(q) ||
      (m.neighborhood || '').toLowerCase().includes(q) ||
      (m.serves_in_ministry || '').toLowerCase().includes(q)
    )
  }, [members, search, filters, linkedIds])

  const bairros = useMemo(() => distinctValues(members.map(m => m.neighborhood)), [members])
  const grupos = useMemo(() => distinctValues(members.map(m => m.small_group)), [members])
  const ministerios = useMemo(() => distinctValues(members.flatMap(m => splitMinistries(m.serves_in_ministry))), [members])
  const filtering = JSON.stringify(filters) !== JSON.stringify(NO_FILTERS)
  const setFilter = <K extends keyof MemberFilters>(k: K, v: MemberFilters[K]) => setFilters(f => ({ ...f, [k]: v }))

  const activeCount = members.filter(m => m.is_active).length

  return (
    <div className="ui-page ui-page-wide">

      {/* Cabeçalho */}
      <PageHeader title="Membros" description={loading ? undefined : lastSync ? `Último sync ${timeAgo(lastSync)}` : 'Último sync: ainda sem registro'}
        action={isAdmin && <div className="ui-head-actions">
          <Button icon="add" onClick={openCreate}>Novo membro</Button>
          <Button variant="primary" icon="sync" className={syncing ? 'ui-spin' : ''} onClick={handleSync} disabled={syncing}>{syncing ? 'Sincronizando...' : 'Sincronizar agora'}</Button>
        </div>} />
      {!loading && (
        <div className="ui-title-row">
          <StatusBadge tone="success">{activeCount} ativo{activeCount !== 1 ? 's' : ''}</StatusBadge>
          {members.length !== activeCount && <StatusBadge tone="neutral">{members.length - activeCount} inativo{members.length - activeCount !== 1 ? 's' : ''}</StatusBadge>}
        </div>
      )}

      {/* Toast sync */}
      {syncMsg && (
        <div className={`ui-alert ${syncMsg.startsWith('Erro') ? 'ui-alert-danger' : 'ui-alert-success'}`} role="status">
          <Icon name={syncMsg.startsWith('Erro') ? 'error' : 'success'} />
          {syncMsg}
        </div>
      )}

      {logWarn && (
        <div className="ui-alert ui-alert-danger" role="alert">
          <Icon name="error" />
          {logWarn}
          <Button size="sm" onClick={() => setLogWarn(null)}>Ok</Button>
        </div>
      )}
      {linksErr && <div className="ui-alert ui-alert-danger" role="alert">Não foi possível ler os vínculos: o filtro "sem vínculo" pode estar incompleto.</div>}

      {/* Busca */}
      <div className="ui-input-row ui-mb">
        <SearchInput value={search} onChange={setSearch} placeholder="Buscar por nome, bairro ou ministério..." />
        {search && <Button icon="close" aria-label="Limpar busca" onClick={() => setSearch('')} />}
      </div>

      {/* Filtros */}
      <div className="ui-input-row ui-mb" style={{ flexWrap: 'wrap', alignItems: 'center' }}>
        <select style={SEL} aria-label="Status" value={filters.status} onChange={e => setFilter('status', e.target.value as MemberFilters['status'])}>
          <option value="todos">Todos os status</option>
          <option value="ativos">Ativos</option>
          <option value="inativos">Inativos</option>
        </select>
        <select style={SEL} aria-label="Bairro" value={filters.bairro} onChange={e => setFilter('bairro', e.target.value)}>
          <option value="">Todos os bairros</option>
          {bairros.map(b => <option key={b} value={b}>{b}</option>)}
        </select>
        <select style={SEL} aria-label="2ou+" value={filters.grupo} onChange={e => setFilter('grupo', e.target.value)}>
          <option value="">Todos os 2ou+</option>
          <option value="__sem__">Sem 2ou+</option>
          {grupos.map(g => <option key={g} value={g}>{g}</option>)}
        </select>
        <select style={SEL} aria-label="Ministério" value={filters.ministerio} onChange={e => setFilter('ministerio', e.target.value)}>
          <option value="">Todos os ministérios</option>
          {ministerios.map(g => <option key={g} value={g}>{g}</option>)}
        </select>
        <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '13px', whiteSpace: 'nowrap', flexShrink: 0 }}>
          <input type="checkbox" style={{ width: 'auto', flex: 'none' }} checked={filters.semVinculo} onChange={e => setFilter('semVinculo', e.target.checked)} />
          Sem vínculo
        </label>
        {filtering && <Button size="sm" icon="close" onClick={() => setFilters(NO_FILTERS)}>Limpar filtros</Button>}
        {!loading && <span style={{ fontSize: '12px', color: 'var(--text-3)' }}>{filtered.length} de {members.length}</span>}
      </div>

      {/* Erro de leitura */}
      {loadErr && <div className="ui-alert ui-alert-danger" role="alert">Erro ao carregar: {loadErr}</div>}

      {/* Tabela */}
      {loading ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          {[1,2,3,4,5].map(i => <div key={i} style={{ height: '48px', background: 'var(--bg-3)', borderRadius: 'var(--radius-sm)', opacity: 0.6 }}/>)}
        </div>
      ) : filtered.length === 0 ? (
        <Card className="ui-empty">
          {search || filtering ? 'Nenhum membro com esses filtros.' : 'Nenhum membro cadastrado. Clique em "Sincronizar agora" para importar.'}
        </Card>
      ) : (
        <Table
          rows={filtered}
          rowKey={m => m.id}
          dimmed={m => !m.is_active}
          onRowClick={m => { setSelected(m); setEditing(false); setSaveErr(null) }}
          columns={[
            { header: 'Foto', kind: 'avatar', cell: m => <Avatar name={m.full_name} size={32} inactive={!m.is_active}/> },
            { header: 'Nome', kind: 'primary', sortValue: m => m.full_name, cell: m => <>{m.full_name}{memberOrigin(m) === 'so_app' && <> <StatusBadge tone="neutral">só no app</StatusBadge></>}{m.email && <div style={{ fontSize: '11px', fontWeight: 400, color: 'var(--text-3)' }}>{m.email}</div>}</> },
            { header: 'Bairro', sortValue: m => m.neighborhood || '', cell: m => m.neighborhood || '—' },
            { header: 'Telefone', cell: m => m.phone || '—' },
            { header: 'Ministério', sortValue: m => m.serves_in_ministry || '', cell: m => m.serves_in_ministry ? m.serves_in_ministry.split(',')[0].trim() : '—' },
            { header: 'Status', align: 'center', cell: m => isAnonymized(m) ? <StatusBadge tone="neutral">Anonimizado</StatusBadge> : <ActiveBadge active={m.is_active} /> },
            { header: 'Ações', kind: 'actions', cell: m => <Button size="sm" onClick={() => { setSelected(m); setEditing(false); setSaveErr(null) }}>Ver</Button> },
          ]}
        />
      )}

      {/* Modal de detalhe / edição */}
      {selected && (
        <div style={{ position: 'fixed', inset: 0, background: 'var(--overlay)', backdropFilter: 'blur(8px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100, padding: '20px' }}
          onMouseDown={e => { if (e.target === e.currentTarget) closeDetail() }}>
          <Card className="ui-modal">

            {/* Header do modal */}
            <div className="ui-modal-head">
              <Avatar name={selected.full_name} size={48} inactive={!selected.is_active}/>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: '16px', fontWeight: '700', color: 'var(--text-1)' }}>{selected.full_name}</div>
                <div style={{ fontSize: '12px', color: 'var(--text-3)', marginTop: '2px' }}>
                  {selected.email}
                  {selected.submitted_at && <> · Cadastro: {fmtDate(selected.submitted_at)}</>}
                  {memberOrigin(selected) === 'so_app' && <> · Origem: só no app (nunca veio da planilha)</>}
                </div>
              </div>
              <div style={{ display: 'flex', gap: '8px', flexShrink: 0 }}>
                {isAdmin && !editing && !isAnonymized(selected) && (
                  <Button variant="primary" size="sm" icon="edit" onClick={() => openEdit(selected)}>Editar</Button>
                )}
                {isAdmin && !editing && !isAnonymized(selected) && (
                  <Button variant="danger" size="sm" onClick={() => openAnonymize(selected)}>Anonimizar</Button>
                )}
                <Button size="sm" icon="close" aria-label="Fechar" onClick={closeDetail} />
              </div>
            </div>

            {/* Corpo */}
            <div className="ui-modal-body">
              {!editing ? (
                // Modo leitura
                <>
                  <div className="form-2col" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0 20px' }}>
                    {[
                      ['Telefone', selected.phone],
                      ['Bairro', selected.neighborhood],
                      ['Cidade', selected.city],
                      ['Endereço', [selected.address_street, selected.address_complement].filter(Boolean).join(', ')],
                      ['Naturalidade', selected.birth_state],
                      ['Nascimento', fmtDate(selected.birth_date)],
                      ['Cônjuge', selected.spouse_name],
                      ['Filhos', selected.children_info],
                      ['2OU+', selected.small_group],
                      ['Ministra em', selected.serves_in_ministry],
                      ['Deseja servir em', selected.wants_to_serve_other_ministry],
                      ['Anfitrião de 2ou+', selected.wants_to_host_group],
                    ].map(([label, val]) => val ? (
                      <div key={label as string} style={{ marginBottom: '10px' }}>
                        <div className="ui-label">{label}</div>
                        <div style={{ fontSize: '13px', color: 'var(--text-1)' }}>{val}</div>
                      </div>
                    ) : null)}
                  </div>
                  <div style={{ marginTop: '12px', display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                    {selected.accepts_communication && <StatusBadge tone="info">Aceita comunicação</StatusBadge>}
                    {isAnonymized(selected) ? <StatusBadge tone="neutral">Anonimizado em {fmtDate(selected.anonymized_at)}</StatusBadge> : <ActiveBadge active={selected.is_active} />}
                  </div>
                  {isAnonymized(selected) && (
                    <div style={{ marginTop: '10px', fontSize: '12px', color: 'var(--text-3)' }}>Os dados pessoais foram apagados e o e-mail está bloqueado para novos cadastros e para o sync. Não é possível editar.</div>
                  )}
                  {(selected.app_locked_fields?.length ?? 0) > 0 && (
                    <div style={{ marginTop: '14px', paddingTop: '12px', borderTop: '1px solid var(--border)' }}>
                      <div className="ui-sub-title" style={{ marginBottom: 'var(--space-2)' }}>Editado no app</div>
                      <div style={{ fontSize: '11px', color: 'var(--text-3)', marginBottom: '6px' }}>A planilha não sobrescreve estes campos.</div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                        {selected.app_locked_fields!.map(f => (
                          <div key={f} style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px' }}>
                            <StatusBadge tone="warning">editado no app</StatusBadge>
                            <span style={{ flex: 1 }}>{FIELD_LABEL[f] || f}</span>
                            {isAdmin && !isAnonymized(selected) && <Button size="sm" onClick={() => handleUnlock(f)}>{memberOrigin(selected) === 'so_app' ? 'Destravar campo' : 'Voltar ao valor da planilha'}</Button>}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                  <div style={{ marginTop: '12px', fontSize: '11px', color: 'var(--text-3)' }}>Atualizado {timeAgo(selected.updated_at)}</div>

                  {/* Vínculos atuais (somente leitura) */}
                  <div style={{ marginTop: '18px', paddingTop: '14px', borderTop: '1px solid var(--border)' }}>
                    <div className="ui-sub-title" style={{ marginBottom: 'var(--space-2)' }}>Vínculos atuais</div>
                    {linksLoading ? (
                      <div style={{ fontSize: '12px', color: 'var(--text-3)' }}>Carregando...</div>
                    ) : ministryLinks.length === 0 && groupLinks.length === 0 ? (
                      <div style={{ fontSize: '12px', color: 'var(--text-3)' }}>Nenhum vínculo registrado.</div>
                    ) : (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                        {ministryLinks.length > 0 && (
                          <div>
                            <div style={{ fontSize: '10px', color: 'var(--text-3)', marginBottom: '4px' }}>Ministérios</div>
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                              {ministryLinks.map((l, i) => (
                                <a key={i} href="/ministerios" className="ui-badge ui-badge-info">
                                  {l.ministry_name}{l.role && ` · ${MINISTRY_ROLE_LABEL[l.role] || l.role}`}
                                </a>
                              ))}
                            </div>
                          </div>
                        )}
                        {groupLinks.length > 0 && (
                          <div>
                            <div style={{ fontSize: '10px', color: 'var(--text-3)', marginBottom: '4px' }}>2ou+</div>
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                              {groupLinks.map((l, i) => (
                                <a key={i} href="/admin/grupos" className="ui-badge ui-badge-success">
                                  {l.group_name}{l.role && ` · ${GROUP_ROLE_LABEL[l.role] || l.role}`}
                                </a>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </>
              ) : form && (
                // Modo edição
                <>
                  {saveErr && <div className="ui-alert ui-alert-danger" role="alert">Erro: {saveErr}</div>}

                  <div className="form-2col" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px 16px' }}>
                    <FormField label="Nome completo">
                      <input value={form.full_name} onChange={e => set('full_name', e.target.value)}/>
                    </FormField>
                    <FormField label="Telefone" half>
                      <input value={form.phone} onChange={e => set('phone', e.target.value)}/>
                    </FormField>
                    <FormField label="Bairro" half>
                      <input value={form.neighborhood} onChange={e => set('neighborhood', e.target.value)}/>
                    </FormField>
                    <FormField label="Cidade" half>
                      <input value={form.city} onChange={e => set('city', e.target.value)}/>
                    </FormField>
                    <FormField label="Rua / Endereço" half>
                      <input value={form.address_street} onChange={e => set('address_street', e.target.value)}/>
                    </FormField>
                    <FormField label="Complemento" half>
                      <input value={form.address_complement} onChange={e => set('address_complement', e.target.value)}/>
                    </FormField>
                    <FormField label="Nascimento (DD/MM/AAAA)" half>
                      <input value={form.birth_date} onChange={e => set('birth_date', e.target.value)} placeholder="ex: 20/05/1990"/>
                    </FormField>
                    <FormField label="Naturalidade" half>
                      <input value={form.birth_state} onChange={e => set('birth_state', e.target.value)}/>
                    </FormField>
                    <FormField label="Cônjuge" half>
                      <input value={form.spouse_name} onChange={e => set('spouse_name', e.target.value)}/>
                    </FormField>
                    <FormField label="Filhos">
                      <input value={form.children_info} onChange={e => set('children_info', e.target.value)}/>
                    </FormField>
                    <FormField label="2ou+">
                      <input value={form.small_group} onChange={e => set('small_group', e.target.value)}/>
                    </FormField>
                    <FormField label="Ministra em">
                      <input value={form.serves_in_ministry} onChange={e => set('serves_in_ministry', e.target.value)}/>
                    </FormField>
                    <FormField label="Deseja servir em">
                      <input value={form.wants_to_serve_other_ministry} onChange={e => set('wants_to_serve_other_ministry', e.target.value)}/>
                    </FormField>
                    <FormField label="Deseja ser anfitrião de 2ou+?">
                      <select value={form.wants_to_host_group} onChange={e => set('wants_to_host_group', e.target.value)}>
                        <option value="">Não informado</option>
                        <option value="Sim">Sim</option>
                        <option value="Não">Não</option>
                      </select>
                    </FormField>

                    {/* Toggles */}
                    <div style={{ gridColumn: 'span 2', display: 'flex', gap: '24px', marginTop: '4px' }}>
                      {[
                        { field: 'accepts_communication' as const, label: 'Aceita comunicação' },
                        { field: 'is_active' as const, label: 'Membro ativo' },
                      ].map(({ field, label }) => (
                        <label key={field} style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '13px', color: 'var(--text-1)' }}>
                          <div onClick={() => set(field, !form[field])} style={{ width: '36px', height: '20px', borderRadius: '10px', background: form[field] ? 'var(--brand)' : 'var(--bg-3)', border: '1px solid ' + (form[field] ? 'var(--brand)' : 'var(--border)'), position: 'relative', cursor: 'pointer', flexShrink: 0, transition: 'background 0.15s' }}>
                            <div style={{ position: 'absolute', top: '2px', left: form[field] ? '17px' : '2px', width: '14px', height: '14px', borderRadius: '50%', background: '#fff', transition: 'left 0.15s' }}/>
                          </div>
                          {label}
                        </label>
                      ))}
                    </div>
                  </div>
                </>
              )}
            </div>

            {/* Footer do modal (modo edição) */}
            {editing && form && (
              <div className="ui-actions ui-modal-foot">
                <Button onClick={cancelEdit} disabled={saving}>Cancelar</Button>
                <Button variant="primary" onClick={handleSave} disabled={saving || !form.full_name.trim()}>{saving ? 'Salvando...' : 'Salvar alterações'}</Button>
              </div>
            )}
          </Card>
        </div>
      )}

      {/* Modal de cadastro manual */}
      {showCreate && (
        <div style={{ position: 'fixed', inset: 0, background: 'var(--overlay)', backdropFilter: 'blur(8px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100, padding: '20px' }}
          onMouseDown={e => { if (e.target === e.currentTarget) closeCreate() }}>
          <Card className="ui-modal">

            <div className="ui-modal-head">
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: '16px', fontWeight: '700', color: 'var(--text-1)' }}>Novo membro</div>
                <div style={{ fontSize: '12px', color: 'var(--text-3)', marginTop: '2px' }}>Cadastro manual (fora da sincronização de planilha)</div>
              </div>
              <Button size="sm" icon="close" aria-label="Fechar" onClick={closeCreate} />
            </div>

            <div className="ui-modal-body">
              {createErr && <div className="ui-alert ui-alert-danger" role="alert">Erro: {createErr}</div>}

              <div className="form-2col" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px 16px' }}>
                <FormField label="Nome completo">
                  <input value={createForm.full_name} onChange={e => setCreateField('full_name', e.target.value)}/>
                </FormField>
                <FormField label="E-mail">
                  <input value={createForm.email} onChange={e => setCreateField('email', e.target.value)} placeholder="email@exemplo.com"/>
                </FormField>
                <FormField label="Telefone" half>
                  <input value={createForm.phone} onChange={e => setCreateField('phone', e.target.value)}/>
                </FormField>
                <FormField label="Bairro" half>
                  <input value={createForm.neighborhood} onChange={e => setCreateField('neighborhood', e.target.value)}/>
                </FormField>
                <FormField label="Cidade" half>
                  <input value={createForm.city} onChange={e => setCreateField('city', e.target.value)}/>
                </FormField>
                <FormField label="Rua / Endereço" half>
                  <input value={createForm.address_street} onChange={e => setCreateField('address_street', e.target.value)}/>
                </FormField>
                <FormField label="Complemento" half>
                  <input value={createForm.address_complement} onChange={e => setCreateField('address_complement', e.target.value)}/>
                </FormField>
                <FormField label="Nascimento (DD/MM/AAAA)" half>
                  <input value={createForm.birth_date} onChange={e => setCreateField('birth_date', e.target.value)} placeholder="ex: 20/05/1990"/>
                </FormField>
                <FormField label="Naturalidade" half>
                  <input value={createForm.birth_state} onChange={e => setCreateField('birth_state', e.target.value)}/>
                </FormField>
                <FormField label="Cônjuge" half>
                  <input value={createForm.spouse_name} onChange={e => setCreateField('spouse_name', e.target.value)}/>
                </FormField>
                <FormField label="Filhos">
                  <input value={createForm.children_info} onChange={e => setCreateField('children_info', e.target.value)}/>
                </FormField>
                <FormField label="2ou+">
                  <input value={createForm.small_group} onChange={e => setCreateField('small_group', e.target.value)}/>
                </FormField>
                <FormField label="Ministra em">
                  <input value={createForm.serves_in_ministry} onChange={e => setCreateField('serves_in_ministry', e.target.value)}/>
                </FormField>
                <FormField label="Deseja servir em">
                  <input value={createForm.wants_to_serve_other_ministry} onChange={e => setCreateField('wants_to_serve_other_ministry', e.target.value)}/>
                </FormField>
                <FormField label="Deseja ser anfitrião de 2ou+?">
                  <select value={createForm.wants_to_host_group} onChange={e => setCreateField('wants_to_host_group', e.target.value)}>
                    <option value="">Não informado</option>
                    <option value="Sim">Sim</option>
                    <option value="Não">Não</option>
                  </select>
                </FormField>

                <div style={{ gridColumn: 'span 2', display: 'flex', gap: '24px', marginTop: '4px' }}>
                  {[
                    { field: 'accepts_communication' as const, label: 'Aceita comunicação' },
                    { field: 'is_active' as const, label: 'Membro ativo' },
                  ].map(({ field, label }) => (
                    <label key={field} style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '13px', color: 'var(--text-1)' }}>
                      <div onClick={() => setCreateField(field, !createForm[field])} style={{ width: '36px', height: '20px', borderRadius: '10px', background: createForm[field] ? 'var(--brand)' : 'var(--bg-3)', border: '1px solid ' + (createForm[field] ? 'var(--brand)' : 'var(--border)'), position: 'relative', cursor: 'pointer', flexShrink: 0, transition: 'background 0.15s' }}>
                        <div style={{ position: 'absolute', top: '2px', left: createForm[field] ? '17px' : '2px', width: '14px', height: '14px', borderRadius: '50%', background: '#fff', transition: 'left 0.15s' }}/>
                      </div>
                      {label}
                    </label>
                  ))}
                </div>
              </div>
            </div>

            <div className="ui-actions ui-modal-foot">
              <Button onClick={closeCreate} disabled={creating}>Cancelar</Button>
              <Button variant="primary" onClick={handleCreate} disabled={creating || !createForm.full_name.trim() || !createForm.email.trim()}>{creating ? 'Salvando...' : 'Cadastrar membro'}</Button>
            </div>
          </Card>
        </div>
      )}


      {/* Modal de anonimização */}
      {anonTarget && (
        <Modal title="Anonimizar membro" subtitle={anonTarget.full_name} maxWidth="560px" busy={anonBusy} onClose={() => setAnonTarget(null)}
          footer={<>
            <Button onClick={() => setAnonTarget(null)} disabled={anonBusy}>Cancelar</Button>
            <Button variant="danger" onClick={handleAnonymize} disabled={anonBusy || !nameMatches(anonName, anonTarget.full_name)}>{anonBusy ? 'Anonimizando...' : 'Anonimizar definitivamente'}</Button>
          </>}>
          <div className="ui-alert ui-alert-danger" role="alert"><Icon name="error" />Não dá para desfazer.</div>
          <div style={{ fontSize: '13px', color: 'var(--text-1)', marginBottom: '12px' }}>
            <strong>O que será apagado:</strong> nome, e-mail, telefone, endereço, bairro, cidade, nascimento, naturalidade, cônjuge, filhos, 2ou+, ministérios informados, o valor da planilha guardado (snapshot) e as travas de campo; a foto e a biografia nos ministérios; e os valores gravados no histórico (audit_log) deste membro. A aceitação de comunicação e o status ativo passam a &quot;não&quot;.
          </div>
          <div style={{ fontSize: '13px', color: 'var(--text-1)', marginBottom: '12px' }}>
            <strong>O que continua:</strong> o registro em si (id, igreja, data de criação), os vínculos com ministérios e 2ou+ (sem nome) e, no histórico, só a ação e a data. O e-mail entra numa lista de bloqueio (guardado só como código), para o sync e o cadastro manual não recriarem o membro.
          </div>
          <div className="ui-alert ui-alert-warning" role="status"><Icon name="error" />A linha deste membro na planilha NÃO é apagada pelo app. Apague-a manualmente na planilha, fora do app.</div>
          <div style={{ fontSize: '12px', color: 'var(--text-3)', marginBottom: '12px' }}>
            {anonPrevErr ? 'Não foi possível conferir contas de acesso e cadastros da loja com o mesmo e-mail.'
              : !anonPreview ? 'Conferindo contas de acesso e cadastros da loja com o mesmo e-mail...'
              : <>Com o mesmo e-mail: {anonPreview.profiles_ativos} conta(s) de acesso ativa(s) (de {anonPreview.profiles_total}) e {anonPreview.store_people} cadastro(s) da loja. Estes não são alterados.{anonPreview.profiles_ativos > 0 && <> <strong>Desative a conta de acesso antes de anonimizar.</strong></>}</>}
          </div>
          <label className="ui-label" htmlFor="anon-nome">Digite o nome completo do membro para confirmar</label>
          <input id="anon-nome" value={anonName} onChange={e => setAnonName(e.target.value)} autoComplete="off" disabled={anonBusy} />
          {anonErr && <div className="ui-alert ui-alert-danger" role="alert" style={{ marginTop: '12px' }}><Icon name="error" />{anonErr}</div>}
        </Modal>
      )}
    </div>
  )
}
