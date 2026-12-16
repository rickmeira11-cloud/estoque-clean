'use client'
import { Fragment, useState, type ReactNode } from 'react'

// Tabela padrão das telas de cadastro. No celular cada linha vira um bloco empilhado
// (ver ".data-table" em app/globals.css).

export type Column<T> = {
  header: string
  /** Conteúdo do cabeçalho no lugar do texto (ex.: checkbox de selecionar todos); `header` segue como rótulo acessível */
  headerNode?: ReactNode
  cell: (item: T) => ReactNode
  align?: 'left' | 'center' | 'right'
  width?: string
  /** 'primary' = nome do item; 'avatar' = imagem/cor antes do nome; 'actions' = última coluna */
  kind?: 'primary' | 'avatar' | 'actions'
  /** Quando informado, o cabeçalho vira um botão de ordenação */
  sortValue?: (item: T) => string | number
}

type Props<T> = {
  rows: T[]
  columns: Column<T>[]
  rowKey: (item: T) => string
  dimmed?: (item: T) => boolean
  onRowClick?: (item: T) => void
  /** Conteúdo aberto abaixo da linha (retorne null para fechada) */
  expanded?: (item: T) => ReactNode
  /** Ícone de ordenação (1 crescente, -1 decrescente, 0 sem ordem); sem ele usa ▲▼↕ */
  sortIcon?: (dir: 1 | -1 | 0) => ReactNode
}

export default function DataTable<T>({ rows, columns, rowKey, dimmed, onRowClick, expanded, sortIcon }: Props<T>) {
  const [sort, setSort] = useState<{ index: number; dir: 1 | -1 } | null>(null)

  const sortValue = sort ? columns[sort.index]?.sortValue : undefined
  const sorted = sort && sortValue
    ? [...rows].sort((a, b) => {
        const va = sortValue(a), vb = sortValue(b)
        const cmp = typeof va === 'number' && typeof vb === 'number' ? va - vb : String(va).localeCompare(String(vb), 'pt-BR')
        return cmp * sort.dir
      })
    : rows

  const toggleSort = (index: number) =>
    setSort(s => (s?.index === index ? { index, dir: s.dir === 1 ? -1 : 1 } : { index, dir: 1 }))

  const sortable = columns.map((c, index) => ({ c, index })).filter(x => x.c.sortValue)

  return (
    <div className="dt-wrap">
      {sortable.length > 0 && (
        <select className="dt-sort-mobile" aria-label="Ordenar"
          value={sort ? `${sort.index}:${sort.dir}` : ''}
          onChange={e => {
            const [index, dir] = e.target.value.split(':').map(Number)
            setSort(e.target.value ? { index, dir: dir as 1 | -1 } : null)
          }}>
          <option value="">Ordem padrão</option>
          {sortable.map(({ c, index }) => (
            <Fragment key={index}>
              <option value={`${index}:1`}>{c.header} (crescente)</option>
              <option value={`${index}:-1`}>{c.header} (decrescente)</option>
            </Fragment>
          ))}
        </select>
      )}
      <table className="data-table">
        <thead>
          <tr>
            {columns.map((c, i) => (
              <th key={i} style={{ width: c.width, textAlign: c.align ?? (c.kind === 'actions' ? 'right' : 'left') }}>
                {c.sortValue ? (
                  <button type="button" onClick={() => toggleSort(i)}>
                    {c.header} <span aria-hidden>{sortIcon ? sortIcon(sort?.index === i ? sort.dir : 0) : sort?.index === i ? (sort.dir === 1 ? '▲' : '▼') : '↕'}</span>
                  </button>
                ) : (c.headerNode ?? c.header)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {sorted.map(item => {
            const extra = expanded?.(item)
            return (
              <Fragment key={rowKey(item)}>
                <tr className={[dimmed?.(item) && 'dt-dim', onRowClick && 'dt-click'].filter(Boolean).join(' ')}
                  onClick={onRowClick ? () => onRowClick(item) : undefined}>
                  {columns.map((c, i) => (
                    <td key={i} className={c.kind ? `dt-${c.kind}` : undefined} data-label={c.header}
                      style={{ textAlign: c.align ?? (c.kind === 'actions' ? 'right' : 'left') }}>
                      {c.kind === 'actions'
                        ? <div className="dt-buttons" onClick={e => e.stopPropagation()}>{c.cell(item)}</div>
                        : c.cell(item)}
                    </td>
                  ))}
                </tr>
                {extra ? (
                  <tr className="dt-expanded"><td colSpan={columns.length}>{extra}</td></tr>
                ) : null}
              </Fragment>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

export function RowButton({ children, onClick, tone = 'default', title }: {
  children: ReactNode
  onClick?: () => void
  tone?: 'default' | 'danger' | 'ok' | 'warn' | 'active'
  title?: string
}) {
  return (
    <button type="button" className={`dt-btn dt-btn-${tone}`} onClick={onClick} title={title}>{children}</button>
  )
}

export function Badge({ children, tone = 'muted' }: { children: ReactNode; tone?: 'ok' | 'brand' | 'muted' }) {
  return <span className={`dt-badge dt-badge-${tone}`}>{children}</span>
}
