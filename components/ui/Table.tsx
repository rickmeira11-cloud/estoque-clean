'use client'
// DataTable no padrão da fundação (espaçamento, tipografia e ícones de ordenação)
import type { ComponentProps } from 'react'
import DataTable from '@/components/DataTable'
import Icon from './Icon'

export default function Table<T>(props: ComponentProps<typeof DataTable<T>>) {
  return (
    <div className="ui-table">
      <DataTable<T> {...props} sortIcon={dir => <Icon name={dir === 1 ? 'sortAsc' : dir === -1 ? 'sortDesc' : 'sortNone'} size={12} />} />
    </div>
  )
}
