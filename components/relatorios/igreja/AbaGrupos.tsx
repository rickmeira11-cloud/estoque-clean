'use client'
import Card from '@/components/ui/Card'
import { namesToBlock, type DerivadosIgreja } from '@/lib/relatorios/igreja'
import { Notice, NameListTable, PanelHead, ExportAllButton, miniTable, nameFoneTable, thStyle, tdStyle } from './comuns'

type Props = { d: DerivadosIgreja; churchName: string }

// Aba 2ou+: membros por grupo, grupos sem líder, membros sem grupo, potencial de liderança e cobertura por bairro
export default function AbaGrupos({ d, churchName }: Props) {
  const { activeGroups, groupCounts, groupsSemLider, membersWithoutGroup, potencialLideranca, bairroCobertura } = d
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      <Card style={{ maxWidth: '220px' }}>
        <div className="ui-stat-label">2ou+ ativos</div>
        <div className="ui-stat-value" style={{ color: 'var(--brand-light)' }}>{activeGroups.length}</div>
      </Card>
      <Card>
        <PanelHead
          title="Membros por 2ou+"
          churchName={churchName}
          getBlock={() => ({
            title: 'Membros por 2ou+',
            columns: [{ key: 'group', label: '2ou+' }, { key: 'name', label: 'Nome' }, { key: 'phone', label: 'Telefone' }],
            rows: groupCounts.flatMap(g => g.rows.map(r => ({ group: g.name, name: r.name, phone: r.phone || '—' }))),
          })}
        />
        {groupCounts.length === 0 ? <Notice>Nenhum 2ou+ cadastrado.</Notice> : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
            {groupCounts.map(g => (
              <div key={g.id}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: '6px' }}>
                  <span style={{ fontSize: '13px', fontWeight: '600', color: 'var(--text-1)' }}>{g.name}</span>
                  <span style={{ fontSize: '12px', color: 'var(--text-3)' }}>{g.count} membro{g.count !== 1 ? 's' : ''}</span>
                </div>
                {g.rows.length === 0 ? <Notice>Nenhum membro vinculado.</Notice> : (
                  <table style={nameFoneTable}>
                    <colgroup><col style={{ width: '70%' }} /><col style={{ width: '30%' }} /></colgroup>
                    <thead><tr><th style={thStyle}>Nome</th><th style={thStyle}>Telefone</th></tr></thead>
                    <tbody>
                      {g.rows.map(r => <tr key={r.id}><td style={tdStyle}>{r.name}</td><td style={tdStyle}>{r.phone || '—'}</td></tr>)}
                    </tbody>
                  </table>
                )}
              </div>
            ))}
          </div>
        )}
      </Card>
      <Card>
        <PanelHead title="2ou+ ativos sem líder" count={groupsSemLider.length} churchName={churchName}
          getBlock={() => namesToBlock('2ou+ ativos sem líder', '2ou+', groupsSemLider.map(g => g.name))} />
        {groupsSemLider.length === 0 ? <Notice>Todos os 2ou+ ativos têm ao menos um líder.</Notice> : (
          <NameListTable header="2ou+" names={groupsSemLider.map(g => g.name)} />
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
        <PanelHead title="Potencial de liderança — quer anfitriar 2ou+ e ainda não lidera nenhum" count={potencialLideranca.length} churchName={churchName}
          getBlock={() => namesToBlock('Potencial de liderança', 'Nome', potencialLideranca.map(m => m.full_name))} />
        {potencialLideranca.length === 0 ? <Notice>Nenhum membro nessa condição.</Notice> : (
          <NameListTable header="Nome" names={potencialLideranca.map(m => m.full_name)} />
        )}
      </Card>

      <Card>
        <PanelHead
          title="Densidade por bairro x cobertura de 2ou+ (comparação aproximada por texto)"
          churchName={churchName}
          getBlock={() => ({
            title: 'Densidade por bairro x cobertura de 2ou+',
            columns: [{ key: 'bairro', label: 'Bairro' }, { key: 'membros', label: 'Membros' }, { key: 'temGrupo', label: 'Tem 2ou+ detectado' }],
            rows: bairroCobertura.map(b => ({ bairro: b.bairro, membros: b.membros, temGrupo: b.temGrupo ? 'Sim' : 'Não' })),
          })}
        />
        <Notice>Comparação por texto livre do endereço dos 2ou+ — pode haver falso positivo/negativo. Bairros com membros e sem 2ou+ detectado estão destacados.</Notice>
        <table style={{ ...miniTable, marginTop: '10px' }}>
          <thead><tr><th style={thStyle}>Bairro</th><th style={thStyle}>Membros</th><th style={thStyle}>Tem 2ou+ detectado</th></tr></thead>
          <tbody>
            {bairroCobertura.map(b => (
              <tr key={b.bairro} style={!b.temGrupo ? { background: 'var(--low-dim)' } : undefined}>
                <td style={tdStyle}>{b.bairro}</td>
                <td style={tdStyle}>{b.membros}</td>
                <td style={tdStyle}>{b.temGrupo ? 'Sim' : 'Não'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
        <ExportAllButton
          label="Relatório Igreja — 2ou+"
          churchName={churchName}
          filename="igreja-2ou-mais"
          getBlocks={() => [
            { title: 'Membros por 2ou+', columns: [{ key: 'group', label: '2ou+' }, { key: 'name', label: 'Nome' }, { key: 'phone', label: 'Telefone' }], rows: groupCounts.flatMap(g => g.rows.map(r => ({ group: g.name, name: r.name, phone: r.phone || '—' }))) },
            namesToBlock('2ou+ ativos sem líder', '2ou+', groupsSemLider.map(g => g.name)),
            namesToBlock('Membros sem 2ou+', 'Nome', membersWithoutGroup.map(m => m.full_name)),
            namesToBlock('Potencial de liderança', 'Nome', potencialLideranca.map(m => m.full_name)),
            { title: 'Densidade por bairro x cobertura de 2ou+', columns: [{ key: 'bairro', label: 'Bairro' }, { key: 'membros', label: 'Membros' }, { key: 'temGrupo', label: 'Tem 2ou+' }], rows: bairroCobertura.map(b => ({ bairro: b.bairro, membros: b.membros, temGrupo: b.temGrupo ? 'Sim' : 'Não' })) },
          ]}
        />
      </div>
    </div>
  )
}
