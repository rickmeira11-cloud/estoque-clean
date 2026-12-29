'use client'
import Card from '@/components/ui/Card'
import Button from '@/components/ui/Button'
import Icon from '@/components/ui/Icon'
import StatusBadge, { type StatusTone } from '@/components/ui/StatusBadge'
import { confirmDialog } from '@/components/ConfirmDialog'
import { CAMPO_LABEL, displayCampo } from '@/lib/patrimonio/propostas'
import type { usePropostas } from '@/hooks/patrimonio/usePropostas'
import type { Opcao, Proposta } from '@/lib/patrimonio/tipos'

type Props = { p: ReturnType<typeof usePropostas>; pendingChanges: Proposta[]; ministries: Opcao[]; isAdmin: boolean; actionError: string }

// Propostas de alteração da planilha — overlay, aparece sobre lista ou ficha
export default function PropostasModal({ p, pendingChanges, ministries, isAdmin, actionError }: Props) {
  const { selectedIds, bulkProgress, resolvingId } = p
  const campo = (f: string, v: unknown) => displayCampo(f, v, ministries)
  return (
    <div className="ui-overlay">
      <Card className="ui-modal" style={{ maxWidth: '760px' }}>
        <div className="ui-modal-head">
          <h3 className="ui-section-title" style={{ margin: 0, flex: 1 }}>Mudanças pendentes da planilha ({pendingChanges.length})</h3>
          <Button size="sm" icon="close" onClick={() => p.setShowPending(false)}>Fechar</Button>
        </div>
        <div className="ui-modal-body">
        {actionError && <div className="ui-alert ui-alert-danger" role="alert"><Icon name="error" />{actionError}</div>}
        {pendingChanges.length === 0 ? (
          <div className="ui-empty">Nenhuma mudança pendente.</div>
        ) : (
          <>
          {/* Barra de ações em massa */}
          {isAdmin && (
            <div className="ui-head-actions" style={{ alignItems: 'center', marginBottom: 'var(--space-3)', paddingBottom: 'var(--space-3)', borderBottom: '1px solid var(--border)' }}>
              <label className="ui-check">
                <input type="checkbox" checked={selectedIds.size === pendingChanges.length && pendingChanges.length > 0} onChange={p.toggleSelectAll} disabled={!!bulkProgress}/>
                Selecionar todas
              </label>
              {selectedIds.size > 0 && <span style={{ fontSize: '12px', color: 'var(--text-3)' }}>{selectedIds.size} selecionada(s)</span>}
              <div style={{ flex: 1 }}/>
              {bulkProgress ? (
                <span style={{ fontSize: '13px', color: 'var(--low)', fontWeight: '600' }}>Aplicando {bulkProgress.done}/{bulkProgress.total}...</span>
              ) : (
                <div className="ui-head-actions">
                  <Button size="sm" variant="primary" onClick={async () => { if (await confirmDialog({ title: 'Aprovar propostas', message: 'Aprovar as ' + selectedIds.size + ' propostas selecionadas?', confirmLabel: 'Aprovar', danger: false })) p.aprovarEmLote(pendingChanges.filter(x => selectedIds.has(x.id))) }} disabled={selectedIds.size === 0}>Aprovar selecionadas</Button>
                  <Button size="sm" onClick={async () => { if (await confirmDialog({ title: 'Rejeitar propostas', message: 'Rejeitar as ' + selectedIds.size + ' propostas selecionadas?', confirmLabel: 'Rejeitar' })) p.rejeitarEmLote(pendingChanges.filter(x => selectedIds.has(x.id))) }} disabled={selectedIds.size === 0}>Rejeitar selecionadas</Button>
                  <Button size="sm" icon="success" onClick={async () => { if (await confirmDialog({ title: 'Aprovar propostas', message: 'Aprovar TODAS as ' + pendingChanges.length + ' propostas pendentes?', confirmLabel: 'Aprovar', danger: false })) p.aprovarEmLote(pendingChanges) }}>Aprovar todas</Button>
                  <Button size="sm" variant="danger" onClick={async () => { if (await confirmDialog({ title: 'Rejeitar propostas', message: 'Rejeitar TODAS as ' + pendingChanges.length + ' propostas pendentes?', confirmLabel: 'Rejeitar' })) p.rejeitarEmLote(pendingChanges) }}>Rejeitar todas</Button>
                </div>
              )}
            </div>
          )}
          <div className="ui-stack">
            {pendingChanges.map((prop) => {
              const pd = (prop.proposed_data || {}) as Record<string, any>
              const cd = (prop.current_data || {}) as Record<string, any>
              const cfg: { label: string; tone: StatusTone } = prop.change_type === 'criar'
                ? { label: 'Novo item', tone: 'success' }
                : prop.change_type === 'atualizar'
                ? { label: 'Atualização', tone: 'warning' }
                : { label: 'Sumiu da planilha', tone: 'danger' }
              return (
                <Card key={prop.id} style={{ flexShrink: 0, borderColor: selectedIds.has(prop.id) ? 'var(--brand)' : 'var(--border)' }}>
                  <div style={{ display: 'flex', gap: '10px', alignItems: 'flex-start', marginBottom: '10px' }}>
                    {isAdmin && (
                      <input type="checkbox" checked={selectedIds.has(prop.id)} onChange={() => p.toggleSelected(prop.id)} disabled={!!bulkProgress} style={{ marginTop: '3px', width: 'auto' }}/>
                    )}
                    <div style={{ minWidth: 0 }}>
                      <StatusBadge tone={cfg.tone}>{cfg.label}</StatusBadge>
                      <div style={{ fontSize: '14px', fontWeight: '600', color: 'var(--text-1)', marginTop: '6px' }}>{pd.name || cd.name || '—'}</div>
                      <div style={{ fontSize: '11px', color: 'var(--text-3)', fontFamily: 'var(--font-mono)' }}>ID {prop.external_id}</div>
                    </div>
                  </div>

                  {prop.change_type === 'criar' && (
                    <div style={{ fontSize: '12px', color: 'var(--text-2)', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '6px' }}>
                      <div><span style={{ color: 'var(--text-3)' }}>Qtd:</span> {pd.quantity ?? 1}</div>
                      <div><span style={{ color: 'var(--text-3)' }}>Valor:</span> {campo('acquisition_value', pd.acquisition_value)}</div>
                      <div><span style={{ color: 'var(--text-3)' }}>Ministério:</span> {campo('ministry_id', pd.ministry_id)}</div>
                      {pd.description && <div style={{ gridColumn: '1 / -1' }}><span style={{ color: 'var(--text-3)' }}>Descrição:</span> {pd.description}</div>}
                    </div>
                  )}

                  {prop.change_type === 'atualizar' && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                      {(prop.diff_fields || []).map((f: string) => (
                        <div key={f} style={{ fontSize: '12px' }}>
                          <span style={{ color: 'var(--text-3)' }}>{CAMPO_LABEL[f] || f}:</span>{' '}
                          <span style={{ color: 'var(--empty)', textDecoration: 'line-through' }}>{campo(f, cd[f])}</span>
                          {' → '}
                          <span style={{ color: 'var(--ok)', fontWeight: '600' }}>{campo(f, pd[f])}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  {prop.change_type === 'sumiu_planilha' && (
                    <div style={{ fontSize: '12px', color: 'var(--text-2)' }}>
                      Este item existe no sistema mas <strong>sumiu da planilha</strong>. Aprovar apenas marca como revisado — nada é apagado ou inativado.
                    </div>
                  )}

                  {isAdmin && (
                    <div className="ui-actions" style={{ marginTop: 'var(--space-3)' }}>
                      <Button size="sm" onClick={() => p.rejeitarProposta(prop)} disabled={resolvingId === prop.id || !!bulkProgress}>Rejeitar</Button>
                      <Button size="sm" variant="primary" onClick={() => p.aprovarProposta(prop)} disabled={resolvingId === prop.id || !!bulkProgress}>{resolvingId === prop.id ? '...' : 'Aprovar'}</Button>
                    </div>
                  )}
                </Card>
              )
            })}
          </div>
          </>
        )}
        </div>
      </Card>
    </div>
  )
}
