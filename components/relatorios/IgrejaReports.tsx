'use client'
import { useState } from 'react'
import { useProfile } from '@/hooks/useProfile'
import { useIgrejaBase } from '@/hooks/relatorios/useIgrejaBase'
import Icon, { type IconName } from '@/components/ui/Icon'
import AbaMembros from './igreja/AbaMembros'
import AbaMinisterios from './igreja/AbaMinisterios'
import AbaGrupos from './igreja/AbaGrupos'
import AbaEventos from './igreja/AbaEventos'

type Tab = 'membros' | 'ministerios' | 'grupos' | 'eventos'
const TABS: { id: Tab; label: string; icon: IconName }[] = [
  { id: 'membros',     label: 'Membros',     icon: 'members' },
  { id: 'ministerios', label: 'Ministérios', icon: 'church' },
  { id: 'grupos',      label: '2ou+',        icon: 'groups' },
  { id: 'eventos',     label: 'Eventos',     icon: 'calendar' },
]

// Relatório da Igreja. Os dados e os cálculos ficam em hooks/relatorios e lib/relatorios;
// cada aba, em components/relatorios/igreja. Aqui só se escolhe a aba.
export default function IgrejaReports() {
  const { profile } = useProfile()
  const churchName = profile?.church?.name || 'Igreja'
  const [tab, setTab] = useState<Tab>('membros')
  const base = useIgrejaBase(profile?.church_id)

  if (base.loading) {
    return <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>{[1,2,3].map(i => <div key={i} className="skeleton" style={{ height: '48px', borderRadius: '8px' }}/>)}</div>
  }

  return (
    <div>
      <div className="ui-tabs report-tabs" role="tablist">
        {TABS.map(t => (
          <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} className="ui-tab" onClick={() => setTab(t.id)}>
            <Icon name={t.icon} size={14} />{t.label}
          </button>
        ))}
      </div>

      {tab === 'membros' && (
        <AbaMembros d={base.derivados} churchName={churchName} birthMonth={base.birthMonth} setBirthMonth={base.setBirthMonth}
          growthPeriod={base.growthPeriod} setGrowthPeriod={base.setGrowthPeriod} />
      )}
      {tab === 'ministerios' && <AbaMinisterios d={base.derivados} ministries={base.ministries} churchName={churchName} />}
      {tab === 'grupos' && <AbaGrupos d={base.derivados} churchName={churchName} />}
      {tab === 'eventos' && <AbaEventos eventTypes={base.eventTypes} churchName={churchName} />}
    </div>
  )
}
