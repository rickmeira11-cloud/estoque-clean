'use client'
import { useRef } from 'react'
import dynamic from 'next/dynamic'
import Card from '@/components/ui/Card'
import { MONTHS, namesToBlock, type DerivadosIgreja, type PeriodoCrescimento } from '@/lib/relatorios/igreja'
import { Notice, NameListTable, PanelHead, ExportAllButton, miniTable, thStyle, tdStyle } from './comuns'

const RelatoriosBarChart = dynamic(() => import('@/components/charts/RelatoriosBarChart'), { ssr: false })

type Props = {
  d: DerivadosIgreja; churchName: string
  birthMonth: number; setBirthMonth: (n: number) => void
  growthPeriod: PeriodoCrescimento; setGrowthPeriod: (p: PeriodoCrescimento) => void
}

// Aba Membros: aniversariantes, bairros, quem está sem ministério/2ou+, crescimento, faixa etária, comunicação, casais e crianças
export default function AbaMembros({ d, churchName, birthMonth, setBirthMonth, growthPeriod, setGrowthPeriod }: Props) {
  const { activeMembers, inactiveCount, birthdays, bairroDist, membersWithoutMinistry, membersWithoutGroup, duplaAusencia, growthData, faixaEtaria, comunicacaoStats, casaisPares, casaisSoUmLado, criancasPorFamilia } = d
  const growthChartRef = useRef<HTMLDivElement>(null)
  const faixaChartRef = useRef<HTMLDivElement>(null)
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
        <Card style={{ flex: 1, minWidth: '160px' }}>
          <div className="ui-stat-label">Membros ativos</div>
          <div className="ui-stat-value" style={{ color: 'var(--ok)' }}>{activeMembers.length}</div>
        </Card>
        <Card style={{ flex: 1, minWidth: '160px' }}>
          <div className="ui-stat-label">Membros inativos</div>
          <div className="ui-stat-value" style={{ color: 'var(--text-3)' }}>{inactiveCount}</div>
        </Card>
      </div>

      <Notice>Lista completa de membros disponível em <a href="/membros" style={{ color: 'var(--brand-light)' }}>Membros</a>.</Notice>

      <Card>
        <PanelHead
          title={`Aniversariantes de ${MONTHS[birthMonth - 1]}`}
          churchName={churchName}
          extra={
            <select value={birthMonth} onChange={e => setBirthMonth(parseInt(e.target.value))}>
              {MONTHS.map((m, i) => <option key={i} value={i + 1}>{m}</option>)}
            </select>
          }
          getBlock={() => ({
            title: `Aniversariantes de ${MONTHS[birthMonth - 1]}`,
            columns: [{ key: 'day', label: 'Dia' }, { key: 'full_name', label: 'Nome' }, { key: 'phone', label: 'Telefone' }],
            rows: birthdays.map(m => ({ day: m.day, full_name: m.full_name, phone: m.phone || '—' })),
          })}
        />
        {birthdays.length === 0 ? <Notice>Nenhum aniversariante em {MONTHS[birthMonth - 1]}.</Notice> : (
          <table style={miniTable}>
            <thead><tr><th style={thStyle}>Dia</th><th style={thStyle}>Nome</th><th style={thStyle}>Telefone</th></tr></thead>
            <tbody>{birthdays.map(m => <tr key={m.id}><td style={tdStyle}>{m.day}</td><td style={tdStyle}>{m.full_name}</td><td style={tdStyle}>{m.phone || '—'}</td></tr>)}</tbody>
          </table>
        )}
      </Card>

      <Card>
        <PanelHead
          title="Distribuição por bairro"
          count={bairroDist.length}
          churchName={churchName}
          getBlock={() => ({
            title: 'Distribuição por bairro',
            columns: [{ key: 'name', label: 'Bairro' }, { key: 'value', label: 'Membros' }, { key: 'pct', label: '%' }],
            rows: bairroDist.map(b => ({ name: b.name, value: b.value, pct: (activeMembers.length ? ((b.value / activeMembers.length) * 100).toFixed(0) : 0) + '%' })),
          })}
        />
        {bairroDist.length === 0 ? <Notice>Sem dados.</Notice> : (
          <table style={miniTable}>
            <thead><tr><th style={thStyle}>Bairro</th><th style={thStyle}>Membros</th><th style={thStyle}>%</th></tr></thead>
            <tbody>
              {bairroDist.map(b => (
                <tr key={b.name}>
                  <td style={tdStyle}>{b.name}</td>
                  <td style={tdStyle}>{b.value}</td>
                  <td style={tdStyle}>{activeMembers.length ? ((b.value / activeMembers.length) * 100).toFixed(0) : 0}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>

      <Card>
        <PanelHead title="Membros sem ministério" count={membersWithoutMinistry.length} churchName={churchName}
          getBlock={() => namesToBlock('Membros sem ministério', 'Nome', membersWithoutMinistry.map(m => m.full_name))} />
        {membersWithoutMinistry.length === 0 ? <Notice>Todos os membros ativos estão em algum ministério.</Notice> : (
          <NameListTable header="Nome" names={membersWithoutMinistry.map(m => m.full_name)} />
        )}
      </Card>

      <Card>
        <PanelHead title="Membros sem 2ou+" count={membersWithoutGroup.length} churchName={churchName}
          getBlock={() => namesToBlock('Membros sem 2ou+', 'Nome', membersWithoutGroup.map(m => m.full_name))} />
        {membersWithoutGroup.length === 0 ? <Notice>Todos os membros ativos estão em algum 2ou+.</Notice> : (
          <NameListTable header="Nome" names={membersWithoutGroup.map(m => m.full_name)} />
        )}
      </Card>

      <Card>
        <PanelHead title="Dupla ausência — sem ministério e sem 2ou+" count={duplaAusencia.length} churchName={churchName}
          getBlock={() => namesToBlock('Dupla ausência', 'Nome', duplaAusencia.map(m => m.full_name))} />
        {duplaAusencia.length === 0 ? <Notice>Nenhum membro ativo está ausente das duas frentes ao mesmo tempo.</Notice> : (
          <NameListTable header="Nome" names={duplaAusencia.map(m => m.full_name)} />
        )}
      </Card>

      <Card>
        <PanelHead
          title="Crescimento — novos membros por período"
          churchName={churchName}
          period={growthPeriod === '6m' ? 'Últimos 6 meses' : growthPeriod === '12m' ? 'Últimos 12 meses' : 'Este ano'}
          extra={
            <select value={growthPeriod} onChange={e => setGrowthPeriod(e.target.value as PeriodoCrescimento)}>
              <option value="6m">Últimos 6 meses</option>
              <option value="12m">Últimos 12 meses</option>
              <option value="year">Este ano</option>
            </select>
          }
          getBlock={() => ({
            title: 'Crescimento — novos membros por período',
            columns: [{ key: 'name', label: 'Mês' }, { key: 'value', label: 'Novos membros' }],
            rows: growthData,
            chartElement: growthChartRef.current,
          })}
        />
        {growthData.every(g => g.value === 0) ? <Notice>Sem dados de cadastro (submitted_at) no período.</Notice> : (
          <div ref={growthChartRef} style={{ height: 240 }}>
            <RelatoriosBarChart data={growthData} layout="horizontal" barSize={24}/>
          </div>
        )}
      </Card>

      <Card>
        <PanelHead
          title={`Distribuição por faixa etária${faixaEtaria.semData > 0 ? ` (${faixaEtaria.semData} sem data de nascimento informada)` : ''}`}
          churchName={churchName}
          getBlock={() => ({
            title: 'Distribuição por faixa etária',
            columns: [{ key: 'name', label: 'Faixa' }, { key: 'value', label: 'Membros' }],
            rows: faixaEtaria.data,
            summary: [{ name: 'Sem data de nascimento', value: faixaEtaria.semData }],
            chartElement: faixaChartRef.current,
          })}
        />
        <div ref={faixaChartRef} style={{ height: 220 }}>
          <RelatoriosBarChart data={faixaEtaria.data} layout="horizontal" barSize={28}/>
        </div>
      </Card>

      <Card>
        <PanelHead
          title="Aceita comunicação"
          churchName={churchName}
          getBlock={() => ({
            title: 'Aceita comunicação',
            columns: [{ key: 'name', label: 'Indicador' }, { key: 'value', label: 'Membros' }, { key: 'pct', label: '%' }],
            rows: [
              { name: 'Aceita', value: comunicacaoStats.aceita, pct: comunicacaoStats.total ? ((comunicacaoStats.aceita / comunicacaoStats.total) * 100).toFixed(0) + '%' : '—' },
              { name: 'Não aceita', value: comunicacaoStats.naoAceita, pct: comunicacaoStats.total ? ((comunicacaoStats.naoAceita / comunicacaoStats.total) * 100).toFixed(0) + '%' : '—' },
              { name: 'Sem informação', value: comunicacaoStats.semInfo, pct: comunicacaoStats.total ? ((comunicacaoStats.semInfo / comunicacaoStats.total) * 100).toFixed(0) + '%' : '—' },
            ],
          })}
        />
        <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
          <div style={{ flex: 1, minWidth: '140px' }}>
            <div style={{ fontSize: '12px', color: 'var(--text-3)' }}>Aceita</div>
            <div style={{ fontSize: '24px', fontWeight: '700', color: 'var(--ok)' }}>{comunicacaoStats.aceita}{comunicacaoStats.total ? ` (${((comunicacaoStats.aceita / comunicacaoStats.total) * 100).toFixed(0)}%)` : ''}</div>
          </div>
          <div style={{ flex: 1, minWidth: '140px' }}>
            <div style={{ fontSize: '12px', color: 'var(--text-3)' }}>Não aceita</div>
            <div style={{ fontSize: '24px', fontWeight: '700', color: 'var(--empty)' }}>{comunicacaoStats.naoAceita}{comunicacaoStats.total ? ` (${((comunicacaoStats.naoAceita / comunicacaoStats.total) * 100).toFixed(0)}%)` : ''}</div>
          </div>
          {comunicacaoStats.semInfo > 0 && (
            <div style={{ flex: 1, minWidth: '140px' }}>
              <div style={{ fontSize: '12px', color: 'var(--text-3)' }}>Sem informação</div>
              <div style={{ fontSize: '24px', fontWeight: '700', color: 'var(--text-3)' }}>{comunicacaoStats.semInfo}</div>
            </div>
          )}
        </div>
      </Card>

      <Card>
        <PanelHead
          title="Casais cadastrados (correspondência aproximada por nome)"
          count={casaisPares.length}
          churchName={churchName}
          getBlock={() => ({
            title: 'Casais cadastrados',
            columns: [{ key: 'a', label: 'Membro' }, { key: 'b', label: 'Cônjuge (membro)' }],
            rows: casaisPares,
            summary: [{ a: 'Só um lado cadastrado', b: String(casaisSoUmLado) }],
          })}
        />
        <Notice>Correspondência por texto livre (nome informado em "cônjuge") — pode haver falso positivo/negativo. Confira manualmente.</Notice>
        {casaisPares.length === 0 ? <Notice>Nenhum par encontrado.</Notice> : (
          <table style={{ ...miniTable, marginTop: '10px' }}>
            <thead><tr><th style={thStyle}>Membro</th><th style={thStyle}>Cônjuge (membro)</th></tr></thead>
            <tbody>{casaisPares.map((p, i) => <tr key={i}><td style={tdStyle}>{p.a}</td><td style={tdStyle}>{p.b}</td></tr>)}</tbody>
          </table>
        )}
        {casaisSoUmLado > 0 && <div style={{ fontSize: '12px', color: 'var(--text-3)', marginTop: '8px' }}>{casaisSoUmLado} membro(s) informaram cônjuge, mas o cônjuge não foi encontrado como membro cadastrado.</div>}
      </Card>

      <Card>
        <PanelHead
          title="Crianças por família (estimativa a partir de texto livre)"
          count={criancasPorFamilia.rows.length}
          churchName={churchName}
          getBlock={() => ({
            title: 'Crianças por família',
            columns: [{ key: 'name', label: 'Membro' }, { key: 'info', label: 'Informado' }, { key: 'estimate', label: 'Estimativa' }],
            rows: criancasPorFamilia.rows,
            summary: [{ name: 'Total estimado', estimate: criancasPorFamilia.total }],
          })}
        />
        <Notice>Estimativa baseada em texto livre (children_info) — não é contagem exata. Pode contar a mesma criança duas vezes quando ambos os cônjuges são membros e cada um lista o(s) filho(s) no próprio cadastro.</Notice>
        {criancasPorFamilia.rows.length === 0 ? <Notice>Nenhuma informação de crianças cadastrada.</Notice> : (
          <table style={{ ...miniTable, marginTop: '10px' }}>
            <thead><tr><th style={thStyle}>Membro</th><th style={thStyle}>Informado</th><th style={thStyle}>Estimativa</th></tr></thead>
            <tbody>{criancasPorFamilia.rows.map((r, i) => <tr key={i}><td style={tdStyle}>{r.name}</td><td style={tdStyle}>{r.info}</td><td style={tdStyle}>{r.estimate}</td></tr>)}</tbody>
          </table>
        )}
        <div style={{ fontSize: '12px', color: 'var(--text-3)', marginTop: '8px' }}>Total estimado: <strong style={{ color: 'var(--text-1)' }}>{criancasPorFamilia.total}</strong></div>
      </Card>

      <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
        <ExportAllButton
          label="Relatório Igreja — Membros"
          churchName={churchName}
          filename="igreja-membros"
          getBlocks={() => [
            { title: 'Aniversariantes', columns: [{ key: 'day', label: 'Dia' }, { key: 'full_name', label: 'Nome' }, { key: 'phone', label: 'Telefone' }], rows: birthdays.map(m => ({ day: m.day, full_name: m.full_name, phone: m.phone || '—' })) },
            { title: 'Distribuição por bairro', columns: [{ key: 'name', label: 'Bairro' }, { key: 'value', label: 'Membros' }], rows: bairroDist },
            namesToBlock('Membros sem ministério', 'Nome', membersWithoutMinistry.map(m => m.full_name)),
            namesToBlock('Membros sem 2ou+', 'Nome', membersWithoutGroup.map(m => m.full_name)),
            namesToBlock('Dupla ausência', 'Nome', duplaAusencia.map(m => m.full_name)),
            { title: 'Crescimento', columns: [{ key: 'name', label: 'Mês' }, { key: 'value', label: 'Novos membros' }], rows: growthData, chartElement: growthChartRef.current },
            { title: 'Faixa etária', columns: [{ key: 'name', label: 'Faixa' }, { key: 'value', label: 'Membros' }], rows: faixaEtaria.data, chartElement: faixaChartRef.current },
            { title: 'Aceita comunicação', columns: [{ key: 'name', label: 'Indicador' }, { key: 'value', label: 'Membros' }], rows: [{ name: 'Aceita', value: comunicacaoStats.aceita }, { name: 'Não aceita', value: comunicacaoStats.naoAceita }, { name: 'Sem informação', value: comunicacaoStats.semInfo }] },
            { title: 'Casais cadastrados', columns: [{ key: 'a', label: 'Membro' }, { key: 'b', label: 'Cônjuge' }], rows: casaisPares },
            { title: 'Crianças por família', columns: [{ key: 'name', label: 'Membro' }, { key: 'info', label: 'Informado' }, { key: 'estimate', label: 'Estimativa' }], rows: criancasPorFamilia.rows },
          ]}
        />
      </div>
    </div>
  )
}
