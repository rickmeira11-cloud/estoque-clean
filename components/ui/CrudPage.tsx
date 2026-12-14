'use client'
// Versão do AdminTable montada sobre os componentes de fundação (mesmas props).
// Por enquanto só Depósitos usa; as demais telas migram trocando o import.
import { useRef, useState } from 'react'
import DataTable from '@/components/DataTable'
import type { AdminTableProps } from '@/components/AdminTable'
import PageHeader from './PageHeader'
import Card from './Card'
import Button from './Button'
import Icon from './Icon'

export default function CrudPage<T extends { id: string }>({
  title, subtitle, emptyText, newLabel = 'Novo',
  isAdmin, loading, items,
  fields, initialForm, formTitle, onEditInit, onSave,
  onDelete, onToggle, columns, rowActions, expanded, dimmed,
  getSearchText, searchPlaceholder = 'Buscar...',
}: AdminTableProps<T>) {
  const [showForm, setShowForm] = useState(false)
  const [editId,   setEditId]   = useState<string | null>(null)
  const [form,     setForm]     = useState<Record<string, string>>(initialForm)
  const [saving,   setSaving]   = useState(false)
  const [error,    setError]    = useState<string | null>(null)
  const [success,  setSuccess]  = useState('')
  const [search,   setSearch]   = useState('')
  const formRef  = useRef<HTMLDivElement>(null)
  const firstRef = useRef<HTMLInputElement>(null)

  function flash(msg: string) {
    setSuccess(msg)
    setTimeout(() => setSuccess(''), 3000)
  }

  function open(id: string | null, values: Record<string, string>) {
    setEditId(id); setForm(values); setError(null); setShowForm(true)
    setTimeout(() => { formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); firstRef.current?.focus() }, 100)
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
    <div className="ui-page">
      <PageHeader title={title} description={subtitle}
        action={isAdmin && <Button variant="primary" icon="add" onClick={() => open(null, initialForm)}>{newLabel}</Button>} />

      {getSearchText && !loading && items.length > 0 && (
        <div className="ui-search">
          <Icon name="search" />
          <input value={search} onChange={e => setSearch(e.target.value)} placeholder={searchPlaceholder} aria-label={searchPlaceholder} />
        </div>
      )}

      {success && <div className="ui-alert ui-alert-success" role="status"><Icon name="success" />{success}</div>}

      {showForm && (
        <Card ref={formRef} className="ui-form">
          <h2 className="ui-section-title">{formTitle ? formTitle(isEditing) : isEditing ? 'Editar' : 'Novo'}</h2>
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
          <div className="ui-actions">
            <Button onClick={() => { setShowForm(false); setEditId(null) }}>Cancelar</Button>
            <Button variant="primary" onClick={handleSave} disabled={saving}>{saving ? 'Salvando...' : isEditing ? 'Atualizar' : 'Criar'}</Button>
          </div>
        </Card>
      )}

      {loading ? (
        <Card className="ui-empty">Carregando...</Card>
      ) : items.length === 0 ? (
        <Card className="ui-empty">{emptyText ?? 'Nenhum item cadastrado ainda.'}</Card>
      ) : filtered.length === 0 ? (
        <Card className="ui-empty">Nenhum item encontrado para essa busca.</Card>
      ) : (
        <div className="ui-table">
          <DataTable<T>
            rows={filtered}
            rowKey={item => item.id}
            dimmed={dimmed}
            expanded={expanded}
            sortIcon={dir => <Icon name={dir === 1 ? 'sortAsc' : dir === -1 ? 'sortDesc' : 'sortNone'} size={12} />}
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
        </div>
      )}
    </div>
  )
}
