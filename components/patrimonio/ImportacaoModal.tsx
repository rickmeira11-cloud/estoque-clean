'use client'
import Card from '@/components/ui/Card'
import Button from '@/components/ui/Button'
import StatusBadge from '@/components/ui/StatusBadge'
import { fmtBRL } from '@/lib/formato-moeda'
import type { LinhaPrevia } from '@/lib/patrimonio/importacao'

type Props = { previa: LinhaPrevia[]; importing: boolean; onAlternar: (i: number) => void; onCancelar: () => void; onConfirmar: () => void }

// Prévia da importação: o que será criado, atualizado ou pode ser duplicata
export default function ImportacaoModal({ previa, importing, onAlternar, onCancelar, onConfirmar }: Props) {
  return (
    <div className="ui-overlay">
      <Card className="ui-modal" style={{ maxWidth: '900px' }}>
        <div className="ui-modal-head" style={{ flexWrap: 'wrap' }}>
          <h3 className="ui-section-title" style={{ margin: 0, flex: 1 }}>Prévia da importação</h3>
          <StatusBadge tone="success">{previa.filter(r => r.action === 'criar' && r.selected).length} novos</StatusBadge>
          <StatusBadge tone="warning">{previa.filter(r => r.action === 'atualizar' && r.selected).length} atualizações</StatusBadge>
          {previa.some(r => r.warning) && <StatusBadge tone="warning">{previa.filter(r => r.warning).length} possíveis duplicatas</StatusBadge>}
        </div>
        <div className="ui-modal-body" style={{ overflowX: 'auto' }}>
          <table className="ui-plain-table">
            <thead>
              <tr>
                {['', 'ID', 'Nome', 'Modelo', 'Qtd', 'Valor', 'Ação'].map(h => <th key={h}>{h}</th>)}
              </tr>
            </thead>
            <tbody>
              {previa.map((r, i) => (
                <tr key={i} style={{ background: r.warning ? 'var(--low-dim)' : 'transparent' }}>
                  <td>
                    <input type="checkbox" checked={r.selected} style={{ width: 'auto' }} onChange={() => onAlternar(i)}/>
                  </td>
                  <td style={{ fontFamily: 'var(--font-mono)', color: 'var(--text-3)' }}>{r.external_id}</td>
                  <td>
                    {r.name}
                    {r.warning && <span className="ui-hint" style={{ color: 'var(--low)' }}> já existe similar</span>}
                  </td>
                  <td style={{ color: 'var(--text-3)' }}>{r.description || '—'}</td>
                  <td style={{ fontFamily: 'var(--font-mono)' }}>{r.quantity}</td>
                  <td style={{ fontFamily: 'var(--font-mono)' }}>{r.acquisition_value ? fmtBRL(r.acquisition_value) : '—'}</td>
                  <td><StatusBadge tone={r.action === 'criar' ? 'success' : 'warning'}>{r.action === 'criar' ? 'Novo' : 'Atualizar'}</StatusBadge></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="ui-modal-foot ui-actions">
          <Button onClick={onCancelar}>Cancelar</Button>
          <Button variant="primary" onClick={onConfirmar} disabled={importing}>
            {importing ? 'Importando...' : 'Confirmar ' + previa.filter(r => r.selected).length + ' selecionado(s)'}
          </Button>
        </div>
      </Card>
    </div>
  )
}
