'use client'
// Versão do AdminTable montada sobre os componentes de fundação (mesmas props).
// Por enquanto só Depósitos usa; as demais telas migram trocando o import.
import { useRef, useState } from 'react'
import Table from './Table'
import SearchInput from './SearchInput'
import type { AdminTableProps } from '@/components/AdminTable'
import PageHeader from './PageHeader'
import Card from './Card'
import Modal from './Modal'
import Button from './Button'
import Icon from './Icon'

export default function CrudPage<T extends { id: string }>({
  title, subtitle, emptyText, newLabel = 'Novo',
  isAdmin, loading, items,
  fields, initialForm, formTitle, onEditInit, onSave,
  onDelete, onToggle, columns, rowActions, expanded, dimmed,
  getSearchText, searchPlaceholder = 'Buscar...', width = 'default',
}: AdminTableProps<T> & {
  /** 'wide' (~1400px) para telas com muitas colunas */
  width?: 'default' | 'wide'
}) {
  const [showForm, setShowForm] = useState(false)
  const [editId,   setEditId]   = useState<string | null>(null)
  const [form,     setForm]     = useState<Record<string, string>>(initialForm)
  const [saving,   setSaving]   = useState(false)
  const [error,    setError]    = useState<string | null>(null)
  const [success,  setSuccess]  = useState('')
  const [search,   setSearch]   = useState('')
  const snapshot = useRef('')
  const firstRef = useRef<HTMLInputElement>(null)

  function flash(msg: string) {
    setSuccess(msg)
    setTimeout(() => setSuccess(''), 3000)
  }

  function open(id: string | null, values: Record<string, string>) {
    setEditId(id); setForm(values); setError(null); setShowForm(true); snapshot.current = JSON.stringify(values)
    setTimeout(() => firstRef.current?.focus(), 100)
  }

  async function handleSave() {
    setSaving(true); setError(null)
    const err = await onSave(form, editId)
    if (err) { setError(err); setSaving(false); return }
    setShowForm(false); setForm(initialForm); setEditId(null)
    flash(editId ? 'Atualizado!' : 'Criado!')
    setSaving(false)
  }

  async function handleDelete(item: T) {
    if (!onDelete) return
    const msg = await onDelete(item)
    if (msg) flash(msg)
  }

  const isEditing = editId !== null
  const term = search.trim().toLowerCase()
  const filtered = getSearchText && term ? items.filter(i => getSearchText(i).toLowerCase().includes(term)) : items

  return (
    <div className={width === 'wide' ? 'ui-page ui-page-wide' : 'ui-page'}>
      <PageHeader title={title} description={subtitle}
        action={isAdmin && <Button variant="primary" icon="add" onClick={() => open(null, initialForm)}>{newLabel}</Button>} />

      {getSearchText && !loading && items.length > 0 && (
        <SearchInput value={search} onChange={setSearch} placeholder={searchPlaceholder} />
      )}

      {success && <div className="ui-alert ui-alert-success" role="status"><Icon name="success" />{success}</div>}

      {showForm && (
        <Modal title={formTitle ? formTitle(isEditing) : isEditing ? 'Editar' : 'Novo'} busy={saving} dirty={JSON.stringify(form) !== snapshot.current}
          onClose={() => { setShowForm(false); setEditId(null) }}
          footer={<>
            <Button onClick={() => { setShowForm(false); setEditId(null) }} disabled={saving}>Cancelar</Button>
            <Button variant="primary" onClick={handleSave} disabled={saving}>{saving ? 'Salvando...' : isEditing ? 'Atualizar' : 'Criar'}</Button>
          </>}>
          <div className="ui-form-grid">
            {fields.map((field, i) => (
              <div key={field.key}>
                <label className="ui-label">{field.label}{'required' in field && field.required ? ' *' : ''}</label>
                {field.type === 'slot' ? (
                  field.render(form[field.key] ?? '', v => setForm(f => ({ ...f, [field.key]: v })))
                ) : field.type === 'select' ? (
                  <select value={form[field.key] ?? ''} onChange={e => setForm(f => ({ ...f, [field.key]: e.target.value }))}>
                    {field.options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                  </select>
                ) : (
                  <input ref={i === 0 ? firstRef : undefined} type={field.type} value={form[field.key] ?? ''}
                    onChange={e => setForm(f => ({ ...f, [field.key]: e.target.value }))}
                    placeholder={field.placeholder}
                    onKeyDown={e => e.key === 'Enter' && handleSave()} />
                )}
              </div>
            ))}
          </div>
          {error && <div className="ui-alert ui-alert-danger" role="alert">{error}</div>}
        </Modal>
      )}

      {loading ? (
        <Card className="ui-empty">Carregando...</Card>
      ) : items.length === 0 ? (
        <Card className="ui-empty">{emptyText ?? 'Nenhum item cadastrado ainda.'}</Card>
      ) : filtered.length === 0 ? (
        <Card className="ui-empty">Nenhum item encontrado para essa busca.</Card>
      ) : (
        <Table<T>
          rows={filtered}
          rowKey={item => item.id}
          dimmed={dimmed}
          expanded={expanded}
          columns={rowActions && (isAdmin || expanded) ? [...columns, {
            header: 'Ações',
            kind: 'actions',
            cell: item => rowActions(item, {
              onEdit:   () => open(item.id, onEditInit(item)),
              onDelete: onDelete ? () => handleDelete(item) : undefined,
              onToggle: onToggle ? () => onToggle(item) : undefined,
            }, isAdmin),
          }] : columns}
        />
      )}
    </div>
  )
}
