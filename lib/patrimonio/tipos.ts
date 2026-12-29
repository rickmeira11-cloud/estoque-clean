// Tipos e rótulos da tela Patrimônio.
import type { StatusTone } from '@/components/ui/StatusBadge'

export type StatusBem = 'ativo' | 'em_manutencao' | 'emprestado' | 'baixado'

export type Patrimonio = {
  id: string
  name: string
  description: string | null
  category: string | null
  serial_number: string | null
  barcode: string | null
  acquisition_date: string | null
  acquisition_value: number | null
  useful_life_years: number
  depreciation_rate: number
  location_id: string | null
  physical_location: string | null
  ministry_id: string | null
  quantity: number
  nfe_key: string | null
  nfe_file_path: string | null
  status: StatusBem
  notes: string | null
  is_active: boolean
  supplier?: string | null
  external_id?: string | null
  ministry?: { name: string } | null
  location?: { name: string } | null
}

export type Manutencao = {
  id: string
  date: string
  description: string
  cost: number | null
  performed_by: string | null
  next_maintenance_date: string | null
}

export type Movimentacao = {
  id: string
  type: string
  responsible_person: string | null
  expected_return_date: string | null
  actual_return_date: string | null
  notes: string | null
  created_at: string
  from_ministry?: { name: string } | null
  to_ministry?: { name: string } | null
}

export type Opcao = { id: string; name: string }

/** Empréstimo em aberto (linha de patrimonio_movimentacoes com o bem junto) */
export type EmprestimoAberto = {
  id: string
  patrimonio_id: string
  type: string
  responsible_person: string | null
  expected_return_date: string | null
  created_at: string
  patrimonio: { name: string; status: StatusBem } | null
}

/** Manutenção mais recente do bem, para o alerta da próxima data */
export type AvisoManutencao = {
  patrimonio_id: string
  date: string
  next_maintenance_date: string | null
  patrimonio: { name: string; is_active: boolean } | null
}

export type TipoProposta = 'criar' | 'atualizar' | 'sumiu_planilha'
export type Proposta = {
  id: string
  external_id: string
  change_type: TipoProposta
  status: string
  patrimonio_id: string | null
  diff_fields: string[] | null
  current_data: Record<string, unknown> | null
  proposed_data: Record<string, unknown> | null
}

export const STATUS_CFG: Record<StatusBem, { label: string; tone: StatusTone }> = {
  ativo:          { label: 'Ativo',          tone: 'success' },
  em_manutencao:  { label: 'Em manutenção',  tone: 'warning' },
  emprestado:     { label: 'Emprestado',     tone: 'info' },
  baixado:        { label: 'Baixado',        tone: 'danger' },
}
