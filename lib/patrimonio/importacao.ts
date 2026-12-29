// Importação de planilha (CSV) de bens: prévia (o que cria, atualiza ou pode ser duplicata) e dados a gravar.
import { mapRowPlanilha, type LinhaPlanilha } from '@/lib/patrimonio-planilha'
import type { Patrimonio } from './tipos'

export type LinhaPrevia = LinhaPlanilha & { action: 'atualizar' | 'criar'; warning: boolean; selected: boolean }

const normalizar = (s: string) => (s || '').toLowerCase().replace(/\s+/g, ' ').trim()

// Linhas cruas do CSV → prévia. Sem ID ou sem nome, a linha é ignorada.
export function montarPrevia(linhasCruas: Record<string, unknown>[], items: Patrimonio[]): LinhaPrevia[] {
  const rows = linhasCruas.map(mapRowPlanilha).filter(r => r.external_id && r.name)
  // Bens existentes por external_id e por Nome+Modelo (normalizado), para detectar possíveis duplicatas
  const porExternalId = new Map(items.filter(i => i.external_id).map(i => [i.external_id, i]))
  const porNomeModelo = new Map<string, Patrimonio>()
  items.forEach(i => porNomeModelo.set(normalizar(i.name) + '|' + normalizar(i.description || ''), i))

  return rows.map(r => {
    // 1. external_id já existe → atualizar
    if (porExternalId.has(r.external_id)) return { ...r, action: 'atualizar' as const, warning: false, selected: true }
    // 2. Não existe por ID, mas existe Nome+Modelo igual → possível duplicata (desmarcada por padrão)
    if (porNomeModelo.has(normalizar(r.name) + '|' + normalizar(r.description || ''))) return { ...r, action: 'criar' as const, warning: true, selected: false }
    // 3. Novo item limpo
    return { ...r, action: 'criar' as const, warning: false, selected: true }
  })
}

export function payloadImportacao(row: LinhaPrevia, churchId: string, ministryId: string | null) {
  return {
    church_id:         churchId,
    external_id:       row.external_id,
    name:              row.name,
    quantity:          row.quantity,
    description:       row.description || null,
    serial_number:     row.serial_number || null,
    barcode:           row.barcode || null,
    acquisition_date:  row.acquisition_date,
    acquisition_value: row.acquisition_value,
    useful_life_years: row.useful_life_years,
    depreciation_rate: row.depreciation_rate,
    nfe_key:           row.nfe_key || null,
    supplier:          row.supplier || null,
    ministry_id:       ministryId,
  }
}
