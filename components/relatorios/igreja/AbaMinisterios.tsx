'use client'
import Card from '@/components/ui/Card'
import { namesToBlock, type DerivadosIgreja, type Ministry } from '@/lib/relatorios/igreja'
import { Notice, NameListTable, PanelHead, ExportAllButton, miniTable, nameFoneTable, thStyle, tdStyle } from './comuns'

type Props = { d: DerivadosIgreja; ministries: Ministry[]; churchName: string }

// Aba Ministérios: membros por ministério, ministérios sem líder ou vazios e membros que não servem em nenhum
export default function AbaMinisterios({ d, ministries, churchName }: Props) {
  const { ministryCounts, ministriesSemLider, ministriesEmpty, membersWithoutMinistry } = d
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
        <Card style={{ flex: 1, minWidth: '160px' }}>
          <div className="ui-stat-label">Ministérios ativos</div>
          <div className="ui-stat-value" style={{ color: 'var(--brand-light)' }}>{ministries.filter(m => m.is_active).length}</div>
        </Card>
        <Card style={{ flex: 1, minWidth: '160px' }}>
          <div className="ui-stat-label">Com membros vinculados</div>
          <div className="ui-stat-value" style={{ color: 'var(--ok)' }}>{ministryCounts.length}</div>
        </Card>
      </div>
      <Card>
        <PanelHead
          title="Membros por ministério"
          churchName={churchName}
          getBlock={() => ({
            title: 'Membros por ministério',
            columns: [{ key: 'ministry', label: 'Ministério' }, { key: 'name', label: 'Nome' }, { key: 'phone', label: 'Telefone' }],
            rows: ministryCounts.flatMap(m => m.rows.map(r => ({ ministry: m.name, name: r.name, phone: r.phone || '—' }))),
          })}
        />
        {ministryCounts.length === 0 ? <Notice>Nenhum ministério com membros vinculados.</Notice> : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
            {ministryCounts.map(m => (
              <div key={m.id}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: '6px' }}>
                  <span style={{ fontSize: '13px', fontWeight: '600', color: 'var(--text-1)' }}>{m.name}</span>
                  <span style={{ fontSize: '12px', color: 'var(--text-3)' }}>{m.value} membro{m.value !== 1 ? 's' : ''}</span>
                </div>
                <table style={nameFoneTable}>
                  <colgroup><col style={{ width: '70%' }} /><col style={{ width: '30%' }} /></colgroup>
                  <thead><tr><th style={thStyle}>Nome</th><th style={thStyle}>Telefone</th></tr></thead>
                  <tbody>
                    {m.rows.map(r => <tr key={r.id}><td style={tdStyle}>{r.name}</td><td style={tdStyle}>{r.phone || '—'}</td></tr>)}
                  </tbody>
                </table>
              </div>
            ))}
          </div>
        )}
      </Card>
      <Card>
        <PanelHead title="Ministérios ativos sem líder" count={ministriesSemLider.length} churchName={churchName}
          getBlock={() => namesToBlock('Ministérios ativos sem líder', 'Ministério', ministriesSemLider.map(m => m.name))} />
        {ministriesSemLider.length === 0 ? <Notice>Todos os ministérios ativos têm ao menos um líder.</Notice> : (
          <NameListTable header="Ministério" names={ministriesSemLider.map(m => m.name)} />
        )}
      </Card>
      <Card>
        <PanelHead title="Ministérios sem nenhum membro vinculado" count={ministriesEmpty.length} churchName={churchName}
          getBlock={() => namesToBlock('Ministérios sem membro vinculado', 'Ministério', ministriesEmpty.map(m => m.name))} />
        {ministriesEmpty.length === 0 ? <Notice>Todos os ministérios têm ao menos um membro.</Notice> : (
          <NameListTable header="Ministério" names={ministriesEmpty.map(m => m.name)} />
        )}
      </Card>
      <Card>
        <PanelHead
          title="Membros que não servem em nenhum ministério"
          count={membersWithoutMinistry.length}
          churchName={churchName}
          getBlock={() => ({
            title: 'Membros sem ministério — desejo de servir',
            columns: [{ key: 'full_name', label: 'Nome' }, { key: 'phone', label: 'Telefone' }, { key: 'wants', label: 'Ministério que deseja participar' }],
            rows: membersWithoutMinistry.map(m => ({ full_name: m.full_name, phone: m.phone || '—', wants: m.wants_to_serve_other_ministry || '—' })),
          })}
        />
        {membersWithoutMinistry.length === 0 ? <Notice>Todos os membros ativos estão em algum ministério.</Notice> : (
          <table style={miniTable}>
            <thead><tr><th style={thStyle}>Nome</th><th style={thStyle}>Telefone</th><th style={thStyle}>Ministério que deseja participar</th></tr></thead>
            <tbody>
              {membersWithoutMinistry.map(m => (
                <tr key={m.id}>
                  <td style={tdStyle}>{m.full_name}</td>
                  <td style={tdStyle}>{m.phone || '—'}</td>
                  <td style={tdStyle}>{m.wants_to_serve_other_ministry || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
      <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
        <ExportAllButton
          label="Relatório Igreja — Ministérios"
          churchName={churchName}
          filename="igreja-ministerios"
          getBlocks={() => [
            { title: 'Membros por ministério', columns: [{ key: 'ministry', label: 'Ministério' }, { key: 'name', label: 'Nome' }, { key: 'phone', label: 'Telefone' }], rows: ministryCounts.flatMap(m => m.rows.map(r => ({ ministry: m.name, name: r.name, phone: r.phone || '—' }))) },
            namesToBlock('Ministérios ativos sem líder', 'Ministério', ministriesSemLider.map(m => m.name)),
            namesToBlock('Ministérios sem membro vinculado', 'Ministério', ministriesEmpty.map(m => m.name)),
            { title: 'Membros sem ministério', columns: [{ key: 'full_name', label: 'Nome' }, { key: 'phone', label: 'Telefone' }, { key: 'wants', label: 'Deseja participar' }], rows: membersWithoutMinistry.map(m => ({ full_name: m.full_name, phone: m.phone || '—', wants: m.wants_to_serve_other_ministry || '—' })) },
          ]}
        />
      </div>
    </div>
  )
}
