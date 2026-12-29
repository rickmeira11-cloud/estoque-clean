'use client'
import Card from '@/components/ui/Card'
import StatusBadge from '@/components/ui/StatusBadge'
import { valorAtual } from '@/lib/patrimonio-calc'
import { fmtBRL } from '@/lib/relatorios/formato'
import type { PendenciaPatrimonio } from '@/lib/relatorios/patrimonio'
import type { usePatrimonioReport } from '@/hooks/relatorios/usePatrimonioReport'
import { toneOf } from './tons'

type Props = ReturnType<typeof usePatrimonioReport>

export default function PatrimonioTab(p: Props) {
  const { loading, items, emprestimos, manut, manutPeriod, setManutPeriod, pend, setPend, ranking, custoManut } = p
  const { resumo, porCategoria, porMinisterio, porStatus, top, comValor, pendencias } = p.agregados

  if (loading) return <div className="ui-empty">Carregando...</div>
  if (items.length === 0) {
    return (
      <div className="ui-empty">
        <div style={{ fontSize:'32px', marginBottom:'12px' }}>🏛️</div>
        <div>Nenhum bem cadastrado no patrimônio.</div>
      </div>
    )
  }
  return (
    <div style={{ display:'flex', flexDirection:'column', gap:'24px' }}>

      {/* 1. Resumo geral */}
      {comValor < resumo.total && (
        <div style={{ padding:'10px 16px', fontSize:'12px', color:'var(--text-3)', borderRadius:'var(--radius-sm)', background:'var(--bg-3)', border:'1px solid var(--border)' }}>
          Valores de aquisição/atual/depreciação baseados em {comValor} de {resumo.total} bens com valor de aquisição informado ({resumo.total ? ((comValor / resumo.total) * 100).toFixed(0) : 0}%)
        </div>
      )}
      <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit, minmax(180px, 1fr))', gap:'12px' }}>
        {[
          { l:'Total de bens', v: String(resumo.total), c:'var(--brand)' },
          { l:'Valor de aquisição', v: fmtBRL(resumo.aquisicao), c:'var(--ok)' },
          { l:'Valor atual (depreciado)', v: fmtBRL(resumo.atual), c:'var(--low)' },
          { l:'Depreciação acumulada', v: fmtBRL(resumo.aquisicao - resumo.atual), c:'var(--empty)' },
        ].map(card => (
          <Card key={card.l} style={{ borderTop:'2px solid '+card.c }}>
            <div className="ui-stat-label">{card.l}</div>
            <div className="ui-stat-value" style={{ color:card.c }}>{card.v}</div>
          </Card>
        ))}
      </div>

      {/* 2. Bens por categoria */}
      <Card className="ui-panel">
        <div className="ui-panel-head"><span className="ui-panel-title">Bens por categoria</span></div>
        <div style={{ overflowX:'auto' }}>
          <table className="ui-plain-table">
            <thead><tr style={{ background:'var(--bg-3)' }}>
              {['Categoria','Qtd','Valor aquisição','Valor atual'].map((h,i) => <th key={h} style={{ textAlign:i>0?'right':'left' }}>{h}</th>)}
            </tr></thead>
            <tbody>
              {porCategoria.map(c => (
                <tr key={c.categoria} style={{ borderTop:'1px solid var(--border)' }}>
                  <td style={{ padding:'10px 14px', fontSize:'13px', color:'var(--text-1)' }}>{c.categoria}</td>
                  <td style={{ padding:'10px 14px', fontSize:'13px', color:'var(--text-2)', textAlign:'right', fontFamily:'var(--font-mono)' }}>{c.qtd}</td>
                  <td style={{ padding:'10px 14px', fontSize:'13px', color:'var(--ok)', textAlign:'right', fontFamily:'var(--font-mono)' }}>{fmtBRL(c.aquisicao)}</td>
                  <td style={{ padding:'10px 14px', fontSize:'13px', color:'var(--low)', textAlign:'right', fontFamily:'var(--font-mono)', fontWeight:'600' }}>{fmtBRL(c.atual)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {/* 3. Bens por ministério */}
      <Card className="ui-panel">
        <div className="ui-panel-head"><span className="ui-panel-title">Bens por ministério</span></div>
        <div style={{ overflowX:'auto' }}>
          <table className="ui-plain-table">
            <thead><tr style={{ background:'var(--bg-3)' }}>
              {['Ministério','Qtd','Valor atual'].map((h,i) => <th key={h} style={{ textAlign:i>0?'right':'left' }}>{h}</th>)}
            </tr></thead>
            <tbody>
              {porMinisterio.map(m => (
                <tr key={m.ministerio} style={{ borderTop:'1px solid var(--border)' }}>
                  <td style={{ padding:'10px 14px', fontSize:'13px', color:'var(--text-1)' }}>{m.ministerio}</td>
                  <td style={{ padding:'10px 14px', fontSize:'13px', color:'var(--text-2)', textAlign:'right', fontFamily:'var(--font-mono)' }}>{m.qtd}</td>
                  <td style={{ padding:'10px 14px', fontSize:'13px', color:'var(--low)', textAlign:'right', fontFamily:'var(--font-mono)', fontWeight:'600' }}>{fmtBRL(m.atual)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {/* 4. Bens por status */}
      <Card className="ui-panel">
        <div className="ui-panel-head"><span className="ui-panel-title">Bens por status</span></div>
        <div style={{ overflowX:'auto' }}>
          <table className="ui-plain-table">
            <thead><tr style={{ background:'var(--bg-3)' }}>
              {['Status','Qtd','Valor atual'].map((h,i) => <th key={h} style={{ textAlign:i>0?'right':'left' }}>{h}</th>)}
            </tr></thead>
            <tbody>
              {porStatus.map(s => (
                <tr key={s.id} style={{ borderTop:'1px solid var(--border)' }}>
                  <td style={{ padding:'10px 14px' }}><StatusBadge tone={toneOf(s.color)}>{s.label}</StatusBadge></td>
                  <td style={{ padding:'10px 14px', fontSize:'13px', color:'var(--text-2)', textAlign:'right', fontFamily:'var(--font-mono)' }}>{s.qtd}</td>
                  <td style={{ padding:'10px 14px', fontSize:'13px', color:'var(--low)', textAlign:'right', fontFamily:'var(--font-mono)', fontWeight:'600' }}>{fmtBRL(s.atual)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {/* 5. Empréstimos ativos / devoluções pendentes */}
      {(() => {
        const hoje = new Date(); hoje.setHours(0,0,0,0)
        return (
          <Card className="ui-panel">
            <div className="ui-panel-head"><span className="ui-panel-title">Empréstimos ativos / devoluções pendentes — {emprestimos.length}</span></div>
            {emprestimos.length === 0 ? (
              <div style={{ padding:'20px', textAlign:'center', color:'var(--text-3)', fontSize:'13px' }}>Nenhum empréstimo ativo.</div>
            ) : (
              <div style={{ overflowX:'auto' }}>
                <table className="ui-plain-table">
                  <thead><tr style={{ background:'var(--bg-3)' }}>
                    {['Bem','Responsável','Empréstimo','Devolução prevista','Situação'].map(h => <th key={h}>{h}</th>)}
                  </tr></thead>
                  <tbody>
                    {emprestimos.map(e => {
                      const venc = e.expected_return_date && new Date(e.expected_return_date) < hoje
                      return (
                        <tr key={e.id} style={{ borderTop:'1px solid var(--border)' }}>
                          <td style={{ padding:'10px 14px', fontSize:'13px', color:'var(--text-1)' }}>{e.patrimonio?.name || '—'}</td>
                          <td style={{ padding:'10px 14px', fontSize:'13px', color:'var(--text-2)' }}>{e.responsible_person || '—'}</td>
                          <td style={{ padding:'10px 14px', fontSize:'12px', color:'var(--text-3)', fontFamily:'var(--font-mono)' }}>{new Date(e.created_at).toLocaleDateString('pt-BR')}</td>
                          <td style={{ padding:'10px 14px', fontSize:'12px', color: venc?'var(--empty)':'var(--text-3)', fontFamily:'var(--font-mono)' }}>{e.expected_return_date ? new Date(e.expected_return_date+'T12:00:00').toLocaleDateString('pt-BR') : '—'}</td>
                          <td style={{ padding:'10px 14px' }}>{venc
                            ? <StatusBadge tone="danger">Vencido</StatusBadge>
                            : <StatusBadge tone="success">No prazo</StatusBadge>}</td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        )
      })()}

      {/* 6. Top 10 bens de maior valor */}
      <Card className="ui-panel">
        <div className="ui-panel-head"><span className="ui-panel-title">Top 10 bens de maior valor atual</span></div>
        <div style={{ overflowX:'auto' }}>
          <table className="ui-plain-table">
            <thead><tr style={{ background:'var(--bg-3)' }}>
              {['#','Bem','Categoria','Ministério','Valor atual'].map((h,i) => <th key={h} style={{ textAlign:i===4?'right':'left' }}>{h}</th>)}
            </tr></thead>
            <tbody>
              {top.map((b,i) => (
                <tr key={b.id} style={{ borderTop:'1px solid var(--border)' }}>
                  <td style={{ padding:'10px 14px', fontSize:'12px', color:'var(--text-3)', fontFamily:'var(--font-mono)' }}>{i+1}</td>
                  <td style={{ padding:'10px 14px', fontSize:'13px', color:'var(--text-1)' }}>{b.name}{(b.quantity ?? 0)>1 && <span style={{ fontSize:'11px', color:'var(--text-3)' }}> ×{b.quantity}</span>}</td>
                  <td style={{ padding:'10px 14px', fontSize:'12px', color:'var(--text-2)' }}>{b.category || '—'}</td>
                  <td style={{ padding:'10px 14px', fontSize:'12px', color:'var(--text-2)' }}>{b.ministry?.name || '—'}</td>
                  <td style={{ padding:'10px 14px', fontSize:'13px', color:'var(--low)', textAlign:'right', fontFamily:'var(--font-mono)', fontWeight:'600' }}>{fmtBRL(valorAtual(b))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {/* 7. Manutenções e custos */}
      <Card className="ui-panel">
        <div className="ui-panel-head" style={{ flexWrap:'wrap' }}>
          <span className="ui-panel-title">Manutenções e custos</span>
          <div style={{ display:'flex', gap:'6px', alignItems:'center' }}>
            {[{v:'30',l:'30 dias'},{v:'90',l:'90 dias'},{v:'365',l:'12 meses'}].map(o => (
              <button key={o.v} type="button" className="ui-pill" aria-pressed={manutPeriod===o.v} onClick={() => setManutPeriod(o.v)}>{o.l}</button>
            ))}
          </div>
        </div>
        {manut.length === 0 ? (
          <div style={{ padding:'20px', textAlign:'center', color:'var(--text-3)', fontSize:'13px' }}>Nenhuma manutenção registrada no período.</div>
        ) : (
          <>
            <div style={{ overflowX:'auto' }}>
              <table className="ui-plain-table">
                <thead><tr style={{ background:'var(--bg-3)' }}>
                  {['Bem','Data','Descrição','Custo'].map((h,i) => <th key={h} style={{ textAlign:i===3?'right':'left' }}>{h}</th>)}
                </tr></thead>
                <tbody>
                  {manut.map(m => (
                    <tr key={m.id} style={{ borderTop:'1px solid var(--border)' }}>
                      <td style={{ padding:'10px 14px', fontSize:'13px', color:'var(--text-1)' }}>{m.patrimonio?.name || '—'}</td>
                      <td style={{ padding:'10px 14px', fontSize:'12px', color:'var(--text-3)', fontFamily:'var(--font-mono)' }}>{new Date(m.date+'T12:00:00').toLocaleDateString('pt-BR')}</td>
                      <td style={{ padding:'10px 14px', fontSize:'12px', color:'var(--text-2)' }}>{m.description}</td>
                      <td style={{ padding:'10px 14px', fontSize:'13px', color:'var(--empty)', textAlign:'right', fontFamily:'var(--font-mono)' }}>{m.cost != null ? fmtBRL(m.cost) : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div style={{ padding:'12px 16px', borderTop:'1px solid var(--border)', display:'flex', justifyContent:'space-between', fontSize:'13px' }}>
              <span style={{ color:'var(--text-3)' }}>Total de custos no período</span>
              <span style={{ fontWeight:'700', color:'var(--empty)', fontFamily:'var(--font-mono)' }}>{fmtBRL(custoManut)}</span>
            </div>
          </>
        )}
      </Card>

      {/* 7b. Bens com manutenção recorrente */}
      <Card className="ui-panel">
        <div className="ui-panel-head">
          <span className="ui-panel-title">Bens com manutenção recorrente</span>
        </div>
        {ranking.length === 0 ? (
          <div style={{ padding:'20px', textAlign:'center', color:'var(--text-3)', fontSize:'13px' }}>Nenhum registro de manutenção encontrado.</div>
        ) : (
          <div style={{ overflowX:'auto' }}>
            <table className="ui-plain-table">
              <thead><tr style={{ background:'var(--bg-3)' }}>
                {['Bem','Categoria','Manutenções'].map((h,i) => <th key={h} style={{ textAlign:i===2?'right':'left' }}>{h}</th>)}
              </tr></thead>
              <tbody>
                {ranking.map((r, i) => (
                  <tr key={i} style={{ borderTop:'1px solid var(--border)' }}>
                    <td style={{ padding:'10px 14px', fontSize:'13px', color:'var(--text-1)' }}>{r.name}</td>
                    <td style={{ padding:'10px 14px', fontSize:'12px', color:'var(--text-2)' }}>{r.category}</td>
                    <td style={{ padding:'10px 14px', fontSize:'13px', fontWeight:'700', color:'var(--text-1)', textAlign:'right', fontFamily:'var(--font-mono)' }}>{r.count}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* 8. Pendências de gestão */}
      <Card className="ui-panel">
        <div className="ui-panel-head"><span className="ui-panel-title">Pendências de gestão — bens que precisam de atenção</span></div>
        <div style={{ display:'flex', gap:'6px', padding:'12px 16px', flexWrap:'wrap', borderBottom:'1px solid var(--border)' }}>
          {([
            {k:'nf', l:'Sem nota fiscal', n:pendencias.nf.length},
            {k:'ministerio', l:'Sem ministério', n:pendencias.ministerio.length},
            {k:'valor', l:'Sem valor', n:pendencias.valor.length},
            {k:'local', l:'Sem localização', n:pendencias.local.length},
          ] as { k: PendenciaPatrimonio; l: string; n: number }[]).map(o => (
            <button key={o.k} type="button" className="ui-pill" aria-pressed={pend===o.k} onClick={() => setPend(o.k)}>{o.l} ({o.n})</button>
          ))}
        </div>
        {(() => {
          const list = pendencias[pend]
          if (list.length === 0) return <div className="ui-empty" style={{ color:'var(--ok)' }}>Nenhum bem nesta pendência.</div>
          return (
            <div style={{ overflowX:'auto' }}>
              <table className="ui-plain-table">
                <thead><tr style={{ background:'var(--bg-3)' }}>
                  {['Bem','Categoria','Ministério','Valor atual'].map((h,i) => <th key={h} style={{ textAlign:i===3?'right':'left' }}>{h}</th>)}
                </tr></thead>
                <tbody>
                  {list.map(b => (
                    <tr key={b.id} style={{ borderTop:'1px solid var(--border)' }}>
                      <td style={{ padding:'10px 14px', fontSize:'13px', color:'var(--text-1)' }}>{b.name}</td>
                      <td style={{ padding:'10px 14px', fontSize:'12px', color:'var(--text-2)' }}>{b.category || '—'}</td>
                      <td style={{ padding:'10px 14px', fontSize:'12px', color:'var(--text-2)' }}>{b.ministry?.name || '—'}</td>
                      <td style={{ padding:'10px 14px', fontSize:'13px', color:'var(--low)', textAlign:'right', fontFamily:'var(--font-mono)' }}>{b.acquisition_value != null ? fmtBRL(valorAtual(b)) : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        })()}
      </Card>

    </div>
  )
}
