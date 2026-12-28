'use client'
import { confirmDialog } from '@/components/ConfirmDialog'
import { useConfirmClose } from '@/hooks/useConfirmClose'
import Table from '@/components/ui/Table'
import PageHeader from '@/components/ui/PageHeader'
import Button from '@/components/ui/Button'
import Card from '@/components/ui/Card'
import Icon from '@/components/ui/Icon'
import SearchInput from '@/components/ui/SearchInput'
import StatusBadge, { ActiveBadge } from '@/components/ui/StatusBadge'
import { useEffect, useState, useRef } from 'react'
import { createClient } from '@/lib/supabase/client'
import type { TablesUpdate } from '@/lib/supabase/database.types'
import { REGRAS_UPLOAD, mensagemErroUpload } from '@/lib/upload-storage'
import { useProfile } from '@/hooks/useProfile'

type MemberRole = 'lider' | 'lider_assistente' | 'membro'
const ROLE_LABEL: Record<MemberRole, string> = { lider: 'Líder', lider_assistente: 'Líder de Equipe', membro: 'Membro' }
const ROLE_ORDER: Record<MemberRole, number> = { lider: 0, lider_assistente: 1, membro: 2 }

type MinMember = { id: string; name: string; role: MemberRole; photo_url: string | null; bio: string | null; phone: string | null; email: string | null; is_active: boolean; member_id: string }
type MinUpdate =
  | { table: 'ministries'; values: TablesUpdate<'ministries'> }
  | { table: 'ministry_members'; values: TablesUpdate<'ministry_members'> }
type Ministry = { id: string; name: string; description: string | null; meeting_schedule: string | null; location: string | null; cover_image_url: string | null; is_active: boolean; members?: MinMember[] }
type RegisteredMember = { id: string; full_name: string }

const COLORS = ['#6366f1','#0f6e56','#854f0b','#712b13','#444441','#185fa5','#3b6d11','#993556']
function getColor(name: string) { let h = 0; for (let i = 0; i < name.length; i++) h = name.charCodeAt(i) + ((h << 5) - h); return COLORS[Math.abs(h) % COLORS.length] }

function Avatar({ name, photo, size = 36 }: { name: string; photo: string | null; size?: number }) {
  return (
    <div style={{ width: size, height: size, borderRadius: '50%', overflow: 'hidden', flexShrink: 0, background: getColor(name), display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: size * 0.38, fontWeight: 600, color: '#fff' }}>
      {photo ? <img src={photo} alt={name} style={{ width: '100%', height: '100%', objectFit: 'cover' }}/> : name.charAt(0).toUpperCase()}
    </div>
  )
}

const blankMin = { name: '', description: '', meeting_schedule: '', location: '' }
const blankMem = { member_id: '', role: 'membro' as MemberRole, bio: '', photo_url: null as string | null }

