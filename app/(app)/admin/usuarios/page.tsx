// @ts-nocheck
'use client'
import { confirmDialog } from '@/components/ConfirmDialog'
import Button from '@/components/ui/Button'
import Card from '@/components/ui/Card'
import Modal from '@/components/ui/Modal'
import Table from '@/components/ui/Table'
import Icon from '@/components/ui/Icon'
import PageHeader from '@/components/ui/PageHeader'
import ViewToggle from '@/components/ui/ViewToggle'
import StatusBadge, { ActiveBadge } from '@/components/ui/StatusBadge'
import SearchInput from '@/components/ui/SearchInput'
import { useEffect, useState, useRef } from 'react'
import { createClient } from '@/lib/supabase/client'
import { useProfile } from '@/hooks/useProfile'

const ROLES = { super_admin: 'Super Admin', admin: 'Admin', operator: 'Operador', viewer: 'Visualizador' }
const blank = { name: '', email: '', role: 'operator' }

export default function UsuariosPage() {
  const { profile, isAdmin } = useProfile()
  const [users,        setUsers]        = useState([])
  const [churches,     setChurches]     = useState([])
  const [loading,      setLoading]      = useState(true)
  const [showForm,     setShowForm]     = useState(false)
  const [editId,       setEditId]       = useState(null)
  const [form,         setForm]         = useState(blank)
  const [userChurches, setUserChurches] = useState([])
  const [saving,       setSaving]       = useState(false)
  const [error,        setError]        = useState(null)
  const [senhaGerada,  setSenhaGerada]  = useState('')
  const [pendentes,    setPendentes]    = useState([])
  const [approvingId,  setApprovingId]  = useState(null)
  const [approveForm,  setApproveForm]  = useState({ church_id: '', role: 'operator' })
  const [viewMode,     setViewMode]     = useState('list')
  const [search,       setSearch]       = useState('')
  const snapshot = useRef('')
  const firstRef = useRef(null)

  useEffect(() => { if (profile?.church_id) { loadAll(); loadPendentes() } }, [profile?.church_id])

  async function loadPendentes() {
    const { data } = await createClient()
      .from('profiles')
      .select('id, name, email, created_at')
      .is('church_id', null)
      .eq('is_active', false)
      .order('created_at', { ascending: false })
    if (data) setPendentes(data)
  }

  async function updateProfile(userId, values) {
    const { data, error } = await createClient().from('profiles').update(values).eq('id', userId).select('id')
    if (error) return error.message
    return data?.length ? null : 'sem permissão sobre este usuário'
  }

  async function handleApprove(userId) {
    if (!approveForm.church_id) return
    const sb = createClient()
    const { error: linkErr } = await sb.from('user_churches').upsert({
      user_id: userId,
      church_id: approveForm.church_id,
      role: approveForm.role,
      is_active: true,
    }, { onConflict: 'user_id,church_id' })
    if (linkErr) { setError('Sem permissão para vincular a esta igreja: ' + linkErr.message); return }
    const profErr = await updateProfile(userId, { church_id: approveForm.church_id, role: approveForm.role, is_active: true })
    if (profErr) { setError('Não foi possível aprovar: ' + profErr); return }
    setError(null)
    setApprovingId(null)
    setApproveForm({ church_id: '', role: 'operator' })
    await loadPendentes()
    await loadAll()
  }

  async function handleReject(userId) {
    if (!(await confirmDialog({ title: 'Rejeitar cadastro', message: 'Rejeitar este cadastro? O usuário será excluído permanentemente.', confirmLabel: 'Rejeitar e excluir' }))) return
    await createClient().auth.admin.deleteUser(userId).catch(() => null)
    await createClient().from('profiles').delete().eq('id', userId)
    await loadPendentes()
  }

  async function loadAll() {
    setLoading(true)
    const sb = createClient()
    const isSuperAdmin = profile?.role === 'super_admin'
    const [{ data: usersData }, { data: churchesData }] = await Promise.all([
      isSuperAdmin
        ? sb.from('profiles').select('*, church:churches(id,name,city,state)').order('name')
        : sb.from('profiles').select('*, church:churches(id,name,city,state)').eq('church_id', profile.church_id).order('name'),
      sb.from('churches').select('id,name,city,state').eq('is_active', true).order('name'),
    ])
    if (usersData) setUsers(usersData)
    if (churchesData) setChurches(churchesData)
    setLoading(false)
  }

  async function loadUserChurches(userId) {
    const { data } = await createClient()
      .from('user_churches')
      .select('id, church_id, role, is_active, church:churches(id,name,city,state)')
      .eq('user_id', userId)
    return data || []
  }

  async function openNew() {
    setEditId(null); setForm(blank); snapshot.current = JSON.stringify(blank)
    setUserChurches([{ church_id: profile.church_id, role: 'operator', is_active: true, church: churches.find(c => c.id === profile.church_id) }])
    setError(null); setShowForm(true)
    setTimeout(() => { firstRef.current?.focus() }, 100)
  }

  async function openEdit(u) {
    const initial = { name: u.name || '', email: u.email || '', role: u.role }
    snapshot.current = JSON.stringify(initial)
    setEditId(u.id); setForm(initial); setError(null)
    const uc = await loadUserChurches(u.id)
    setUserChurches(uc.length > 0 ? uc : [{ church_id: profile.church_id, role: u.role, is_active: true, church: churches.find(c => c.id === profile.church_id) }])
    setShowForm(true)
    setTimeout(() => { firstRef.current?.focus() }, 100)
  }

  async function save() {
    if (!form.name.trim()) { setError('Nome obrigatorio'); return }
    if (userChurches.length === 0) { setError('Vincule pelo menos uma igreja'); return }
    setSaving(true); setError(null)
    const sb = createClient()
    if (editId) {
      const profErr = await updateProfile(editId, { name: form.name.trim(), role: form.role })
      if (profErr) { setError('Não foi possível salvar: ' + profErr); setSaving(false); return }
      const atuais = await loadUserChurches(editId)
      const upResults = await Promise.all(userChurches.map(uc =>
        sb.from('user_churches').upsert({ user_id: editId, church_id: uc.church_id, role: uc.role, is_active: uc.is_active !== false }, { onConflict: 'user_id,church_id' })
      ))
      const upErr = upResults.find(r => r.error)
      if (upErr) { setError('Vínculo não gravado: ' + upErr.error.message); setSaving(false); return }
      const retirados = atuais.filter(a => !userChurches.some(uc => uc.church_id === a.church_id)).map(a => a.church_id)
      if (retirados.length) {
        const { data: apagados, error: delErr } = await sb.from('user_churches').delete().eq('user_id', editId).in('church_id', retirados).select('id')
        if (delErr || (apagados?.length ?? 0) < retirados.length) { setError('Não foi possível remover o vínculo: ' + (delErr?.message || 'sem permissão')); setSaving(false); return }
      }
      setShowForm(false); await loadAll()
    } else {
      if (!form.email.trim()) { setError('E-mail obrigatorio'); setSaving(false); return }
      const { data: { session } } = await sb.auth.getSession()
      const token = session?.access_token || ''
      const res = await fetch('/api/usuarios', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + token },
        body: JSON.stringify({ ...form, church_id: userChurches[0]?.church_id || profile?.church_id })
      })
      const data = await res.json()
      if (!res.ok) { setError(data.error || 'Erro ao criar usuario'); setSaving(false); return }
      const linkResults = await Promise.all(userChurches.map(uc =>
        sb.from('user_churches').upsert({ user_id: data.id, church_id: uc.church_id, role: uc.role, is_active: true }, { onConflict: 'user_id,church_id' })
      ))
      const linkErr = linkResults.find(r => r.error)
      if (linkErr) setError('Usuário criado, mas um vínculo não foi gravado: ' + linkErr.error.message)
      setSenhaGerada(data.tempPassword || ''); if (!linkErr) setShowForm(false); await loadAll()
    }
    setSaving(false)
  }

  async function toggleActive(u) {
    if (u.is_active && !(await confirmDialog({ title: 'Desativar usuário', message: `Desativar o acesso de "${u.name}"?`, confirmLabel: 'Desativar' }))) return
    setError(null)
    const falha = await updateProfile(u.id, { is_active: !u.is_active })
    if (falha) setError('Não foi possível alterar o status: ' + falha)
    await loadAll()
  }

  function addChurch() {
    const rem = churches.filter(c => !userChurches.find(uc => uc.church_id === c.id))
    if (!rem.length) return
    setUserChurches(p => [...p, { church_id: rem[0].id, role: 'operator', is_active: true, church: rem[0] }])
  }

  function removeChurch(idx) {
    if (userChurches.length === 1) { setError('Necessario pelo menos uma igreja'); return }
    setUserChurches(p => p.filter((_, i) => i !== idx))
  }

  function updateChurch(idx, field, value) {
    setUserChurches(p => p.map((uc, i) => {
      if (i !== idx) return uc
      if (field === 'church_id') return { ...uc, church_id: value, church: churches.find(c => c.id === value) }
      return { ...uc, [field]: value }
    }))
  }

  // só super_admin pode atribuir o papel super_admin (o banco também recusa)
  const roleOptions = Object.entries(ROLES).filter(([k]) => profile?.role === 'super_admin' || k !== 'super_admin')

  if (!isAdmin) return <div className="ui-page"><PageHeader title="Usuários" description="Sem permissão." /></div>

  const searchLower = search.trim().toLowerCase()
  const filteredUsers = searchLower
    ? users.filter(u => (u.name || '').toLowerCase().includes(searchLower) || (u.email || '').toLowerCase().includes(searchLower) || (u.church?.name || '').toLowerCase().includes(searchLower))
    : users

  return (
    <div className="ui-page ui-page-wide">
      <PageHeader title="Usuários" description="Gerencie acessos e vínculos com igrejas"
        action={<div className="ui-head-actions">
          <ViewToggle value={viewMode} onChange={setViewMode} />
          <Button variant="primary" icon="add" onClick={openNew}>Novo usuário</Button>
        </div>} />

      {error && !showForm && <div className="ui-alert ui-alert-danger" role="alert"><Icon name="error" />{error}</div>}

      {/* Seção: Pendentes de aprovação */}
      {pendentes.length > 0 && (
        <div style={{ marginBottom: '24px', padding: '16px 20px', borderRadius: '12px', background: 'rgba(245,158,11,0.06)', border: '1px solid rgba(245,158,11,0.25)' }}>
          <div style={{ fontSize: '13px', fontWeight: '600', color: '#f59e0b', marginBottom: '14px' }}>
            <Icon name="pending" size={14} /> {pendentes.length} cadastro{pendentes.length > 1 ? 's' : ''} aguardando aprovação
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {pendentes.map(u => (
              <div key={u.id} style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: '10px', overflow: 'hidden' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px', padding: '12px 16px' }}>
                  <div style={{ width: '36px', height: '36px', borderRadius: '50%', background: 'rgba(245,158,11,0.12)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '15px', fontWeight: '700', color: '#f59e0b', flexShrink: 0 }}>
                    {(u.name || u.email || '?').charAt(0).toUpperCase()}
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: '13px', fontWeight: '600', color: 'var(--text-1)' }}>{u.name || '(sem nome)'}</div>
                    <div style={{ fontSize: '11px', color: 'var(--text-3)', marginTop: '1px' }}>{u.email}</div>
                  </div>
                  {approvingId !== u.id && (
                    <div style={{ display: 'flex', gap: '6px', flexShrink: 0 }}>
                      <Button size="sm" variant="primary" icon="success" onClick={() => { setApprovingId(u.id); setApproveForm({ church_id: churches[0]?.id || '', role: 'operator' }) }}>Aprovar</Button>
                      <Button size="sm" variant="danger" icon="close" onClick={() => handleReject(u.id)}>Rejeitar</Button>
                    </div>
                  )}
                </div>
                {approvingId === u.id && (
                  <div style={{ padding: '12px 16px', borderTop: '1px solid var(--border)', background: 'var(--bg-3)', display: 'flex', gap: '10px', alignItems: 'flex-end', flexWrap: 'wrap' }}>
                    <div style={{ flex: 1, minWidth: '160px' }}>
                      <label style={{ display: 'block', fontSize: '11px', color: 'var(--text-3)', marginBottom: '4px' }}>Igreja</label>
                      <select value={approveForm.church_id} onChange={e => setApproveForm(f => ({ ...f, church_id: e.target.value }))}>
                        <option value="">Selecione...</option>
                        {churches.map(c => <option key={c.id} value={c.id}>{c.name}{c.city ? ' - ' + c.city : ''}</option>)}
                      </select>
                    </div>
                    <div style={{ minWidth: '130px' }}>
                      <label style={{ display: 'block', fontSize: '11px', color: 'var(--text-3)', marginBottom: '4px' }}>Papel</label>
                      <select value={approveForm.role} onChange={e => setApproveForm(f => ({ ...f, role: e.target.value }))}>
                        {roleOptions.map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                      </select>
                    </div>
                    <div style={{ display: 'flex', gap: '6px' }}>
                      <Button variant="primary" onClick={() => handleApprove(u.id)} disabled={!approveForm.church_id}>Confirmar</Button>
                      <Button onClick={() => setApprovingId(null)}>Cancelar</Button>
                    </div>
                    <div style={{ width: '100%', fontSize: '11px', color: 'var(--text-3)', marginTop: '4px' }}>
                      O usuário precisará fazer login novamente após a aprovação para que as permissões sejam atualizadas.
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {senhaGerada && (
        <div style={{ marginBottom:'16px', padding:'16px 20px', borderRadius:'12px', background:'rgba(99,102,241,0.08)', border:'1px solid rgba(99,102,241,0.3)' }}>
          <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center' }}>
            <div>
              <div style={{ fontSize:'13px', fontWeight:'600', color:'var(--brand-light)', marginBottom:'4px' }}>Usuario criado!</div>
              <div style={{ fontSize:'12px', color:'var(--text-2)' }}>Senha temporaria:</div>
              <div style={{ fontFamily:'monospace', fontSize:'16px', fontWeight:'700', color:'var(--text-1)', marginTop:'8px', padding:'8px 12px', background:'var(--bg-3)', borderRadius:'6px', letterSpacing:'0.05em' }}>{senhaGerada}</div>
            </div>
            <Button size="sm" onClick={() => setSenhaGerada('')}>Fechar</Button>
          </div>
        </div>
      )}

      {showForm && (
        <Modal title={`${editId ? 'Editar' : 'Novo'} usuário`} busy={saving} dirty={JSON.stringify(form) !== snapshot.current}
          onClose={() => setShowForm(false)}
          footer={<>
            <Button onClick={() => setShowForm(false)} disabled={saving}>Cancelar</Button>
            <Button variant="primary" onClick={save} disabled={saving}>{saving ? 'Salvando...' : editId ? 'Atualizar' : 'Criar usuário'}</Button>
          </>}>
          {error && <div className="ui-alert ui-alert-danger" role="alert">{error}</div>}
          <div style={{ display:'flex', flexDirection:'column', gap:'14px' }}>
            <div><label className="ui-label">Nome *</label><input ref={firstRef} value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} placeholder="Nome completo" /></div>
            {!editId && <div><label className="ui-label">E-mail *</label><input type="email" value={form.email} onChange={e => setForm(f => ({ ...f, email: e.target.value }))} placeholder="email@poiema.com" /></div>}
            <div><label className="ui-label">Papel padrao</label><select value={form.role} onChange={e => setForm(f => ({ ...f, role: e.target.value }))}>{roleOptions.map(([k,v]) => <option key={k} value={k}>{v}</option>)}</select></div>
            <div>
              <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:'8px' }}>
                <label style={{ fontSize:'12px', fontWeight:'500', color:'var(--text-2)' }}>Igrejas vinculadas</label>
                <Button size="sm" icon="add" onClick={addChurch} disabled={churches.length === userChurches.length}>Adicionar igreja</Button>
              </div>
              <div style={{ display:'flex', flexDirection:'column', gap:'8px' }}>
                {userChurches.map((uc, idx) => (
                  <div className="church-link-row" key={idx} style={{ display:'grid', gridTemplateColumns:'1fr 150px auto', gap:'8px', alignItems:'center', padding:'10px 12px', borderRadius:'8px', background:'var(--bg-3)', border:'1px solid var(--border)' }}>
                    <select value={uc.church_id} onChange={e => updateChurch(idx, 'church_id', e.target.value)}>{churches.map(c => <option key={c.id} value={c.id} disabled={userChurches.some((u,i) => i !== idx && u.church_id === c.id)}>{c.name}{c.city ? ' - ' + c.city : ''}</option>)}</select>
                    <select value={uc.role} onChange={e => updateChurch(idx, 'role', e.target.value)}>{roleOptions.map(([k,v]) => <option key={k} value={k}>{v}</option>)}</select>
                    <Button size="sm" variant="danger" icon="close" aria-label="Remover igreja" onClick={() => removeChurch(idx)} />
                  </div>
                ))}
              </div>
            </div>
            {!editId && <div style={{ padding:'10px 12px', borderRadius:'8px', background:'var(--info-dim)', fontSize:'12px', color:'var(--info)', border:'1px solid rgba(99,102,241,0.2)' }}>Uma senha temporaria sera gerada apos a criacao.</div>}
          </div>
        </Modal>
      )}

      {!loading && users.length > 0 && (
        <SearchInput value={search} onChange={setSearch} placeholder="Buscar por nome, e-mail ou igreja..." />
      )}

      {loading ? (
        <div style={{ display:'flex', flexDirection:'column', gap:'8px' }}>{[1,2,3].map(i => <div key={i} className="skeleton" style={{ height:'80px', borderRadius:'12px' }} />)}</div>
      ) : users.length === 0 ? (
        <Card className="ui-empty">Nenhum usuário.</Card>
      ) : filteredUsers.length === 0 ? (
        <Card className="ui-empty">Nenhum usuário encontrado para essa busca.</Card>
      ) : viewMode === 'list' ? (
        <Table
          rows={filteredUsers}
          rowKey={u => u.id}
          dimmed={u => !u.is_active}
          columns={[
            { header: 'Foto', kind: 'avatar', cell: u => <div style={{ width: '32px', height: '32px', borderRadius: '50%', background: 'var(--brand-dim)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '13px', fontWeight: '700', color: 'var(--brand-light)' }}>{(u.name||u.email||'?').charAt(0).toUpperCase()}</div> },
            { header: 'Nome', kind: 'primary', sortValue: u => u.name || '', cell: u => u.name || '(sem nome)' },
            { header: 'E-mail', sortValue: u => u.email || '', cell: u => u.email },
            { header: 'Igreja', sortValue: u => u.church?.name || '', cell: u => u.church?.name || '—' },
            { header: 'Papel', align: 'center', sortValue: u => ROLES[u.role] || u.role || '', cell: u => <StatusBadge tone="info">{ROLES[u.role]||u.role}</StatusBadge> },
            { header: 'Status', align: 'center', cell: u => <ActiveBadge active={u.is_active} /> },
            { header: 'Ações', kind: 'actions', cell: u => <>
              <Button size="sm" icon="edit" onClick={() => openEdit(u)}>Editar</Button>
              <Button size="sm" variant={u.is_active ? 'danger' : 'secondary'} icon={u.is_active ? 'deactivate' : 'activate'} onClick={() => toggleActive(u)}>{u.is_active ? 'Desativar' : 'Ativar'}</Button>
            </> },
          ]}
        />
      ) : (
        <div style={{ display:'flex', flexDirection:'column', gap:'8px' }}>
          {filteredUsers.map(u => (
            <Card key={u.id} className={u.is_active ? 'ui-list-card' : 'ui-list-card is-off'}>
              <div className="ui-list-card-body">
                <div style={{ width:'40px', height:'40px', borderRadius:'50%', background:'var(--brand-dim)', display:'flex', alignItems:'center', justifyContent:'center', fontSize:'16px', fontWeight:'700', color:'var(--brand-light)', flexShrink:0 }}>{(u.name||u.email||'?').charAt(0).toUpperCase()}</div>
                <div style={{ flex:1, minWidth:0 }}>
                  <div style={{ fontSize:'14px', fontWeight:'600', color:'var(--text-1)', overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>{u.name||'(sem nome)'}</div>
                  <div style={{ fontSize:'11px', color:'var(--text-3)', marginTop:'2px', overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>{u.email}</div>
                  {u.church && <div style={{ fontSize:'11px', color:'var(--text-3)', marginTop:'1px' }}>{u.church.name}</div>}
                </div>
                <div style={{ display:'flex', flexDirection:'column', alignItems:'flex-end', gap:'4px', flexShrink:0 }}>
                  <StatusBadge tone="info">{ROLES[u.role]||u.role}</StatusBadge>
                  <ActiveBadge active={u.is_active} />
                </div>
              </div>
              <div className="ui-list-card-foot">
              <Button size="sm" icon="edit" onClick={() => openEdit(u)}>Editar</Button>
              <Button size="sm" variant={u.is_active ? 'danger' : 'secondary'} icon={u.is_active ? 'deactivate' : 'activate'} onClick={() => toggleActive(u)}>{u.is_active ? 'Desativar' : 'Ativar'}</Button>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  )
}