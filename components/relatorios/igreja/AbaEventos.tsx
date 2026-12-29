'use client'
import { useRef, useState } from 'react'
import dynamic from 'next/dynamic'
import Card from '@/components/ui/Card'
import { createClient } from '@/lib/supabase/client'
import { useProfile } from '@/hooks/useProfile'
import { abrirAnexo } from '@/lib/anexos-evento'
import type { EventType } from '@/lib/relatorios/igreja'
import { useEventosIgreja } from '@/hooks/relatorios/useEventosIgreja'
import { CULTO_COLUMNS, PERIOD_OPT_LABEL, fmt1, periodRange, type PeriodOpt } from '@/lib/relatorios/igreja-eventos'
import { Notice, NameListTable, PanelHead, ExportAllButton, miniTable, thStyle, tdStyle } from './comuns'

const IgrejaTrendLineChart = dynamic(() => import('@/components/charts/IgrejaTrendLineChart'), { ssr: false })

// Aba Eventos: eventos por tipo, cultos (adultos x crianças), batismos e atas do período escolhido
export default function AbaEventos({ eventTypes, churchName }: { eventTypes: EventType[]; churchName: string }) {
  const { profile } = useProfile()
  const [periodOpt, setPeriodOpt] = useState<PeriodOpt>('month')
  const [customFrom, setCustomFrom] = useState(() => { const d = new Date(); d.setDate(1); return d.toISOString().split('T')[0] })
  const [customTo, setCustomTo] = useState(() => new Date().toISOString().split('T')[0])
  const { from, to } = periodRange(periodOpt, customFrom, customTo)
  const [ataSearch, setAtaSearch] = useState('')
  const cultoChartRef = useRef<HTMLDivElement>(null)

  const { loading, events, derivados } = useEventosIgreja(profile?.church_id, eventTypes, from, to, ataSearch)
  const { byType, cultoType, adultosField, criancasField, cultoChartData, cultoResumo, cultoSummary, batismoType, qtdBatizadosField, membrosBatizadosField, batismoTotal, batizadosList, ataFieldsAllTypes, atas } = derivados
  const cultoColumns = CULTO_COLUMNS

  const periodLabel = periodOpt === 'custom' ? `${from} a ${to}` : PERIOD_OPT_LABEL[periodOpt]

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      <Card style={{ display: 'flex', gap: 'var(--space-3)', alignItems: 'flex-end', flexWrap: 'wrap' }}>
        <div>
          <div style={{ fontSize: '11px', color: 'var(--text-3)', marginBottom: '5px' }}>Período</div>
          <select value={periodOpt} onChange={e => setPeriodOpt(e.target.value as PeriodOpt)}>
            <option value="month">Este mês</option>
            <option value="quarter">Este trimestre</option>
            <option value="year">Este ano</option>
            <option value="custom">Personalizado</option>
          </select>
        </div>
        {periodOpt === 'custom' && (
          <>
            <div><div style={{ fontSize: '11px', color: 'var(--text-3)', marginBottom: '5px' }}>De</div><input type="date" value={customFrom} onChange={e => setCustomFrom(e.target.value)} /></div>
            <div><div style={{ fontSize: '11px', color: 'var(--text-3)', marginBottom: '5px' }}>Até</div><input type="date" value={customTo} onChange={e => setCustomTo(e.target.value)} /></div>
          </>
        )}
      </Card>

      {loading ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>{[1,2].map(i => <div key={i} className="skeleton" style={{ height: '48px', borderRadius: '8px' }}/>)}</div>
      ) : (
        <>
          <Card>
            <PanelHead
              title="Eventos por tipo"
              count={events.length}
              churchName={churchName}
              period={periodLabel}
              getBlock={() => ({
                title: 'Eventos por tipo',
                columns: [{ key: 'name', label: 'Tipo' }, { key: 'value', label: 'Qtde' }, { key: 'pct', label: '%' }],
                rows: byType.map(t => ({ name: t.name, value: t.value, pct: (events.length ? ((t.value / events.length) * 100).toFixed(0) : 0) + '%' })),
              })}
            />
            {byType.length === 0 ? <Notice>Nenhum evento no período.</Notice> : (
              <table style={miniTable}>
                <thead><tr><th style={thStyle}>Tipo</th><th style={thStyle}>Qtde</th><th style={thStyle}>%</th></tr></thead>
                <tbody>
                  {byType.map(t => (
                    <tr key={t.name}>
                      <td style={tdStyle}>{t.name}</td>
                      <td style={tdStyle}>{t.value}</td>
                      <td style={tdStyle}>{events.length ? ((t.value / events.length) * 100).toFixed(0) : 0}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Card>

          <Card>
            <PanelHead
              title="Cultos — Adultos x Crianças"
              churchName={churchName}
              period={periodLabel}
              getBlock={() => ({
                title: 'Cultos — Adultos x Crianças',
                columns: cultoColumns,
                rows: cultoChartData,
                summary: cultoSummary,
                chartElement: cultoChartRef.current,
              })}
            />
            {!cultoType ? <Notice>Nenhum tipo de evento chamado "Culto" encontrado.</Notice>
              : (!adultosField || !criancasField) ? <Notice>Faltam campos numéricos para o tipo Culto: {!adultosField && 'um com "adulto" no nome'}{!adultosField && !criancasField && ' e '}{!criancasField && 'um com "criança" no nome'}. Cadastre em Tipos de Evento.</Notice>
              : cultoChartData.length === 0 ? <Notice>Nenhum culto no período.</Notice>
              : (
                <>
                  <div ref={cultoChartRef} style={{ height: 240, marginBottom: '16px' }}>
                    <IgrejaTrendLineChart
                      data={cultoChartData}
                      lines={[{ key: 'adultos', label: 'Adultos' }, { key: 'criancas', label: 'Crianças' }, { key: 'total', label: 'Total (geral)' }, { key: 'servindo', label: 'Servindo', color: '#14b8a6', dashed: true }]}
                    />
                  </div>
                  <table style={miniTable}>
                    <thead><tr><th style={thStyle}>Evento</th><th style={thStyle}>Data</th><th style={thStyle}>Adultos</th><th style={thStyle}>Crianças</th><th style={thStyle}>Total (geral)</th><th style={thStyle}>Servindo</th></tr></thead>
                    <tbody>
                      {cultoChartData.map((c, i) => (
                        <tr key={i}>
                          <td style={tdStyle}>{c.name}</td>
                          <td style={tdStyle}>{c.label}</td>
                          <td style={tdStyle}>{c.adultos}</td>
                          <td style={tdStyle}>{c.criancas}</td>
                          <td style={tdStyle}>{c.total}</td>
                          <td style={tdStyle}>{c.servindo ?? '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', marginTop: '14px' }}>
                    <div style={{ fontSize: '12px', color: 'var(--text-3)' }}>Média adultos: <strong style={{ color: 'var(--text-1)' }}>{fmt1(cultoResumo.mediaAdultos)}</strong></div>
                    <div style={{ fontSize: '12px', color: 'var(--text-3)' }}>Média crianças: <strong style={{ color: 'var(--text-1)' }}>{fmt1(cultoResumo.mediaCriancas)}</strong></div>
                    <div style={{ fontSize: '12px', color: 'var(--text-3)' }}>Média servindo: <strong style={{ color: 'var(--text-1)' }}>{fmt1(cultoResumo.mediaServindo)}</strong>{cultoResumo.mediaServindo != null && <> ({cultoResumo.cultosComServindo} de {cultoChartData.length} cultos)</>}</div>
                    <div style={{ fontSize: '12px', color: 'var(--text-3)' }}>Total no período (igreja): <strong style={{ color: 'var(--text-1)' }}>{cultoResumo.totalCongregacao}</strong></div>
                    <div style={{ fontSize: '12px', color: 'var(--text-3)' }}>Total com servindo: <strong style={{ color: 'var(--text-1)' }}>{cultoResumo.totalGeral ?? '—'}</strong>{cultoResumo.totalGeral != null && <> (só os {cultoResumo.cultosComServindo} cultos com servindo informado)</>}</div>
                  </div>
                  <div className="ui-hint" style={{ marginTop: '8px' }}>Até 14/12/2026, "Adultos" incluía quem servia; a partir de 15/12/2026 é só a igreja e quem serve é contado em "Servindo". "—" = não informado (diferente de zero).</div>
                </>
              )}
          </Card>

          <Card>
            <PanelHead
              title="Batismos"
              churchName={churchName}
              period={periodLabel}
              getBlock={() => ({
                title: 'Batismos',
                columns: [{ key: 'name', label: 'Nome' }],
                rows: batizadosList.map(b => ({ name: b.name })),
                summary: batismoTotal != null ? [{ name: `Total de batizados: ${batismoTotal}` }] : undefined,
              })}
            />
            {!batismoType ? <Notice>Nenhum tipo de evento chamado "Batismo" encontrado.</Notice> : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {!qtdBatizadosField
                  ? <Notice>Nenhum campo numérico configurado para o tipo Batismo. Cadastre em Tipos de Evento.</Notice>
                  : <div style={{ fontSize: '24px', fontWeight: '700', color: 'var(--brand-light)' }}>{batismoTotal} batizado{batismoTotal !== 1 ? 's' : ''} no período</div>}
                {!membrosBatizadosField
                  ? <Notice>Nenhum campo de relação com membros configurado para o tipo Batismo.</Notice>
                  : batizadosList.length === 0 ? <Notice>Nenhum membro vinculado a batismos no período.</Notice> : (
                    <NameListTable header="Nome" names={batizadosList.map(b => b.name)} />
                  )}
              </div>
            )}
          </Card>

          <Card>
            <PanelHead
              title="Atas de reunião"
              churchName={churchName}
              period={periodLabel}
              extra={<input value={ataSearch} onChange={e => setAtaSearch(e.target.value)} placeholder="Buscar no texto da ata..." style={{ maxWidth: '240px' }} />}
              getBlock={() => ({
                title: 'Atas de reunião',
                columns: [{ key: 'name', label: 'Evento' }, { key: 'date', label: 'Data' }, { key: 'text', label: 'Ata' }],
                rows: atas.map(a => ({ name: a.event.name, date: a.event.event_date ? new Date(a.event.event_date + 'T12:00:00').toLocaleDateString('pt-BR') : '—', text: a.text || '—' })),
              })}
            />
            {ataFieldsAllTypes.length === 0 ? <Notice>Nenhum tipo de evento tem um campo de texto longo (ata) configurado.</Notice>
              : atas.length === 0 ? <Notice>Nenhuma ata encontrada{ataSearch ? ' para essa busca' : ' no período'}.</Notice>
              : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  {atas.map(a => (
                    <div key={a.event.id} style={{ padding: '12px 14px', borderRadius: '8px', background: 'var(--bg-3)', border: '1px solid var(--border)' }}>
                      <div style={{ fontSize: '13px', fontWeight: '600', color: 'var(--text-1)' }}>{a.event.name} {a.event.event_date && `· ${new Date(a.event.event_date + 'T12:00:00').toLocaleDateString('pt-BR')}`}</div>
                      {a.text && <div style={{ fontSize: '12px', color: 'var(--text-2)', marginTop: '4px', whiteSpace: 'pre-wrap' }}>{a.text}</div>}
                      {a.attachments.length > 0 && (
                        <div style={{ display: 'flex', gap: '8px', marginTop: '8px', flexWrap: 'wrap' }}>
                          {a.attachments.map(att => <a key={att.id} href="#" onClick={e => { e.preventDefault(); abrirAnexo(createClient(), att.file_path).then(err => err && alert(err)) }} style={{ fontSize: '11px', color: 'var(--brand-light)', textDecoration: 'none' }}>📎 {att.file_name}</a>)}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
          </Card>

          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <ExportAllButton
              label="Relatório Igreja — Eventos"
              churchName={churchName}
              period={periodLabel}
              filename="igreja-eventos"
              getBlocks={() => [
                { title: 'Eventos por tipo', columns: [{ key: 'name', label: 'Tipo' }, { key: 'value', label: 'Qtde' }], rows: byType },
                { title: 'Cultos', columns: cultoColumns, rows: cultoChartData, summary: cultoSummary, chartElement: cultoChartRef.current },
                { title: 'Batismos', columns: [{ key: 'name', label: 'Nome' }], rows: batizadosList.map(b => ({ name: b.name })) },
                { title: 'Atas de reunião', columns: [{ key: 'name', label: 'Evento' }, { key: 'date', label: 'Data' }, { key: 'text', label: 'Ata' }], rows: atas.map(a => ({ name: a.event.name, date: a.event.event_date ? new Date(a.event.event_date + 'T12:00:00').toLocaleDateString('pt-BR') : '—', text: a.text || '—' })) },
              ]}
            />
          </div>
        </>
      )}
    </div>
  )
}