export default function MinisteriosAdminPage() {
  const { profile, isAdmin, loading: profileLoading } = useProfile()
  const [ministries, setMinistries] = useState<Ministry[]>([])
  const [loading, setLoading] = useState(true)
  const [selected, setSelected] = useState<Ministry | null>(null)
  const [showMinForm, setShowMinForm] = useState(false)
  const [showMemForm, setShowMemForm] = useState(false)
  const [editMemId, setEditMemId] = useState<string | null>(null)
  const [editMinId, setEditMinId] = useState<string | null>(null)
  const [minForm, setMinForm] = useState(blankMin)
  const [memForm, setMemForm] = useState(blankMem)
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState(false)
  const formRef  = useRef(null)
  const firstRef = useRef<HTMLInputElement>(null)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)
  const [viewMode, setViewMode] = useState<'lista' | 'painel' | 'membros'>('lista')
  const [search, setSearch] = useState('')
  const photoRef = useRef<HTMLInputElement>(null)
  const modalPhotoRef = useRef<HTMLInputElement>(null)
  const [modalPhotoPreview, setModalPhotoPreview] = useState<string | null>(null)

  // Busca de membro cadastrado
  const [memberSearch, setMemberSearch] = useState('')
  const [memberOptions, setMemberOptions] = useState<RegisteredMember[]>([])
  const [memberResults, setMemberResults] = useState<RegisteredMember[]>([])
  const [selectedMemberName, setSelectedMemberName] = useState('')
  const [showDropdown, setShowDropdown] = useState(false)

  // Em tela estreita o painel fica abaixo da lista: rola até ele ao selecionar
  useEffect(() => {
    if (selected?.id && window.matchMedia('(max-width: 768px)').matches) {
      document.getElementById('min-detalhe')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
  }, [selected?.id])

  useEffect(() => {
    if (profile?.church_id) {
      load()
      loadMemberOptions()
    }
  }, [profile?.church_id])

  async function load() {
    setLoading(true)
    const sb = createClient()
    const { data: mins } = await sb.from('ministries').select('*').eq('church_id', profile!.church_id).order('name')
    if (mins) {
      const withMembers = await Promise.all(mins.map(async m => {
        const { data: members } = await sb.from('ministry_members').select('*').eq('ministry_id', m.id).order('role').returns<MinMember[]>()
        return { ...m, members: (members || []).sort((a: MinMember, b: MinMember) => ROLE_ORDER[a.role] - ROLE_ORDER[b.role]) }
      }))
      setMinistries(withMembers)
      if (selected) {
        const updated = withMembers.find(m => m.id === selected.id)
        if (updated) setSelected(updated)
      }
    }
    setLoading(false)
  }

  async function loadMemberOptions() {
    const sb = createClient()
    const { data } = await sb.from('members').select('id, full_name').eq('church_id', profile!.church_id).eq('is_active', true).order('full_name')
    if (data) setMemberOptions(data)
  }

  function flash(msg: string) { setSuccess(msg); setTimeout(() => setSuccess(null), 3000) }

  // ── Ministérios ──
  const minSnap = useRef(JSON.stringify(blankMin))
  const memSnap = useRef(JSON.stringify(blankMem))
  const closeMin = useConfirmClose({ dirty: showMinForm && JSON.stringify(minForm) !== minSnap.current, busy: saving, active: showMinForm, onClose: () => setShowMinForm(false) })
  const closeMem = useConfirmClose({ dirty: showMemForm && JSON.stringify(memForm) !== memSnap.current, busy: saving, active: showMemForm, onClose: () => setShowMemForm(false) })

  function openNewMin() { minSnap.current = JSON.stringify(blankMin); setEditMinId(null); setMinForm(blankMin); setError(null); setShowMinForm(true); setTimeout(() => { (formRef.current as any)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); firstRef.current?.focus() }, 100) }
  function openEditMin(m: Ministry) { const initial = { name: m.name, description: m.description || '', meeting_schedule: m.meeting_schedule || '', location: m.location || '' }; minSnap.current = JSON.stringify(initial); setEditMinId(m.id); setMinForm(initial); setError(null); setShowMinForm(true); setTimeout(() => { (formRef.current as any)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); firstRef.current?.focus() }, 100) }

  async function saveMin() {
    if (!minForm.name.trim()) { setError('Nome obrigatório'); return }
    setSaving(true); setError(null)
    const sb = createClient()
    const payload = { church_id: profile!.church_id, name: minForm.name.trim(), description: minForm.description || null, meeting_schedule: minForm.meeting_schedule || null, location: minForm.location || null }
    const { error: err } = editMinId ? await sb.from('ministries').update(payload).eq('id', editMinId) : await sb.from('ministries').insert(payload)
    if (err) setError(err.message)
    else { setShowMinForm(false); await load(); flash(editMinId ? 'Ministério atualizado!' : 'Ministério criado!') }
    setSaving(false)
  }

  // Update só conta como feito se o banco devolver a linha: um bloqueio por RLS
  // não gera erro, apenas não altera nada
  async function confirmedUpdate(alvo: MinUpdate, id: string, what: string) {
    setError(null)
    const sb = createClient()
    const { data, error: err } = alvo.table === 'ministries'
      ? await sb.from('ministries').update(alvo.values).eq('id', id).select('id')
      : await sb.from('ministry_members').update(alvo.values).eq('id', id).select('id')
    if (!err && data?.length) return true
    setError(`${what}: ${err?.message || 'o banco não confirmou a alteração.'}`)
    return false
  }

  async function toggleMinActive(m: Ministry) {
    if (m.is_active && !(await confirmDialog({ title: 'Desativar ministério', message: `Desativar o ministério "${m.name}"?`, confirmLabel: 'Desativar' }))) return
    if (await confirmedUpdate({ table: 'ministries', values: { is_active: !m.is_active } }, m.id, m.is_active ? 'Não foi possível desativar o ministério' : 'Não foi possível ativar o ministério')) await load()
  }

  // ── Busca de membro ──
  function handleMemberSearch(val: string) {
    setMemberSearch(val)
    setSelectedMemberName('')
    setMemForm(f => ({ ...f, member_id: '' }))
    if (val.length < 2) { setMemberResults([]); setShowDropdown(false); return }
    const q = val.toLowerCase()
    const results = memberOptions.filter(o => o.full_name.toLowerCase().includes(q)).slice(0, 8)
    setMemberResults(results)
    setShowDropdown(true)
  }

  function selectMember(o: RegisteredMember) {
    setMemForm(f => ({ ...f, member_id: o.id }))
    setSelectedMemberName(o.full_name)
    setMemberSearch(o.full_name)
    setShowDropdown(false)
  }

  // ── Membros de ministério ──
  function openNewMem() {
    memSnap.current = JSON.stringify(blankMem)
    setEditMemId(null)
    setMemForm(blankMem)
    setMemberSearch('')
    setSelectedMemberName('')
    setMemberResults([])
    setShowDropdown(false)
    setModalPhotoPreview(null)
    setError(null)
    setShowMemForm(true)
  }

  function openEditMem(mem: MinMember) {
    const initial = { member_id: mem.member_id, role: mem.role, bio: mem.bio || '', photo_url: mem.photo_url }
    memSnap.current = JSON.stringify(initial)
    setEditMemId(mem.id)
    setMemForm(initial)
    const found = memberOptions.find(o => o.id === mem.member_id)
    setMemberSearch(found?.full_name || mem.name)
    setSelectedMemberName(found?.full_name || mem.name)
    setMemberResults([])
    setShowDropdown(false)
    setModalPhotoPreview(mem.photo_url)
    setError(null)
    setShowMemForm(true)
  }

  async function saveMem() {
    if (!selected) return
    if (!memForm.member_id) { setError('Selecione um membro cadastrado'); return }
    // Antes do upload, para não deixar foto órfã; o índice único do banco cobre o resto
    if ((selected.members || []).some(mb => mb.is_active && mb.member_id === memForm.member_id && mb.id !== editMemId)) {
      setError('Esse membro já está neste ministério.'); return
    }
    setSaving(true); setError(null)
    const sb = createClient()
    let photo_url = memForm.photo_url || null

    const modalFile = modalPhotoRef.current?.files?.[0]
    if (modalFile) {
      const ext = modalFile.name.split('.').pop()
      const tempId = editMemId || crypto.randomUUID()
      const path = `${profile!.church_id}/${tempId}.${ext}`
      const { error: upErr } = await sb.storage.from('ministry-photos').upload(path, modalFile, { upsert: true })
      if (upErr) { setError(mensagemErroUpload(upErr, REGRAS_UPLOAD.foto)); setSaving(false); return }
      const { data: urlData } = sb.storage.from('ministry-photos').getPublicUrl(path)
      photo_url = urlData.publicUrl
    }

    // name espelha o full_name do membro vinculado
    const linkedMember = memberOptions.find(o => o.id === memForm.member_id)
    const name = linkedMember?.full_name || selectedMemberName

    const payload = {
      ministry_id: selected.id,
      church_id: profile!.church_id,
      member_id: memForm.member_id,
      name,
      role: memForm.role,
      bio: memForm.bio || null,
      photo_url,
    }
    const { error: err } = editMemId
      ? await sb.from('ministry_members').update(payload).eq('id', editMemId)
      : await sb.from('ministry_members').insert(payload)
    if (err) setError(err.code === '23505' ? 'Esse membro já está neste ministério.' : err.message)
    else { setShowMemForm(false); setModalPhotoPreview(null); await load(); flash(editMemId ? 'Membro atualizado!' : 'Membro adicionado!') }
    setSaving(false)
  }

  async function removeMem(id: string) {
    if (!(await confirmDialog({ title: 'Remover do ministério', message: 'Remover este membro do ministério?', confirmLabel: 'Remover' }))) return
    if (!(await confirmedUpdate({ table: 'ministry_members', values: { is_active: false } }, id, 'Não foi possível remover o membro'))) return
    await load()
    flash('Membro removido.')
  }

  async function uploadPhoto(memberId: string, file: File) {
    setUploading(true)
    setError(null)
    const sb = createClient()
    const ext = file.name.split('.').pop()
    const path = `${profile!.church_id}/${memberId}.${ext}`
    const { error: upErr } = await sb.storage.from('ministry-photos').upload(path, file, { upsert: true })
    if (upErr) { setError(mensagemErroUpload(upErr, REGRAS_UPLOAD.foto)); setUploading(false); return }
    const { data: urlData } = sb.storage.from('ministry-photos').getPublicUrl(path)
    const saved = await confirmedUpdate({ table: 'ministry_members', values: { photo_url: urlData.publicUrl } }, memberId, 'Não foi possível gravar a foto')
    if (saved) await load()
    setUploading(false)
    if (saved) flash('Foto atualizada!')
  }

  const searchLower = search.trim().toLowerCase()
  const filteredMinistries = searchLower
    ? ministries.filter(m => m.name.toLowerCase().includes(searchLower) || (m.members || []).some(mb => mb.is_active && mb.name.toLowerCase().includes(searchLower)))
    : ministries
  const allMemberRows = ministries.flatMap(m =>
    (m.members || []).filter(mb => mb.is_active).map(mb => ({ ...mb, _ministry: m.name, _ministryObj: m }))
  )
  const filteredMemberRows = searchLower
    ? allMemberRows.filter(mb => mb.name.toLowerCase().includes(searchLower) || mb._ministry.toLowerCase().includes(searchLower))
    : allMemberRows

  const activeMembers = (m: Ministry) => (m.members || []).filter(mb => mb.is_active)

  // Membros de um ministério: usado na linha aberta da lista e no painel de cards
  const renderMembers = (ministry: Ministry) => (
    <div>
      <div className="ui-panel-head">
        <div className="ui-sub-title">Membros ({activeMembers(ministry).length})</div>
        <Button variant="primary" size="sm" icon="userAdd" onClick={openNewMem}>Membro</Button>
      </div>
      {activeMembers(ministry).length === 0 ? (
        <div className="ui-empty">Nenhum membro cadastrado.</div>
      ) : (
        <Table<MinMember>
          rows={activeMembers(ministry)}
          rowKey={mb => mb.id}
          columns={[
            { header: 'Foto', kind: 'avatar', cell: mb => (
              <div style={{ cursor: 'pointer' }} title="Clique para trocar foto" onClick={() => { setEditMemId(mb.id); photoRef.current?.click() }}>
                <Avatar name={mb.name} photo={mb.photo_url} size={32}/>
              </div>
            ) },
            { header: 'Membro', kind: 'primary', sortValue: mb => mb.name, cell: mb => mb.name },
            { header: 'Papel', align: 'center', sortValue: mb => ROLE_LABEL[mb.role], cell: mb => <StatusBadge tone={mb.role === 'lider' || mb.role === 'lider_assistente' ? 'info' : 'neutral'}>{ROLE_LABEL[mb.role]}</StatusBadge> },
            { header: 'Bio / função', cell: mb => mb.bio || '—' },
            { header: 'Ações', kind: 'actions', cell: mb => <>
              <Button size="sm" icon="edit" onClick={() => openEditMem(mb)}>Editar</Button>
              <Button size="sm" variant="danger" icon="close" onClick={() => removeMem(mb.id)} title="Remover" aria-label="Remover" />
            </> },
          ]}
        />
      )}
      {uploading && <div style={{ marginTop: '10px', fontSize: '12px', color: 'var(--text-3)' }}>Enviando foto...</div>}
    </div>
  )

  if (profileLoading) return (
    <div className="ui-page">
      <PageHeader title="Ministérios" />
      <div className="skeleton" style={{ height: '120px', borderRadius: 'var(--radius)' }}/>
    </div>
  )

  // Sem perfil não dá para afirmar que falta permissão: a leitura é que falhou
  if (!profile) return (
    <div className="ui-page">
      <PageHeader title="Ministérios" />
      <div className="ui-alert ui-alert-danger" role="alert">Não foi possível carregar seu perfil. Recarregue a página.</div>
    </div>
  )

  if (!isAdmin) return (
    <div className="ui-page">
      <PageHeader title="Ministérios" description="Você não tem permissão para gerenciar ministérios." />
    </div>
  )

  return (
    <div className="ui-page ui-page-wide">
      <PageHeader title="Ministérios" description="Gerencie ministérios e seus membros"
        action={<div className="ui-head-actions">
          <div className="ui-segment">
            {([['lista', 'Lista', 'list'], ['painel', 'Cards', 'cards'], ['membros', 'Todos os membros', 'members']] as const).map(([mode, label, icon]) => (
              <button key={mode} type="button" aria-pressed={viewMode === mode} onClick={() => setViewMode(mode)}><Icon name={icon} size={14} />{label}</button>
            ))}
          </div>
          <Button variant="primary" icon="add" onClick={openNewMin}>Novo ministério</Button>
        </div>} />

      <SearchInput value={search} onChange={setSearch} placeholder="Buscar ministério ou membro..." />

      {success && <div className="ui-alert ui-alert-success" role="status"><Icon name="success" />{success}</div>}
      {error && !showMinForm && !showMemForm && <div ref={el => el?.scrollIntoView({ block: 'nearest' })} className="ui-alert ui-alert-danger" role="alert"><Icon name="error" />{error}<Button size="sm" icon="close" aria-label="Fechar aviso" onClick={() => setError(null)} /></div>}

      {viewMode === 'membros' && (
        loading ? <div className="skeleton" style={{ height: '120px', borderRadius: 'var(--radius)' }}/>
        : filteredMemberRows.length === 0 ? (
          <Card className="ui-empty">{search.trim() ? 'Nenhum membro encontrado para essa busca.' : 'Nenhum membro cadastrado nos ministérios.'}</Card>
        ) : (
          <Table
            rows={filteredMemberRows}
            rowKey={mb => mb.id}
            columns={[
              { header: 'Foto', kind: 'avatar', cell: mb => <Avatar name={mb.name} photo={mb.photo_url} size={28}/> },
              { header: 'Membro', kind: 'primary', sortValue: mb => mb.name, cell: mb => mb.name },
              { header: 'Ministério', sortValue: mb => mb._ministry, cell: mb => mb._ministry },
              { header: 'Papel', align: 'center', sortValue: mb => ROLE_LABEL[mb.role], cell: mb => <StatusBadge tone={mb.role === 'lider' || mb.role === 'lider_assistente' ? 'info' : 'neutral'}>{ROLE_LABEL[mb.role]}</StatusBadge> },
              { header: 'Bio / função', cell: mb => mb.bio || '—' },
              { header: 'Ações', kind: 'actions', cell: mb => <>
                <Button size="sm" icon="edit" onClick={() => { setSelected(mb._ministryObj); openEditMem(mb) }}>Editar</Button>
                <Button size="sm" variant="danger" icon="close" onClick={() => removeMem(mb.id)} title="Remover" aria-label="Remover" />
              </> },
            ]}
          />
        )
      )}

      {viewMode === 'lista' && (
        loading ? <div className="skeleton" style={{ height: '120px', borderRadius: 'var(--radius)' }}/>
        : filteredMinistries.length === 0 ? (
          <Card className="ui-empty">{ministries.length === 0 ? 'Nenhum ministério cadastrado.' : 'Nenhum ministério encontrado para essa busca.'}</Card>
        ) : (
          <Table<Ministry>
            rows={filteredMinistries}
            rowKey={m => m.id}
            dimmed={m => !m.is_active}
            columns={[
              { header: 'Nome', kind: 'primary', sortValue: m => m.name, cell: m => m.name },
              { header: 'Encontros', cell: m => m.meeting_schedule || '—' },
              { header: 'Local', cell: m => m.location || '—' },
              { header: 'Membros', align: 'center', sortValue: m => activeMembers(m).length, cell: m => activeMembers(m).length },
              { header: 'Status', align: 'center', cell: m => <ActiveBadge active={m.is_active} /> },
              { header: 'Ações', kind: 'actions', cell: m => <>
                <Button size="sm" variant={selected?.id === m.id ? 'primary' : 'secondary'} onClick={() => setSelected(selected?.id === m.id ? null : m)}>Membros</Button>
                <Button size="sm" onClick={() => openEditMin(m)}>Editar</Button>
                <Button size="sm" variant={m.is_active ? 'danger' : 'secondary'} onClick={() => toggleMinActive(m)}>{m.is_active ? 'Desativar' : 'Ativar'}</Button>
              </> },
            ]}
            expanded={m => selected?.id === m.id && renderMembers(selected)}
          />
        )
      )}

      <div className="split-view" style={{ display: viewMode === 'painel' ? 'grid' : 'none', gridTemplateColumns: selected ? '280px 1fr' : '1fr', gap: '16px' }}>
        {/* Lista de ministérios */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          {loading ? (
            [1,2,3].map(i => <div key={i} className="skeleton" style={{ height: '72px', borderRadius: '10px' }}/>)
          ) : ministries.length === 0 ? (
            <Card className="ui-empty">Nenhum ministério cadastrado.<br/>Clique em "Novo ministério" para começar.</Card>
          ) : filteredMinistries.length === 0 ? (
            <Card className="ui-empty">Nenhum ministério encontrado para essa busca.</Card>
          ) : filteredMinistries.map(m => (
            <Card key={m.id}
              onClick={() => setSelected(m)}
              style={{ borderColor: selected?.id === m.id ? 'var(--brand)' : undefined, opacity: m.is_active ? 1 : 0.5, cursor: 'pointer' }}>
              <div className="ui-panel-head" style={{ alignItems: 'flex-start', marginBottom: 0 }}>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 'var(--fs-body)', fontWeight: 'var(--fw-bold)', color: 'var(--text-1)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{m.name}</div>
                  <div style={{ fontSize: 'var(--fs-caption)', color: 'var(--text-3)', marginTop: 'var(--space-1)', display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)' }}>
                    {m.meeting_schedule && <span>{m.meeting_schedule}</span>}
                    <span>{m.members?.filter(mb => mb.is_active).length || 0} membro(s)</span>
                  </div>
                </div>
                <ActiveBadge active={m.is_active} />
              </div>
              <div className="ui-card-actions">
                <Button size="sm" icon="edit" onClick={e => { e.stopPropagation(); openEditMin(m) }}>Editar</Button>
                <Button size="sm" variant={m.is_active ? 'danger' : 'secondary'} icon={m.is_active ? 'deactivate' : 'activate'} onClick={e => { e.stopPropagation(); toggleMinActive(m) }}>{m.is_active ? 'Desativar' : 'Ativar'}</Button>
              </div>
            </Card>
          ))}
        </div>

        {/* Detalhe do ministério selecionado */}
        {selected && (
          <div id="min-detalhe" className="ui-card" style={{ padding: 0, overflow: 'hidden', alignSelf: 'start' }}>
            <div style={{ height: '80px', background: selected.cover_image_url ? `url(${selected.cover_image_url}) center/cover` : 'linear-gradient(135deg, #1a1a2e 0%, #16213e 60%, #0f3460 100%)', display: 'flex', alignItems: 'flex-end', padding: '12px 16px', position: 'relative' }}>
              <div style={{ fontSize: '16px', fontWeight: '700', color: '#fff', textShadow: '0 1px 4px rgba(0,0,0,0.6)' }}>{selected.name}</div>
              <Button size="sm" icon="close" aria-label="Fechar detalhes" onClick={() => setSelected(null)} style={{ position: 'absolute', top: 'var(--space-2)', right: 'var(--space-2)', background: 'rgba(0,0,0,0.4)', borderColor: 'rgba(255,255,255,0.15)', color: '#fff' }} />
            </div>

            <div style={{ padding: 'var(--space-4)' }}>{renderMembers(selected)}</div>
          </div>
        )}
      </div>

      {/* Fora dos painéis para a troca de foto funcionar nas duas visões */}
      <input ref={photoRef} type="file" accept="image/*" style={{ display: 'none' }}
        onChange={async e => {
          const file = e.target.files?.[0]
          if (file && editMemId) await uploadPhoto(editMemId, file)
          e.target.value = ''
        }}
      />

      {/* Modal — Ministério */}
      {showMinForm && (
        <div ref={formRef} className="ui-overlay" onMouseDown={e => { if (e.target === e.currentTarget) closeMin() }}>
          <Card className="ui-modal fade-up" style={{ maxWidth: '440px' }}>
            <div className="ui-modal-head">
              <h2 className="ui-section-title" style={{ flex: 1, margin: 0 }}>{editMinId ? 'Editar' : 'Novo'} ministério</h2>
              <Button size="sm" icon="close" aria-label="Fechar" onClick={closeMin} />
            </div>
            <div className="ui-modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
              <div><label className="ui-label">Nome *</label><input ref={firstRef} value={minForm.name} onChange={e => setMinForm(f => ({ ...f, name: e.target.value }))} placeholder="Ex: Ministério de Louvor"/></div>
              <div><label className="ui-label">Descrição</label><textarea value={minForm.description} onChange={e => setMinForm(f => ({ ...f, description: e.target.value }))} style={{ resize: 'none', height: '72px' }} placeholder="Breve descrição do ministério"/></div>
              <div><label className="ui-label">Horário dos encontros</label><input value={minForm.meeting_schedule} onChange={e => setMinForm(f => ({ ...f, meeting_schedule: e.target.value }))} placeholder="Ex: Sábados às 19h"/></div>
              <div><label className="ui-label">Local</label><input value={minForm.location} onChange={e => setMinForm(f => ({ ...f, location: e.target.value }))} placeholder="Ex: Sala 3"/></div>
              {error && <div className="ui-alert ui-alert-danger" role="alert" style={{ margin: 0 }}>{error}</div>}
            </div>
            <div className="ui-actions ui-modal-foot">
              <Button onClick={closeMin}>Cancelar</Button>
              <Button variant="primary" onClick={saveMin} disabled={saving}>{saving ? 'Salvando...' : editMinId ? 'Salvar' : 'Criar ministério'}</Button>
            </div>
          </Card>
        </div>
      )}

      {/* Modal — Membro */}
      {showMemForm && (
        <div className="ui-overlay" onMouseDown={e => { if (e.target === e.currentTarget) closeMem() }}>
          <Card className="ui-modal fade-up" style={{ maxWidth: '480px' }}>
            <div className="ui-modal-head">
              <h2 className="ui-section-title" style={{ flex: 1, margin: 0 }}>{editMemId ? 'Editar' : 'Adicionar'} membro</h2>
              <Button size="sm" icon="close" aria-label="Fechar" onClick={closeMem} />
            </div>
            <div className="ui-modal-body">

            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>

              {/* Busca de membro cadastrado */}
              <div>
                <label className="ui-label">Membro cadastrado *</label>
                <div style={{ position: 'relative' }}>
                  <input
                    value={memberSearch}
                    onChange={e => handleMemberSearch(e.target.value)}
                    onFocus={() => { if (memberResults.length > 0) setShowDropdown(true) }}
                    onBlur={() => setTimeout(() => setShowDropdown(false), 150)}
                    placeholder="Buscar por nome..."
                    style={{ borderColor: memForm.member_id ? 'var(--ok)' : undefined }}
                  />
                  {memForm.member_id && (
                    <div style={{ position: 'absolute', right: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--ok)', display: 'flex' }}><Icon name="success" size={14} /></div>
                  )}
                  {showDropdown && memberResults.length > 0 && (
                    <div style={{ position: 'absolute', top: '100%', left: 0, right: 0, background: 'var(--bg-2)', border: '1px solid var(--border-md)', borderRadius: '8px', zIndex: 100, boxShadow: '0 8px 24px rgba(0,0,0,0.3)', maxHeight: '200px', overflowY: 'auto', marginTop: '4px' }}>
                      {memberResults.map(o => (
                        <div key={o.id} onMouseDown={() => selectMember(o)}
                          style={{ padding: '9px 14px', fontSize: '13px', color: 'var(--text-1)', cursor: 'pointer', borderBottom: '1px solid var(--border)' }}
                          onMouseEnter={e => (e.currentTarget.style.background = 'var(--bg-3)')}
                          onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}>
                          {o.full_name}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {memberSearch.length >= 2 && memberResults.length === 0 && !memForm.member_id && (
                  <div style={{ marginTop: '6px', fontSize: '12px', color: 'var(--text-3)' }}>
                    Nenhum membro encontrado. Cadastre o membro primeiro na tela <a href="/membros" style={{ color: 'var(--brand-light)', textDecoration: 'none' }}>Membros</a>.
                  </div>
                )}
              </div>

              {/* Papel + Bio */}
              <div>
                <label className="ui-label">Papel no ministério</label>
                <select value={memForm.role} onChange={e => setMemForm(f => ({ ...f, role: e.target.value as MemberRole }))}>
                  <option value="lider">Líder</option>
                  <option value="lider_assistente">Líder de Equipe</option>
                  <option value="membro">Membro</option>
                </select>
              </div>
              <div>
                <label className="ui-label">Bio / função</label>
                <input value={memForm.bio} onChange={e => setMemForm(f => ({ ...f, bio: e.target.value }))} placeholder="Ex: Guitarrista, Vocal..."/>
              </div>

              {/* Foto */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
                <div style={{ position: 'relative', cursor: 'pointer' }} onClick={() => modalPhotoRef.current?.click()}>
                  <div style={{ width: '56px', height: '56px', borderRadius: '50%', overflow: 'hidden', border: '2px solid var(--border-md)', background: modalPhotoPreview ? 'transparent' : '#6366f1', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '20px', fontWeight: 600, color: '#fff' }}>
                    {modalPhotoPreview
                      ? <img src={modalPhotoPreview} alt="foto" style={{ width: '100%', height: '100%', objectFit: 'cover' }}/>
                      : (selectedMemberName.charAt(0).toUpperCase() || '?')
                    }
                  </div>
                  <div style={{ position: 'absolute', bottom: 0, right: 0, width: '20px', height: '20px', background: 'var(--brand)', borderRadius: '50%', border: '2px solid var(--bg-2)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff' }}>
                    <Icon name="upload" size={10} />
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: '12px', color: 'var(--text-2)' }}>Foto (opcional)</div>
                  <div style={{ fontSize: '11px', color: 'var(--text-3)', marginTop: '2px' }}>Clique no avatar para selecionar</div>
                  <input ref={modalPhotoRef} type="file" accept="image/*" style={{ display: 'none' }}
                    onChange={e => { const file = e.target.files?.[0]; if (file) setModalPhotoPreview(URL.createObjectURL(file)) }}
                  />
                </div>
              </div>
            </div>

            {error && <div className="ui-alert ui-alert-danger" role="alert" style={{ margin: 'var(--space-3) 0 0' }}>{error}</div>}
            </div>
            <div className="ui-actions ui-modal-foot">
              <Button onClick={closeMem}>Cancelar</Button>
              <Button variant="primary" onClick={saveMem} disabled={saving}>{saving ? 'Salvando...' : editMemId ? 'Salvar' : 'Adicionar'}</Button>
            </div>
          </Card>
        </div>
      )}
    </div>
  )
}
