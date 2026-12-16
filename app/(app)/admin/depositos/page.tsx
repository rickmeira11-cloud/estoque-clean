'use client'
import { confirmDialog } from '@/components/ConfirmDialog'
import Button from '@/components/ui/Button'
import PageHeader from '@/components/ui/PageHeader'
import { ActiveBadge } from '@/components/ui/StatusBadge'
import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { useProfile } from '@/hooks/useProfile'
import CrudPage from '@/components/ui/CrudPage'
import type { FieldDef } from '@/components/ui/crud-types'

type Location = { id: string; name: string; description: string | null; is_active: boolean }

const FIELDS: FieldDef[] = [
  { type: 'text', key: 'name',        label: 'Nome',      placeholder: 'Ex: Almoxarifado', required: true },
  { type: 'text', key: 'description', label: 'Descrição', placeholder: 'Ex: Depósito principal do térreo' },
]

const INITIAL = { name: '', description: '' }

export default function DepositosPage() {
  const { profile, isAdmin } = useProfile()
  const [locations, setLocations] = useState<Location[]>([])
  const [loading,   setLoading]   = useState(true)

  useEffect(() => { if (profile?.church_id) load() }, [profile?.church_id])

  async function load() {
    setLoading(true)
    const { data } = await createClient()
      .from('locations').select('*')
      .eq('church_id', profile!.church_id)
      .order('name')
    if (data) setLocations(data as Location[])
    setLoading(false)
  }

  async function onSave(form: Record<string, string>, editId: string | null): Promise<string | null> {
    if (!form.name.trim()) return 'Nome obrigatório'
    const sb = createClient()
    const payload = { church_id: profile!.church_id, name: form.name.trim(), description: form.description || null }
    const { error } = editId
      ? await sb.from('locations').update(payload).eq('id', editId)
      : await sb.from('locations').insert(payload)
    if (error) return error.message
    await load()
    return null
  }

  async function onToggle(loc: Location) {
    if (loc.is_active && !(await confirmDialog({ title: 'Desativar depósito', message: `Desativar o depósito "${loc.name}"?`, confirmLabel: 'Desativar' }))) return
    await createClient().from('locations').update({ is_active: !loc.is_active }).eq('id', loc.id)
    await load()
  }

  if (!isAdmin) return (
    <div className="ui-page">
      <PageHeader title="Depósitos" description="Sem permissão." />
    </div>
  )

  return (
    <CrudPage<Location>
      title="Depósitos"
      subtitle="Locais de armazenamento dos produtos"
      emptyText="Nenhum depósito cadastrado."
      newLabel="Novo depósito"
      isAdmin={isAdmin}
      loading={loading}
      items={locations}
      fields={FIELDS}
      initialForm={INITIAL}
      formTitle={editing => editing ? 'Editar depósito' : 'Novo depósito'}
      onEditInit={loc => ({ name: loc.name, description: loc.description || '' })}
      onSave={onSave}
      onToggle={onToggle}
      getSearchText={l => l.name + ' ' + (l.description || '')}
      searchPlaceholder="Buscar depósito..."
      dimmed={l => !l.is_active}
      columns={[
        { header: 'Nome', kind: 'primary', sortValue: l => l.name, cell: l => l.name },
        { header: 'Descrição', sortValue: l => l.description || '', cell: l => l.description || '—' },
        { header: 'Status', align: 'center', cell: x => <ActiveBadge active={x.is_active} /> },
      ]}
      rowActions={(loc, actions) => (<>
        <Button size="sm" icon="edit" onClick={actions.onEdit}>Editar</Button>
        <Button size="sm" variant={loc.is_active ? 'danger' : 'secondary'} icon={loc.is_active ? 'deactivate' : 'activate'} onClick={actions.onToggle}>{loc.is_active ? 'Desativar' : 'Ativar'}</Button>
      </>)}
    />
  )
}
