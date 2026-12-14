'use client'
import { confirmDialog } from '@/components/ConfirmDialog'
import DataTable, { RowButton, Badge, type Column } from '@/components/DataTable'
import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { useProfile } from '@/hooks/useProfile'
import AdminTable, { type FieldDef } from '@/components/AdminTable'

type EventType = { id: string; name: string; is_active: boolean }

type FieldType = 'number' | 'text' | 'textarea' | 'boolean' | 'date' | 'member_relation'
const FIELD_TYPE_LABEL: Record<FieldType, string> = {
  number: 'Número', text: 'Texto curto', textarea: 'Texto longo',
  boolean: 'Sim/Não', date: 'Data', member_relation: 'Relação com membros',
}
type TypeField = { id: string; event_type_id: string; field_key: string; label: string; field_type: FieldType; is_required: boolean; sort_order: number; is_active: boolean }

const FIELDS: FieldDef[] = [
  { type: 'text', key: 'name', label: 'Nome', placeholder: 'Ex: Culto, Batismo...', required: true },
]

const INITIAL = { name: '' }

function slugify(s: string): string {
  return s.toLowerCase().trim()
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '')
}

const blankCustomField = { label: '', field_type: 'text' as FieldType, is_required: false }

export default function TiposEventoPage() {
  const { profile, isAdmin } = useProfile()
  const [types,   setTypes]   = useState<EventType[]>([])
  const [loading, setLoading] = useState(true)
  const [selected, setSelected] = useState<EventType | null>(null)
  const [typeFields, setTypeFields] = useState<Record<string, TypeField[]>>({})

  const [showFieldForm, setShowFieldForm] = useState(false)
  const [editFieldId, setEditFieldId] = useState<string | null>(null)
  const [fieldForm, setFieldForm] = useState(blankCustomField)
  const [fieldSaving, setFieldSaving] = useState(false)
  const [fieldError, setFieldError] = useState<string | null>(null)
  const [flash, setFlash] = useState<string | null>(null)

  useEffect(() => { if (profile?.church_id) load() }, [profile?.church_id])

  function showFlash(msg: string) { setFlash(msg); setTimeout(() => setFlash(null), 3000) }

  async function load() {
    setLoading(true)
    const sb = createClient()
    const { data } = await sb.from('event_types').select('*').eq('church_id', profile!.church_id).order('name')
    if (data) {
      setTypes(data as EventType[])
      const withFields: Record<string, TypeField[]> = {}
      await Promise.all(data.map(async (t: EventType) => {
        const { data: fs } = await sb.from('event_type_fields').select('*').eq('event_type_id', t.id).order('sort_order')
        withFields[t.id] = (fs || []) as TypeField[]
      }))
      setTypeFields(withFields)
    }
    setLoading(false)
  }

  async function onSave(form: Record<string, string>, editId: string | null): Promise<string | null> {
    if (!form.name.trim()) return 'Nome é obrigatório'
    const sb = createClient()
    const payload = { church_id: profile!.church_id, name: form.name.trim() }
    const { error } = editId
      ? await sb.from('event_types').update(payload).eq('id', editId)
      : await sb.from('event_types').insert(payload)
    if (error) return error.message
    await load()
    return null
  }

  async function onDelete(et: EventType): Promise<string | null> {
    if (!(await confirmDialog({ title: 'Excluir tipo de evento', message: `Excluir tipo "${et.name}"? Eventos vinculados perderão o tipo.`, confirmLabel: 'Excluir' }))) return null
    await createClient().from('event_types').delete().eq('id', et.id)
    await load()
    return 'Tipo excluído!'
  }

  async function onToggle(et: EventType) {
    if (et.is_active && !(await confirmDialog({ title: 'Desativar tipo de evento', message: `Desativar o tipo "${et.name}"?`, confirmLabel: 'Desativar' }))) return
    await createClient().from('event_types').update({ is_active: !et.is_active }).eq('id', et.id)
    await load()
  }

  // ── Campos personalizados ──
  function openNewField() {
    setEditFieldId(null)
    setFieldForm(blankCustomField)
    setFieldError(null)
    setShowFieldForm(true)
  }

  function openEditField(f: TypeField) {
    setEditFieldId(f.id)
    setFieldForm({ label: f.label, field_type: f.field_type, is_required: f.is_required })
    setFieldError(null)
    setShowFieldForm(true)
  }

  async function saveField() {
    if (!selected) return
    if (!fieldForm.label.trim()) { setFieldError('Label é obrigatório'); return }
    setFieldSaving(true); setFieldError(null)
    const sb = createClient()
    const existing = typeFields[selected.id] || []

    if (editFieldId) {
      const { error } = await sb.from('event_type_fields').update({
        label: fieldForm.label.trim(),
        field_type: fieldForm.field_type,
        is_required: fieldForm.is_required,
      }).eq('id', editFieldId)
      if (error) { setFieldError(error.message); setFieldSaving(false); return }
    } else {
      const field_key = slugify(fieldForm.label)
      if (!field_key) { setFieldError('Label inválido para gerar chave do campo'); setFieldSaving(false); return }
      if (existing.some(f => f.field_key === field_key)) { setFieldError('Já existe um campo com essa chave neste tipo.'); setFieldSaving(false); return }
      const { error } = await sb.from('event_type_fields').insert({
        event_type_id: selected.id,
        field_key,
        label: fieldForm.label.trim(),
        field_type: fieldForm.field_type,
        is_required: fieldForm.is_required,
        sort_order: existing.length,
      })
      if (error) { setFieldError(error.code === '23505' ? 'Já existe um campo com essa chave neste tipo.' : error.message); setFieldSaving(false); return }
    }

    setShowFieldForm(false)
    await load()
    showFlash(editFieldId ? 'Campo atualizado!' : 'Campo criado!')
    setFieldSaving(false)
  }

  async function toggleFieldActive(f: TypeField) {
    if (f.is_active && !(await confirmDialog({ title: 'Desativar campo', message: 'Desativar este campo do tipo de evento?', confirmLabel: 'Desativar' }))) return
    await createClient().from('event_type_fields').update({ is_active: !f.is_active }).eq('id', f.id)
    await load()
  }

  return (
    <div>
      <AdminTable<EventType>
        title="Tipos de Evento"
        subtitle="Tipos disponíveis ao criar eventos"
        emptyIcon="🏷️"
        emptyText="Nenhum tipo cadastrado."
        newLabel="+ Novo tipo"
        isAdmin={isAdmin}
        loading={loading}
        items={types}
        fields={FIELDS}
        initialForm={INITIAL}
        formTitle={editing => editing ? 'Editar tipo' : 'Novo tipo'}
        onEditInit={et => ({ name: et.name })}
        onSave={onSave}
        onDelete={onDelete}
        onToggle={onToggle}
        getSearchText={et => et.name}
        searchPlaceholder="Buscar tipo de evento..."
        dimmed={et => !et.is_active}
        columns={[
          { header: 'Nome', kind: 'primary', sortValue: et => et.name, cell: et => et.name },
          { header: 'Campos', align: 'center', sortValue: et => typeFields[et.id]?.length ?? 0, cell: et => typeFields[et.id]?.length ?? 0 },
          { header: 'Status', align: 'center', cell: x => <Badge tone={x.is_active ? 'ok' : 'muted'}>{x.is_active ? 'Ativo' : 'Inativo'}</Badge> },
        ]}
        rowActions={(et, actions, isAdmin) => (<>
          <RowButton tone={selected?.id === et.id ? 'active' : 'default'} onClick={() => setSelected(selected?.id === et.id ? null : et)}>Campos personalizados</RowButton>
          {isAdmin && <>
            <RowButton onClick={actions.onEdit}>Editar</RowButton>
            <RowButton tone={et.is_active ? 'danger' : 'ok'} onClick={actions.onToggle}>{et.is_active ? 'Desativar' : 'Ativar'}</RowButton>
            <RowButton tone="danger" onClick={actions.onDelete} title="Excluir">✕</RowButton>
          </>}
        </>)}
        expanded={et => selected?.id === et.id && (
          <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                  <span style={{ fontSize: '12px', fontWeight: '600', color: 'var(--text-2)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Campos personalizados</span>
                  {isAdmin && <button onClick={openNewField} style={{ padding: '4px 10px', borderRadius: '6px', background: 'var(--brand-dim)', border: '1px solid var(--brand)', color: 'var(--brand-light)', cursor: 'pointer', fontSize: '11px' }}>+ Novo campo</button>}
                </div>

                {showFieldForm && (
                  <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: 'var(--radius)', padding: '14px', marginBottom: '12px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                    {fieldError && <div style={{ padding: '8px 12px', borderRadius: '6px', background: 'rgba(239,68,68,0.1)', color: 'var(--empty)', fontSize: '13px' }}>{fieldError}</div>}
                    <div>
                      <label style={{ fontSize: '12px', color: 'var(--text-2)', display: 'block', marginBottom: '4px' }}>Label *</label>
                      <input value={fieldForm.label} onChange={e => setFieldForm(f => ({ ...f, label: e.target.value }))} placeholder="Ex: Quantidade de batizados"
                        style={{ width: '100%', padding: '7px 10px', borderRadius: '6px', background: 'var(--bg-3)', border: '1px solid var(--border)', color: 'var(--text-1)', fontSize: '13px', boxSizing: 'border-box' }} />
                    </div>
                    <div>
                      <label style={{ fontSize: '12px', color: 'var(--text-2)', display: 'block', marginBottom: '4px' }}>Tipo do campo</label>
                      <select value={fieldForm.field_type} onChange={e => setFieldForm(f => ({ ...f, field_type: e.target.value as FieldType }))} disabled={!!editFieldId}
                        style={{ width: '100%', padding: '7px 10px', borderRadius: '6px', background: 'var(--bg-3)', border: '1px solid var(--border)', color: 'var(--text-1)', fontSize: '13px' }}>
                        {Object.entries(FIELD_TYPE_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                      </select>
                      {editFieldId && <p style={{ fontSize: '11px', color: 'var(--text-3)', marginTop: '4px' }}>O tipo não pode ser alterado após criado.</p>}
                    </div>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '13px', color: 'var(--text-1)' }}>
                      <input type="checkbox" checked={fieldForm.is_required} onChange={e => setFieldForm(f => ({ ...f, is_required: e.target.checked }))} />
                      Campo obrigatório
                    </label>
                    <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
                      <button onClick={() => setShowFieldForm(false)} style={{ padding: '6px 14px', borderRadius: '6px', background: 'transparent', border: '1px solid var(--border)', color: 'var(--text-3)', cursor: 'pointer', fontSize: '12px' }}>Cancelar</button>
                      <button onClick={saveField} disabled={fieldSaving} style={{ padding: '6px 14px', borderRadius: '6px', background: 'var(--brand)', border: 'none', color: '#fff', cursor: 'pointer', fontSize: '12px', opacity: fieldSaving ? 0.6 : 1 }}>{fieldSaving ? 'Salvando…' : 'Salvar'}</button>
                    </div>
                  </div>
                )}

                {(typeFields[et.id]?.length ?? 0) > 0 ? (
                  <DataTable<TypeField>
                    rows={typeFields[et.id]}
                    rowKey={f => f.id}
                    dimmed={f => !f.is_active}
                    columns={[
                      { header: 'Campo', kind: 'primary', cell: f => <>{f.label} {f.is_required && <span style={{ color: 'var(--empty)' }}>*</span>}</> },
                      { header: 'Tipo', cell: f => FIELD_TYPE_LABEL[f.field_type] },
                      { header: 'Chave', cell: f => f.field_key },
                      { header: 'Status', align: 'center', cell: f => <Badge tone={f.is_active ? 'ok' : 'muted'}>{f.is_active ? 'Ativo' : 'Inativo'}</Badge> },
                      ...(isAdmin ? [{ header: 'Ações', kind: 'actions', cell: f => <>
                        <RowButton onClick={() => openEditField(f)}>Editar</RowButton>
                        <RowButton tone={f.is_active ? 'danger' : 'ok'} onClick={() => toggleFieldActive(f)}>{f.is_active ? 'Desativar' : 'Ativar'}</RowButton>
                      </> } as Column<TypeField>] : []),
                    ]}
                  />
                ) : (
                  !showFieldForm && <p style={{ fontSize: '13px', color: 'var(--text-3)', margin: 0 }}>Nenhum campo personalizado ainda.</p>
                )}
          </div>
        )}
      />
      {flash && (
        <div style={{ position: 'fixed', bottom: '24px', right: '24px', padding: '10px 18px', borderRadius: '8px', background: 'var(--ok)', color: '#fff', fontSize: '13px', fontWeight: 500, zIndex: 1000, boxShadow: '0 4px 12px rgba(0,0,0,0.3)' }}>
          {flash}
        </div>
      )}
    </div>
  )
}
