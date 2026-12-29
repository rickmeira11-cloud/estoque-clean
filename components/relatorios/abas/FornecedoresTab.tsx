'use client'
import dynamic from 'next/dynamic'
import Card from '@/components/ui/Card'
import StatusBadge from '@/components/ui/StatusBadge'
import Icon from '@/components/ui/Icon'
import { formatarCnpj, type GrupoFornecedor } from '@/lib/fornecedores'
import { fmtBRL, fornQtd } from '@/lib/relatorios/formato'

const FornecedoresBarChart = dynamic(() => import('@/components/charts/FornecedoresBarChart'), { ssr: false })

type Props = {
  erro: string
  loading: boolean
  grupos: GrupoFornecedor[]
  comCnpj: GrupoFornecedor[]
  semCnpj: GrupoFornecedor[]
  total: number
}

export default function FornecedoresTab({ erro, loading, grupos, comCnpj, semCnpj, total }: Props) {
  return (
    <div>
      {erro ? (
        <div className="ui-alert ui-alert-danger">{erro}</div>
      ) : loading ? (
        <div className="ui-empty">Carregando...</div>
      ) : grupos.length === 0 ? (
        <div className="ui-empty">
          <div style={{ marginBottom:'12px' }}><Icon name="cart" size={32}/></div>
          <div>Nenhuma compra com fornecedor no período.</div>
          <div style={{ fontSize:'12px', color:'var(--text-3)', marginTop:'6px' }}>Entradas de estoque com fornecedor (manuais ou importadas por NF-e) aparecem aqui.</div>
        </div>
      ) : (
        <>
          <div className="ui-filters ui-mb">
            <Card><div className="ui-stat-label">Total gasto no período</div><div className="ui-stat-value" style={{ color:'var(--brand)' }}>{fmtBRL(total)}</div></Card>
            <Card><div className="ui-stat-label">Fornecedores</div><div className="ui-stat-value">{grupos.length}</div></Card>
            <Card><div className="ui-stat-label">Com CNPJ (NF-e)</div><div className="ui-stat-value" style={{ color:'var(--ok)' }}>{comCnpj.length}</div></Card>
            <Card><div className="ui-stat-label">Só nome (manual)</div><div className="ui-stat-value" style={{ color:'var(--text-2)' }}>{semCnpj.length}</div></Card>
          </div>

          <Card className="ui-mb">
            <div className="ui-panel-title ui-mb">Top {Math.min(10, grupos.length)} fornecedores por valor gasto</div>
            <FornecedoresBarChart
              height={Math.max(120, Math.min(10, grupos.length) * 34 + 24)}
              data={grupos.slice(0, 10).map(g => ({ name: g.nome, value: g.total, fill: g.comCnpj ? 'var(--brand)' : 'var(--text-3)' }))} />
            <div className="ui-hint" style={{ marginTop:'8px' }}>Azul: identificado por CNPJ (NF-e). Cinza: só pelo nome (histórico manual).</div>
          </Card>

          <Card className="ui-panel ui-mb">
            <div className="ui-panel-head">
              <span className="ui-panel-title">Com CNPJ ({comCnpj.length})</span>
              <StatusBadge tone="success">Dado de NF-e</StatusBadge>
            </div>

            {comCnpj.length === 0 ? (
              <div className="ui-empty">Nenhum fornecedor neste grupo no período.</div>
            ) : (
              <div style={{ overflowX:'auto' }}>
                <table className="ui-plain-table">
                  <thead><tr>
                    <th>Fornecedor</th><th>CNPJ/CPF</th><th style={{ textAlign:'right' }}>Notas / lançamentos</th><th style={{ textAlign:'right' }}>Total gasto</th>
                  </tr></thead>
                  <tbody>
                    {comCnpj.map(g => (
                      <tr key={g.chave}>
                        <td style={{ fontWeight:'500', color:'var(--text-1)' }}>{g.nome}</td>
                        <td style={{ fontFamily:'var(--font-mono)', color:'var(--text-2)' }}>{formatarCnpj(g.cnpj || '')}</td>
                        <td style={{ textAlign:'right', color:'var(--text-2)' }}>{fornQtd(g)}</td>
                        <td style={{ textAlign:'right', fontWeight:'700', fontFamily:'var(--font-mono)', color:'var(--brand-light)' }}>
                          {fmtBRL(g.total)}{g.semCusto > 0 && <span className="ui-hint" title="Lançamentos sem valor unitário não entram no total"> *</span>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          <Card className="ui-panel ui-mb">
            <div className="ui-panel-head">
              <span className="ui-panel-title">Sem CNPJ ({semCnpj.length})</span>
              <StatusBadge tone="neutral">Histórico manual</StatusBadge>
            </div>
            <div className="ui-hint" style={{ padding:'var(--space-3) var(--space-5)', margin:0 }}>Lançamentos manuais: agrupados pelo nome (sem diferenciar maiúsculas, acentos ou espaços). Nomes parecidos, como “Top” e “Rede Top”, continuam separados.</div>
            {semCnpj.length === 0 ? (
              <div className="ui-empty">Nenhum fornecedor neste grupo no período.</div>
            ) : (
              <div style={{ overflowX:'auto' }}>
                <table className="ui-plain-table">
                  <thead><tr>
                    <th>Fornecedor</th><th style={{ textAlign:'right' }}>Notas / lançamentos</th><th style={{ textAlign:'right' }}>Total gasto</th>
                  </tr></thead>
                  <tbody>
                    {semCnpj.map(g => (
                      <tr key={g.chave}>
                        <td style={{ fontWeight:'500', color:'var(--text-1)' }}>{g.nome}</td>
                        <td style={{ textAlign:'right', color:'var(--text-2)' }}>{fornQtd(g)}</td>
                        <td style={{ textAlign:'right', fontWeight:'700', fontFamily:'var(--font-mono)', color:'var(--brand-light)' }}>
                          {fmtBRL(g.total)}{g.semCusto > 0 && <span className="ui-hint" title="Lançamentos sem valor unitário não entram no total"> *</span>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
          <div className="ui-hint">{grupos.some(g => g.semCusto > 0) && '* há lançamentos sem valor unitário, que contam na quantidade mas não somam no total. '}O período usa a data de emissão da NF-e; sem NF-e, a data do lançamento.</div>
        </>
      )}
    </div>
  )
}
