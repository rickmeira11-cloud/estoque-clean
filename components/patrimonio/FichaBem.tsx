'use client'
import Card from '@/components/ui/Card'
import Modal from '@/components/ui/Modal'
import Button from '@/components/ui/Button'
import StatusBadge from '@/components/ui/StatusBadge'
import Icon from '@/components/ui/Icon'
import { createClient } from '@/lib/supabase/client'
import { BUCKET_NFE, abrirAnexo } from '@/lib/anexos-evento'
import { formatDate } from '@/lib/datas'
import { fmtBRL } from '@/lib/formato-moeda'
import { valorAtualUnitario } from '@/lib/patrimonio-calc'
import { useFichaBem } from '@/hooks/patrimonio/useFichaBem'
import { STATUS_CFG, type Patrimonio } from '@/lib/patrimonio/tipos'

type Props = {
  item: Patrimonio
  onBack: () => void
  onEdit: (p: Patrimonio) => void
  isAdmin: boolean
  profile: { id: string; church_id: string; church?: { name?: string } | null }
}

const dataBR = (d: string) => new Date(d + 'T12:00:00').toLocaleDateString('pt-BR')

// Ficha do bem: valores, informações de aquisição, ações (manutenção, empréstimo, devolução) e históricos
export default function FichaBem({ item, onBack, onEdit, isAdmin, profile }: Props) {
  const f = useFichaBem({ item, profile, onBack })
  const { status, saving, erro, mForm, setMForm, eForm, setEForm } = f

  const anos = item.acquisition_date ? ((Date.now() - new Date(item.acquisition_date).getTime()) / (1000 * 60 * 60 * 24 * 365.25)) : 0
  const qtd = item.quantity || 1
  const vUnitarioAtual = valorAtualUnitario(item)
  const vAtual = vUnitarioAtual * qtd
  const vAquisicaoTotal = (item.acquisition_value || 0) * qtd
  const depreciado = vAquisicaoTotal - vAtual

  return (
    <div>
      <div className="ui-mb"><Button size="sm" icon="back" onClick={onBack}>Voltar</Button></div>

      <header className="ui-page-head">
        <div>
          <h1 className="ui-title">{item.name}</h1>
          <div className="ui-meta" style={{ marginTop: 'var(--space-2)' }}>
            {item.category && <span><Icon name="folder" size={14} />{item.category}</span>}
            {item.ministry?.name && <span><Icon name="members" size={14} />{item.ministry.name}</span>}
            {item.physical_location && <span><Icon name="location" size={14} />{item.physical_location}</span>}
            <StatusBadge tone={STATUS_CFG[status].tone}>{STATUS_CFG[status].label}</StatusBadge>
          </div>
        </div>
        <div className="ui-head-actions">
          {isAdmin && <Button icon="edit" onClick={() => onEdit(item)}>Editar</Button>}
          {isAdmin && <Button variant="danger" icon="delete" onClick={f.excluirBem}>Excluir</Button>}
          <Button icon="maintenance" onClick={() => f.setShowManut(true)}>Manutenção</Button>
          {status === 'emprestado' ? (<>
            <Button icon="file" onClick={f.gerarTermo}>Termo</Button>
            <Button variant="primary" icon="stockIn" onClick={f.devolverEmprestimo} disabled={saving}>Registrar devolução</Button>
          </>) : status === 'em_manutencao' ? (
            <Button variant="primary" icon="success" onClick={f.concluirManutencao} disabled={saving}>Concluir manutenção</Button>
          ) : (
            <Button variant="primary" icon="stockOut" onClick={() => f.setShowEmprestimo(true)}>Emprestar</Button>
          )}
        </div>
      </header>

      {erro && <div className="ui-alert ui-alert-danger" role="alert"><Icon name="error" />{erro}</div>}

      {/* Cards de valor */}
      {item.acquisition_value && (
        <div className="ui-form-grid ui-mb">
          <Card>
            <div className="ui-stat-label">Valor de aquisição</div>
            <div className="ui-stat-value" style={{ color: 'var(--ok)' }}>{fmtBRL(vAquisicaoTotal)}</div>
            <div className="ui-hint">
              {qtd > 1 ? `${fmtBRL(item.acquisition_value)} × ${qtd} un` : ''}
              {item.acquisition_date && (qtd > 1 ? ' · ' : '') + formatDate(item.acquisition_date)}
            </div>
          </Card>
          <Card>
            <div className="ui-stat-label">Valor atual</div>
            <div className="ui-stat-value" style={{ color: 'var(--low)' }}>{fmtBRL(vAtual)}</div>
            <div className="ui-hint">{qtd > 1 ? `${fmtBRL(vUnitarioAtual)}/un · ` : ''}{item.useful_life_years || 5} anos de vida útil · {anos.toFixed(1)} decorridos</div>
          </Card>
          <Card>
            <div className="ui-stat-label">Depreciação acumulada</div>
            <div className="ui-stat-value" style={{ color: 'var(--empty)' }}>{fmtBRL(depreciado)}</div>
          </Card>
        </div>
      )}

      {/* Informações adicionais */}
      {(item.supplier || item.nfe_key || item.nfe_file_path || item.serial_number) && (
        <Card className="ui-mb">
          <h3 className="ui-sub-title ui-mb">Informações de aquisição</h3>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '12px', fontSize: '13px' }}>
            {item.supplier && (
              <div>
                <div className="ui-stat-label">Fornecedor</div>
                <div style={{ color: 'var(--text-1)' }}>{item.supplier}</div>
              </div>
            )}
            {item.serial_number && (
              <div>
                <div className="ui-stat-label">Nº de série</div>
                <div style={{ color: 'var(--text-1)', fontFamily: 'var(--font-mono)' }}>{item.serial_number}</div>
              </div>
            )}
            {item.nfe_key && (
              <div style={{ gridColumn: '1 / -1' }}>
                <div className="ui-stat-label">Chave da NF-e</div>
                <div style={{ color: 'var(--text-1)', fontFamily: 'var(--font-mono)', fontSize: '11px', wordBreak: 'break-all' }}>{item.nfe_key}</div>
              </div>
            )}
            {item.nfe_file_path && (
              <div>
                <div className="ui-stat-label">Nota fiscal</div>
                <a href="#" onClick={e => { e.preventDefault(); abrirAnexo(createClient(), item.nfe_file_path!, BUCKET_NFE).then(err => err && alert(err)) }} className="ui-btn ui-btn-secondary ui-btn-sm">
                  <Icon name="file" size={14} />Ver arquivo da nota
                </a>
              </div>
            )}
          </div>
        </Card>
      )}

      {/* Form manutenção */}
      {f.showManut && (
        <Modal title="Registrar manutenção" busy={saving} dirty={f.mDirty} onClose={f.descartarManut}
          footer={close => <>
            <Button onClick={close} disabled={saving}>Cancelar</Button>
            <Button variant="primary" onClick={f.saveManutencao} disabled={saving}>Salvar</Button>
          </>}>
          <div className="ui-form-grid">
            <div><label className="ui-label">Data *</label><input type="date" value={mForm.date} onChange={e => setMForm(x => ({ ...x, date: e.target.value }))}/></div>
            <div><label className="ui-label">Custo (R$)</label><input type="number" step="0.01" value={mForm.cost} onChange={e => setMForm(x => ({ ...x, cost: e.target.value }))}/></div>
            <div><label className="ui-label">Realizada por</label><input value={mForm.performed_by} onChange={e => setMForm(x => ({ ...x, performed_by: e.target.value }))}/></div>
            <div><label className="ui-label">Próxima manutenção</label><input type="date" value={mForm.next_maintenance_date} onChange={e => setMForm(x => ({ ...x, next_maintenance_date: e.target.value }))}/></div>
            <div style={{ gridColumn: '1 / -1' }}><label className="ui-label">Descrição *</label><input value={mForm.description} onChange={e => setMForm(x => ({ ...x, description: e.target.value }))}/></div>
          </div>
        </Modal>
      )}

      {/* Form empréstimo */}
      {f.showEmprestimo && (
        <Modal title="Registrar empréstimo" busy={saving} dirty={f.eDirty} onClose={f.descartarEmprestimo}
          footer={close => <>
            <Button onClick={close} disabled={saving}>Cancelar</Button>
            <Button variant="primary" onClick={f.saveEmprestimo} disabled={saving}>Registrar</Button>
          </>}>
          <div className="ui-form-grid">
            <div><label className="ui-label">Responsável *</label><input value={eForm.responsible_person} onChange={e => setEForm(x => ({ ...x, responsible_person: e.target.value }))} placeholder="Nome de quem está levando"/></div>
            <div><label className="ui-label">Devolução prevista</label><input type="date" value={eForm.expected_return_date} onChange={e => setEForm(x => ({ ...x, expected_return_date: e.target.value }))}/></div>
            <div style={{ gridColumn: '1 / -1' }}><label className="ui-label">Observação</label><input value={eForm.notes} onChange={e => setEForm(x => ({ ...x, notes: e.target.value }))}/></div>
          </div>
        </Modal>
      )}

      {/* Histórico de manutenções */}
      <div className="ui-mb">
        <h3 className="ui-section-title">Histórico de manutenções</h3>
        {f.manutencoes.length === 0 ? (
          <Card className="ui-empty">Nenhuma manutenção registrada</Card>
        ) : (
          <div className="ui-stack">
            {f.manutencoes.map(m => (
              <Card key={m.id} className="ui-panel-head" style={{ marginBottom: 0, flexWrap: 'wrap' }}>
                <div>
                  <div style={{ fontSize: 'var(--fs-body)', fontWeight: 500 }}>{m.description}</div>
                  <div className="ui-hint">
                    {dataBR(m.date)}
                    {m.performed_by && ` · ${m.performed_by}`}
                    {m.next_maintenance_date && ` · próxima: ${dataBR(m.next_maintenance_date)}`}
                  </div>
                </div>
                {m.cost != null && <span style={{ fontWeight: 600, fontFamily: 'var(--font-mono)' }}>{fmtBRL(m.cost)}</span>}
              </Card>
            ))}
          </div>
        )}
      </div>

      {/* Histórico de movimentações */}
      <div>
        <h3 className="ui-section-title">Histórico de movimentações</h3>
        {f.movimentacoes.length === 0 ? (
          <Card className="ui-empty">Nenhuma movimentação registrada</Card>
        ) : (
          <div className="ui-stack">
            {f.movimentacoes.map(mv => (
              <Card key={mv.id}>
                <div className="ui-panel-head" style={{ marginBottom: 0, flexWrap: 'wrap' }}>
                  <div className="ui-meta" style={{ color: 'var(--text-1)', fontWeight: 500 }}>
                    <span>
                      {(mv.type === 'emprestimo' || mv.type === 'devolucao') && <Icon name={mv.type === 'emprestimo' ? 'stockOut' : 'stockIn'} size={14} />}
                      {mv.type === 'emprestimo' ? 'Empréstimo' : mv.type === 'devolucao' ? 'Devolução' : mv.type}
                      {mv.responsible_person && ` — ${mv.responsible_person}`}
                    </span>
                  </div>
                  <span className="ui-hint">{new Date(mv.created_at).toLocaleDateString('pt-BR')}</span>
                </div>
                {mv.expected_return_date && <div className="ui-hint" style={{ color: 'var(--low)' }}>Devolução prevista: {dataBR(mv.expected_return_date)}</div>}
                {mv.notes && <div className="ui-hint">{mv.notes}</div>}
              </Card>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
