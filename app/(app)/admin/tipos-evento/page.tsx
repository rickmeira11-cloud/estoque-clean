'use client'
import { confirmDialog } from '@/components/ConfirmDialog'
import { type Column } from '@/components/DataTable'
import Button from '@/components/ui/Button'
import Card from '@/components/ui/Card'
import Modal from '@/components/ui/Modal'
import Table from '@/components/ui/Table'
import Icon from '@/components/ui/Icon'
import CrudPage from '@/components/ui/CrudPage'
import { ActiveBadge } from '@/components/ui/StatusBadge'
import { useEffect, useRef, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { useProfile } from '@/hooks/useProfile'
import type { FieldDef } from '@/components/ui/crud-types'

type EventType = { id: string; name: string; is_active: boolean }

type FieldType = 'number' | 'text' | 'textarea' | 'boolean' | 'date' | 'member_relation'
const FIELD_TYPE_LABEL: Record<FieldType, string> = {
  number: 'Número', text: 'Texto curto', textarea: 'Texto longo',
  boolean: 'Sim/Não', date: 'Data', member_relation: 'Relação com membros',
}
type TypeField = { id: string; event_type_id: string; field_key: string; label: string; field_type: FieldType; is_required: boolean; sort_order: number; is_active: boolean; required_after_event: boolean }

const FIELDS: FieldDef[] = [
  { type: 'text', key: 'name', label: 'Nome', placeholder: 'Ex: Culto, Batismo...', required: true },
]

const INITIAL = { name: '' }

function slugify(s: string): string {
  return s.toLowerCase().trim()
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '')
}

const blankCustomField = { label: '', field_type: 'text' as FieldType, is_required: false, required_after_event: false }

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
  const fieldSnap = useRef(JSON.stringify(blankCustomField))
  const fieldDirty = showFieldForm && JSON.stringify(fieldForm) !== fieldSnap.current

  function openNewField() {
    fieldSnap.current = JSON.stringify(blankCustomField)
    setEditFieldId(null)
    setFieldForm(blankCustomField)
    setFieldError(null)
    setShowFieldForm(true)
  }

  function openEditField(f: TypeField) {
    const initial = { label: f.label, field_type: f.field_type, is_required: f.is_required, required_after_event: f.required_after_event }
    fieldSnap.current = JSON.stringify(initial)
    setEditFieldId(f.id)
    setFieldForm(initial)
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
        required_after_event: fieldForm.required_after_event,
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
        required_after_event: fieldForm.required_after_event,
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
      <CrudPage<EventType>
        title="Tipos de Evento"
        subtitle="Tipos disponíveis ao criar eventos"
        emptyIcon="🏷️"
        emptyText="Nenhum tipo cadastrado."
        newLabel="Novo tipo"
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
          { header: 'Status', align: 'center', cell: x => <ActiveBadge active={x.is_active} /> },
        ]}
        rowActions={(et, actions, isAdmin) => (<>
          <Button size="sm" variant={selected?.id === et.id ? 'primary' : 'secondary'} icon="fields" aria-expanded={selected?.id === et.id} onClick={() => setSelected(selected?.id === et.id ? null : et)}>Campos personalizados</Button>
          {isAdmin && <>
            <Button size="sm" icon="edit" onClick={actions.onEdit}>Editar</Button>
            <Button size="sm" variant={et.is_active ? 'danger' : 'secondary'} icon={et.is_active ? 'deactivate' : 'activate'} onClick={actions.onToggle}>{et.is_active ? 'Desativar' : 'Ativar'}</Button>
            <Button size="sm" variant="danger" icon="delete" onClick={actions.onDelete}>Excluir</Button>
          </>}
        </>)}
        expanded={et => selected?.id === et.id && (
          <div>
                <div className="ui-sub-head">
                  <span className="ui-sub-title">Campos personalizados</span>
                  {isAdmin && <Button size="sm" icon="add" onClick={openNewField}>Novo campo</Button>}
                </div>

                {showFieldForm && (
                  <Modal title={editFieldId ? 'Editar campo' : 'Novo campo'} busy={fieldSaving} dirty={fieldDirty} onClose={() => setShowFieldForm(false)}
                    footer={close => <>
                      <Button onClick={close} disabled={fieldSaving}>Cancelar</Button>
                      <Button variant="primary" onClick={saveField} disabled={fieldSaving}>{fieldSaving ? 'Salvando…' : 'Salvar'}</Button>
                    </>}>
                    {fieldError && <div className="ui-alert ui-alert-danger" role="alert">{fieldError}</div>}
                    <div>
                      <label className="ui-label">Label *</label>
                      <input value={fieldForm.label} onChange={e => setFieldForm(f => ({ ...f, label: e.target.value }))} placeholder="Ex: Quantidade de batizados" />
                    </div>
                    <div>
                      <label className="ui-label">Tipo do campo</label>
                      <select value={fieldForm.field_type} onChange={e => setFieldForm(f => ({ ...f, field_type: e.target.value as FieldType }))} disabled={!!editFieldId}>
                        {Object.entries(FIELD_TYPE_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                      </select>
                      {editFieldId && <p className="ui-hint">O tipo não pode ser alterado após criado.</p>}
                    </div>
                    <label className="ui-check">
                      <input type="checkbox" checked={fieldForm.is_required} onChange={e => setFieldForm(f => ({ ...f, is_required: e.target.checked, required_after_event: e.target.checked ? false : f.required_after_event }))} />
                      Sempre obrigatório (desde o cadastro)
                    </label>
                    <label className="ui-check">
                      <input type="checkbox" checked={fieldForm.required_after_event} onChange={e => setFieldForm(f => ({ ...f, required_after_event: e.target.checked, is_required: e.target.checked ? false : f.is_required }))} />
                      Só exigir a partir da data do evento
                    </label>
                  </Modal>
                )}

                {(typeFields[et.id]?.length ?? 0) > 0 ? (
                  <Table<TypeField>
                    rows={typeFields[et.id]}
                    rowKey={f => f.id}
                    dimmed={f => !f.is_active}
                    columns={[
                      { header: 'Campo', kind: 'primary', cell: f => <>{f.label} {f.is_required && <span style={{ color: 'var(--empty)' }}>*</span>}{f.required_after_event && <span className="ui-hint"> (obrigatório após o evento)</span>}</> },
                      { header: 'Tipo', cell: f => FIELD_TYPE_LABEL[f.field_type] },
                      { header: 'Chave', cell: f => f.field_key },
                      { header: 'Status', align: 'center', cell: f => <ActiveBadge active={f.is_active} /> },
                      ...(isAdmin ? [{ header: 'Ações', kind: 'actions', cell: f => <>
                        <Button size="sm" icon="edit" onClick={() => openEditField(f)}>Editar</Button>
                        <Button size="sm" variant={f.is_active ? 'danger' : 'secondary'} icon={f.is_active ? 'deactivate' : 'activate'} onClick={() => toggleFieldActive(f)}>{f.is_active ? 'Desativar' : 'Ativar'}</Button>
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
        <div className="ui-toast" role="status"><Icon name="success" />{flash}</div>
      )}
    </div>
  )
}
