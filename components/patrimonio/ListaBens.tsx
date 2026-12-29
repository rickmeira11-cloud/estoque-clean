'use client'
import Card from '@/components/ui/Card'
import Button from '@/components/ui/Button'
import StatusBadge from '@/components/ui/StatusBadge'
import Table from '@/components/ui/Table'
import Icon from '@/components/ui/Icon'
import { fmtBRL } from '@/lib/formato-moeda'
import { valorAtual } from '@/lib/patrimonio-calc'
import { STATUS_CFG, type Patrimonio } from '@/lib/patrimonio/tipos'

type Props = { filtrados: Patrimonio[]; total: number; modo: 'cards' | 'lista'; onAbrir: (p: Patrimonio) => void }

// Bens em tabela ou em cards; clicar abre a ficha
export default function ListaBens({ filtrados, total, modo, onAbrir }: Props) {
  if (filtrados.length === 0) {
    return <Card className="ui-empty">{total === 0 ? 'Nenhum bem cadastrado ainda.' : 'Nenhum bem encontrado com os filtros.'}</Card>
  }
  if (modo === 'lista') {
    return (
      <Table<Patrimonio>
        rows={filtrados}
        rowKey={p => p.id}
        onRowClick={onAbrir}
        columns={[
          { header: 'Nome', kind: 'primary', sortValue: p => p.name, cell: p => <>{p.name}{p.quantity > 1 && <span className="ui-hint"> ×{p.quantity}</span>}</> },
          { header: 'Categoria', sortValue: p => p.category || '', cell: p => p.category || '—' },
          { header: 'Ministério', sortValue: p => p.ministry?.name || '', cell: p => p.ministry?.name || '—' },
          { header: 'Status', cell: p => <StatusBadge tone={STATUS_CFG[p.status].tone}>{STATUS_CFG[p.status].label}</StatusBadge> },
          { header: 'Valor atual', align: 'right', sortValue: p => p.acquisition_value ? valorAtual(p) : 0, cell: p => <span style={{ fontFamily: 'var(--font-mono)' }}>{p.acquisition_value ? fmtBRL(valorAtual(p)) : '—'}</span> },
          { header: 'Ações', kind: 'actions', cell: p => <Button size="sm" onClick={() => onAbrir(p)}>Ver</Button> },
        ]}
      />
    )
  }
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: 'var(--space-3)' }}>
      {filtrados.map(p => {
        const st = STATUS_CFG[p.status]
        return (
          <Card key={p.id} onClick={() => onAbrir(p)} style={{ cursor: 'pointer' }}>
            <div className="ui-panel-head" style={{ alignItems: 'flex-start' }}>
              <div style={{ fontSize: 'var(--fs-body)', fontWeight: 600, minWidth: 0 }}>{p.name}{p.quantity > 1 && <span className="ui-hint"> ×{p.quantity}</span>}</div>
              <StatusBadge tone={st.tone}>{st.label}</StatusBadge>
            </div>
            <div className="ui-meta">
              {p.category && <span><Icon name="folder" size={14} />{p.category}</span>}
              {p.ministry?.name && <span><Icon name="members" size={14} />{p.ministry.name}</span>}
              {p.physical_location && <span><Icon name="location" size={14} />{p.physical_location}</span>}
            </div>
            {p.acquisition_value && (
              <div className="ui-panel-head" style={{ marginBottom: 0, marginTop: 'var(--space-3)', paddingTop: 'var(--space-3)', borderTop: '1px solid var(--border)' }}>
                <span className="ui-stat-label">Valor atual</span>
                <span style={{ fontWeight: 600, fontFamily: 'var(--font-mono)' }}>{fmtBRL(valorAtual(p))}</span>
              </div>
            )}
          </Card>
        )
      })}
    </div>
  )
}
