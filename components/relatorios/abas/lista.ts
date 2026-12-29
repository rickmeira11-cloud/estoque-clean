import type { IconName } from '@/components/ui/Icon'
import type { ReportTab } from '@/lib/relatorios/abas'

export const TABS: { id: ReportTab; label: string; icon: IconName }[] = [
  { id:'inventario',    label:'Inventário',    icon:'box' },
  { id:'movimentacoes', label:'Movimentações', icon:'transfer' },
  { id:'criticos',      label:'Críticos',      icon:'warning' },
  { id:'consumo',       label:'Consumo',       icon:'chart' },
  { id:'depositos',     label:'Depósitos',     icon:'deposit' },
  { id:'ministerios',   label:'Ministérios',   icon:'church' },
  { id:'eventos',       label:'Eventos',       icon:'calendar' },
  { id:'precos',        label:'Preços',        icon:'money' },
  { id:'fornecedores',  label:'Fornecedores',  icon:'cart' },
  { id:'auditoria',     label:'Auditoria',     icon:'shield' },
  { id:'patrimonio',    label:'Patrimônio',    icon:'building' },
]
