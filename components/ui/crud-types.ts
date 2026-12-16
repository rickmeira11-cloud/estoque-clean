import type { ReactNode } from 'react'
import type { Column } from '@/components/DataTable'

// Tipos do CRUD padrão (CrudPage). Vieram do antigo AdminTable, removido por estar sem uso.
export type FieldDef =
  | { type: 'text' | 'date'; key: string; label: string; placeholder?: string; required?: boolean }
  | { type: 'select'; key: string; label: string; required?: boolean; options: { value: string; label: string }[] }
  | { type: 'slot'; key: string; label: string; render: (value: string, onChange: (v: string) => void) => ReactNode }

type Actions = {
  onEdit: () => void
  onDelete?: () => void
  onToggle?: () => void
}

export type CrudPageProps<T extends { id: string }> = {
  title: string
  subtitle: string
  emptyIcon?: string
  emptyText?: string
  newLabel?: string
  isAdmin: boolean
  loading: boolean
  items: T[]
  fields: FieldDef[]
  initialForm: Record<string, string>
  formTitle?: (editing: boolean) => string
  onEditInit: (item: T) => Record<string, string>
  /** Returns null on success, an error string on failure. Return null (no-op) if user cancelled. */
  onSave: (form: Record<string, string>, editId: string | null) => Promise<string | null>
  /** Returns a success message string, or null if the action was cancelled (e.g. user dismissed confirm). */
  onDelete?: (item: T) => Promise<string | null>
  onToggle?: (item: T) => Promise<void>
  /** Colunas de dados; a coluna de ações vem de rowActions */
  columns: Column<T>[]
  rowActions?: (item: T, actions: Actions, isAdmin: boolean) => ReactNode
  expanded?: (item: T) => ReactNode
  dimmed?: (item: T) => boolean
  /** Quando informado, exibe uma busca por texto acima da lista, filtrando pelos campos retornados aqui. */
  getSearchText?: (item: T) => string
  searchPlaceholder?: string
}
