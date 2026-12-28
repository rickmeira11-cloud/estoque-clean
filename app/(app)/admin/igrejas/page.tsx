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
import { useEffect, useState, useRef } from 'react'
import { createClient } from '@/lib/supabase/client'
import { REGRAS_UPLOAD, mensagemErroUpload } from '@/lib/upload-storage'
import Image from 'next/image'

const toSlug = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
const blank = { name: '', slug: '', city: '', state: '' }
const CHURCH_ID_BNU = '8db14705-9da8-4844-8b01-a73845297831'

export default function IgrejasPage() {
  const [churches,     setChurches]     = useState([])
  const [loading,      setLoading]      = useState(true)
  const [showForm,     setShowForm]     = useState(false)
  const [editId,       setEditId]       = useState(null)
  const [form,         setForm]         = useState(blank)
  const [saving,       setSaving]       = useState(false)
  const [error,        setError]        = useState(null)
  const [logoFile,     setLogoFile]     = useState(null)
  const [logoPreview,  setLogoPreview]  = useState(null)
  const [uploadingLogo,setUploadingLogo]= useState(false)
  const [savedLogoUrl, setSavedLogoUrl] = useState<string | null>(null)
  const [removeLogo,   setRemoveLogo]   = useState(false)
  const [showWizard,   setShowWizard]   = useState(false)
  const [newChurchId,  setNewChurchId]  = useState(null)
  const [newChurchName,setNewChurchName]= useState('')
  const [viewMode,     setViewMode]     = useState('list')
  const snapshot = useRef('')
  const logoErro = useRef<string | null>(null)
  const firstRef = useRef(null)
  const fileRef = useRef(null)

  useEffect(() => { load() }, [])

  async function load() {
    setLoading(true)
    const sb = createClient()
    const { data } = await sb.from('churches').select('*').order('name')
    if (data) {
      const wc = await Promise.all(data.map(async (c) => {
        const { count } = await sb.from('profiles').select('*', { count: 'exact', head: true }).eq('church_id', c.id)
        return { ...c, _users: count || 0 }
      }))
      setChurches(wc)
    }
    setLoading(false)
  }

  function openNew() { snapshot.current = JSON.stringify(blank); setEditId(null); setForm(blank); setLogoFile(null); setLogoPreview(null); setSavedLogoUrl(null); setRemoveLogo(false); setError(null); setShowForm(true) }
  function openEdit(c) {
    setEditId(c.id)
    const initial = { name: c.name, slug: c.slug || '', city: c.city || '', state: c.state || '' }
    snapshot.current = JSON.stringify(initial)
    setForm(initial)
    setLogoPreview(c.logo_url || null)
    setSavedLogoUrl(c.logo_url || null)
    setRemoveLogo(false)
    setLogoFile(null)
    setError(null)
    setShowForm(true)
    setTimeout(() => { firstRef.current?.focus() }, 100)
  }

  function handleLogoChange(e) {
    const file = e.target.files?.[0]
    if (!file) return
    // Validar tipo
    if (!['image/jpeg','image/png','image/webp','image/gif'].includes(file.type)) {
      setError('Formato inválido. Use JPG, PNG, WebP ou GIF.'); return
    }
    // Validar tamanho (max 2MB)
    if (file.size > 2 * 1024 * 1024) {
      setError('Arquivo muito grande. Máximo 2MB.'); return
    }
    setLogoFile(file)
    setRemoveLogo(false)
    const reader = new FileReader()
    reader.onload = (ev) => setLogoPreview(ev.target?.result)
    reader.readAsDataURL(file)
  }

  // Tira o logo escolhido (ainda nao salvo) ou marca o logo salvo para remocao ao clicar em Atualizar.
  function handleRemoveLogo() {
    if (fileRef.current) fileRef.current.value = ''
    setLogoFile(null)
    if (logoFile && savedLogoUrl && !removeLogo) { setLogoPreview(savedLogoUrl); return }
    setLogoPreview(null)
    setRemoveLogo(!!savedLogoUrl)
  }

  // Apaga os arquivos da pasta da igreja no bucket (inclui logos antigos de outra extensao).
  async function deleteLogoFiles(churchId: string) {
    const sb = createClient()
    const { data: files } = await sb.storage.from('church-logos').list(churchId)
    const paths = (files || []).map(f => `${churchId}/${f.name}`)
    if (paths.length === 0) return null
    const { error: delErr } = await sb.storage.from('church-logos').remove(paths)
    return delErr ? delErr.message : null
  }

  async function uploadLogo(churchId) {
    if (!logoFile) return null
    setUploadingLogo(true)
    const ext = logoFile.name.split('.').pop()
    const path = `${churchId}/logo.${ext}`
    const sb = createClient()
    const { error: upErr } = await sb.storage.from('church-logos').upload(path, logoFile, { upsert: true })
    setUploadingLogo(false)
    if (upErr) { logoErro.current = mensagemErroUpload(upErr, REGRAS_UPLOAD.logo); return null }
    logoErro.current = null
    const { data } = sb.storage.from('church-logos').getPublicUrl(path)
    return data.publicUrl
  }

  async function save() {
    if (!form.name.trim()) { setError('Nome obrigatório'); return }
    setSaving(true); setError(null)
    const sb = createClient()
    const payload = {
      name: form.name.trim(),
      slug: form.slug || toSlug(form.name),
      city: form.city || null,
      state: form.state || null,
    }

    if (editId) {
      // Upload logo se tiver novo arquivo
      if (logoFile) {
        const logoUrl = await uploadLogo(editId)
        if (!logoUrl) { setError('O logo não foi enviado: ' + logoErro.current); setSaving(false); return }
        payload.logo_url = logoUrl
      } else if (removeLogo) {
        payload.logo_url = null
      }
      const { error: err } = await sb.from('churches').update(payload).eq('id', editId)
      if (err) { setError(err.code === '23505' ? 'Slug já em uso.' : err.message); setSaving(false); return }
      if (removeLogo && !logoFile) {
        const delErr = await deleteLogoFiles(editId)
        if (delErr) alert('O logo foi removido da igreja, mas o arquivo não foi apagado do armazenamento: ' + delErr)
      }
      setShowForm(false)
      await load()
    } else {
      // Criar igreja
      const { data: newChurch, error: err } = await sb.from('churches').insert(payload).select().single()
      if (err) { setError(err.code === '23505' ? 'Slug já em uso.' : err.message); setSaving(false); return }
      // Upload logo
      if (logoFile && newChurch) {
        const logoUrl = await uploadLogo(newChurch.id)
        if (logoUrl) await sb.from('churches').update({ logo_url: logoUrl }).eq('id', newChurch.id)
        else alert('A igreja foi criada, mas o logo não foi enviado: ' + logoErro.current + ' Edite a igreja para enviar o logo de novo.')
      }
      setShowForm(false)
      setNewChurchId(newChurch.id)
      setNewChurchName(newChurch.name)
      setShowWizard(true)
      await load()
    }
    setSaving(false)
  }

  async function toggleActive(c) {
    if (c.is_active && !(await confirmDialog({ title: 'Desativar igreja', message: `Desativar a igreja "${c.name}"?`, confirmLabel: 'Desativar' }))) return
    await createClient().from('churches').update({ is_active: !c.is_active }).eq('id', c.id)
    await load()
  }

  return (
    <div className="ui-page">
      <PageHeader title="Igrejas" description="Organizações cadastradas no sistema"
        action={<div className="ui-head-actions">
          <ViewToggle value={viewMode} onChange={setViewMode} />
          <Button variant="primary" icon="add" onClick={openNew}>Nova igreja</Button>
        </div>} />

      {/* Wizard de onboarding */}
      {showWizard && (
        <div className="fade-up" style={{ marginBottom: '20px', padding: '20px 24px', borderRadius: '12px', background: 'rgba(99,102,241,0.08)', border: '1px solid rgba(99,102,241,0.25)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <div>
              <div style={{ fontSize: '14px', fontWeight: '600', color: 'var(--brand-light)', marginBottom: '6px' }}>
                <Icon name="celebrate" /> Igreja "{newChurchName}" criada com sucesso!
              </div>
              <div style={{ fontSize: '13px', color: 'var(--text-2)', marginBottom: '12px' }}>
                Próximo passo: crie o usuário administrador desta igreja.
              </div>
              <a
                href={`/admin/usuarios?church=${newChurchId}`}
                style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '8px 16px', background: 'var(--brand)', color: '#fff', borderRadius: '8px', fontSize: '13px', fontWeight: '500', textDecoration: 'none' }}>
                <Icon name="userAdd" size={14} />
                Criar usuário admin
              </a>
            </div>
            <Button size="sm" icon="close" aria-label="Fechar aviso" onClick={() => setShowWizard(false)} />
          </div>
        </div>
      )}

      {/* Formulário */}
      {showForm && (
        <Modal title={`${editId ? 'Editar' : 'Nova'} igreja`} busy={saving || uploadingLogo} dirty={JSON.stringify(form) !== snapshot.current || !!logoFile || removeLogo}
          onClose={() => { setShowForm(false); setEditId(null) }}
          footer={<>
            <Button onClick={() => { setShowForm(false); setEditId(null) }} disabled={saving || uploadingLogo}>Cancelar</Button>
            <Button variant="primary" onClick={save} disabled={saving || uploadingLogo}>{uploadingLogo ? 'Enviando logo...' : saving ? 'Salvando...' : editId ? 'Atualizar' : 'Criar igreja'}</Button>
          </>}>
          {error && <div className="ui-alert ui-alert-danger" role="alert">{error}</div>}

          {/* Upload de logo */}
          <div style={{ marginBottom: '16px' }}>
            <label className="ui-label">Logo da igreja</label>
            <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
              <div
                onClick={() => fileRef.current?.click()}
                style={{ width: '64px', height: '64px', borderRadius: '12px', background: 'var(--bg-3)', border: '2px dashed var(--border-md)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', overflow: 'hidden', flexShrink: 0, transition: 'border-color 0.15s' }}
                onMouseEnter={e => e.currentTarget.style.borderColor = 'var(--brand)'}
                onMouseLeave={e => e.currentTarget.style.borderColor = 'var(--border-md)'}>
                {logoPreview ? (
                  <img src={logoPreview} alt="Logo" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                ) : (
                  <Icon name="upload" size={20} />
                )}
              </div>
              <div>
                <div style={{ display: 'flex', gap: '8px' }}>
                  <Button size="sm" onClick={() => fileRef.current?.click()}>{logoPreview ? 'Trocar logo' : 'Enviar logo'}</Button>
                  {logoPreview && <Button size="sm" onClick={handleRemoveLogo} disabled={saving || uploadingLogo}>Remover logo</Button>}
                </div>
                <div style={{ fontSize: '11px', color: 'var(--text-3)', marginTop: '4px' }}>PNG, JPG ou SVG • Recomendado 200×200px</div>
              </div>
              <input ref={fileRef} type="file" accept="image/*" onChange={handleLogoChange} style={{ display: 'none' }} />
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div><label className="ui-label">Nome *</label><input value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value, slug: f.slug || toSlug(e.target.value) }))} ref={firstRef} placeholder="Ex: Poiema Blumenau" /></div>
            <div><label className="ui-label">Slug (único)</label><input value={form.slug} onChange={e => setForm(f => ({ ...f, slug: e.target.value }))} style={{ fontFamily: 'monospace', fontSize: '13px' }} placeholder="poiema-blumenau" /></div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 80px', gap: '10px' }}>
              <div><label className="ui-label">Cidade</label><input value={form.city} onChange={e => setForm(f => ({ ...f, city: e.target.value }))} placeholder="Blumenau" /></div>
              <div><label className="ui-label">Estado</label><input value={form.state} onChange={e => setForm(f => ({ ...f, state: e.target.value }))} placeholder="SC" maxLength={2} /></div>
            </div>
          </div>

        </Modal>
      )}

      {/* Lista */}
      {loading ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          {[1, 2].map(i => <div key={i} className="skeleton" style={{ height: '72px', borderRadius: '12px' }} />)}
        </div>
      ) : churches.length === 0 ? (
        <Card className="ui-empty">Nenhuma igreja cadastrada.</Card>
      ) : viewMode === 'list' ? (
        <Table
          rows={churches}
          rowKey={c => c.id}
          dimmed={c => !c.is_active}
          columns={[
            { header: 'Logo', kind: 'avatar', cell: c => (
              <div style={{ width: '32px', height: '32px', borderRadius: '8px', background: 'var(--brand-dim)', display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
                {c.logo_url ? <img src={c.logo_url} alt={c.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }}/> : <span style={{ fontSize: '14px', fontWeight: '700', color: 'var(--brand-light)' }}>{c.name.charAt(0).toUpperCase()}</span>}
              </div>
            ) },
            { header: 'Nome', kind: 'primary', sortValue: c => c.name, cell: c => c.name },
            { header: 'Cidade / UF', sortValue: c => c.city || '', cell: c => [c.city, c.state].filter(Boolean).join(', ') || '—' },
            { header: 'Slug', cell: c => <span style={{ fontFamily: 'monospace', fontSize: '12px' }}>{c.slug}</span> },
            { header: 'Usuários', align: 'center', sortValue: c => c._users ?? 0, cell: c => c._users },
            { header: 'Status', align: 'center', cell: c => <ActiveBadge active={c.is_active} on="Ativa" off="Inativa" /> },
            { header: 'Ações', kind: 'actions', cell: c => <>
              <Button size="sm" icon="edit" onClick={() => openEdit(c)}>Editar</Button>
              <Button size="sm" variant={c.is_active ? 'danger' : 'secondary'} icon={c.is_active ? 'deactivate' : 'activate'} onClick={() => toggleActive(c)}>{c.is_active ? 'Desativar' : 'Ativar'}</Button>
            </> },
          ]}
        />
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          {churches.map(c => (
            <Card key={c.id} className={c.is_active ? 'ui-list-card' : 'ui-list-card is-off'}>
              <div className="ui-list-card-body">
                <div style={{ width: '44px', height: '44px', borderRadius: '10px', background: 'var(--brand-dim)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, overflow: 'hidden' }}>
                  {c.logo_url ? (
                    <img src={c.logo_url} alt={c.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                  ) : (
                    <span style={{ fontSize: '18px', fontWeight: '700', color: 'var(--brand-light)' }}>{c.name.charAt(0).toUpperCase()}</span>
                  )}
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: '14px', fontWeight: '600', color: 'var(--text-1)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{c.name}</div>
                  <div style={{ fontSize: '11px', color: 'var(--text-3)', marginTop: '3px', display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                    {(c.city || c.state) && <span>{[c.city, c.state].filter(Boolean).join(', ')}</span>}
                    <span style={{ fontFamily: 'monospace' }}>{c.slug}</span>
                    <span style={{ color: 'var(--text-2)' }}>{c._users} usuário(s)</span>
                  </div>
                </div>
                <ActiveBadge active={c.is_active} on="Ativa" off="Inativa" />
              </div>
              <div className="ui-list-card-foot">
              <Button size="sm" icon="edit" onClick={() => openEdit(c)}>Editar</Button>
              <Button size="sm" variant={c.is_active ? 'danger' : 'secondary'} icon={c.is_active ? 'deactivate' : 'activate'} onClick={() => toggleActive(c)}>{c.is_active ? 'Desativar' : 'Ativar'}</Button>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  )
}
