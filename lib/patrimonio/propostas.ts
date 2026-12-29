// Propostas de alteração vindas do sync com a planilha: aplicar no patrimônio, resolver (aprovar/rejeitar) e exibir os campos.
import type { createClient } from '@/lib/supabase/client'
import type { TablesUpdate } from '@/lib/supabase/database.types'
import { fmtBRL } from '@/lib/formato-moeda'
import { erroDeGravacao } from './gravacao'
import type { Opcao, Proposta } from './tipos'

type Cliente = ReturnType<typeof createClient>

export const CAMPO_LABEL: Record<string, string> = {
  name: 'Nome', quantity: 'Quantidade', description: 'Descrição', serial_number: 'Nº de série',
  barcode: 'Cód. de barras', acquisition_date: 'Data de aquisição', acquisition_value: 'Valor',
  useful_life_years: 'Vida útil', depreciation_rate: 'Depreciação anual', nfe_key: 'Nº da NF',
  supplier: 'Fornecedor', ministry_id: 'Ministério',
}

export function displayCampo(f: string, v: unknown, ministries: Opcao[]): string {
  if (v === null || v === undefined || v === '') return '—'
  if (f === 'acquisition_value') return fmtBRL(Number(v))
  if (f === 'acquisition_date') return new Date(v + 'T12:00:00').toLocaleDateString('pt-BR')
  if (f === 'depreciation_rate') return v + '%'
  if (f === 'ministry_id') { const m = ministries.find(x => x.id === v); return m ? m.name : String(v) }
  return String(v)
}

export const nomeProposta = (p: Proposta) => String(p.proposed_data?.name || p.current_data?.name || p.external_id)

// Aplica a proposta no Gestoque (insert/update em patrimonio). Não mexe no status da proposta.
// Retorna null só quando o banco confirmou; senão, o motivo.
export async function aplicarNoGestoque(sb: Cliente, churchId: string, prop: Proposta): Promise<string | null> {
  const pd = (prop.proposed_data || {}) as Record<string, any>
  if (prop.change_type === 'criar') {
    const extId = pd.external_id || prop.external_id
    const dados = {
      name:              pd.name,
      quantity:          pd.quantity ?? 1,
      description:       pd.description ?? null,
      serial_number:     pd.serial_number ?? null,
      barcode:           pd.barcode ?? null,
      acquisition_date:  pd.acquisition_date ?? null,
      acquisition_value: pd.acquisition_value ?? null,
      useful_life_years: pd.useful_life_years ?? 5,
      depreciation_rate: pd.depreciation_rate ?? 20,
      nfe_key:           pd.nfe_key ?? null,
      supplier:          pd.supplier ?? null,
      ministry_id:       pd.ministry_id ?? null,
    }
    // Idempotência: se já existe um bem ativo com esse external_id, atualiza em vez de duplicar.
    let existingId: string | null = null
    if (extId) {
      const { data: ex, error } = await sb.from('patrimonio')
        .select('id')
        .eq('church_id', churchId)
        .eq('external_id', extId)
        .eq('is_active', true)
        .maybeSingle()
      if (error) return error.message
      existingId = ex?.id || null
    }
    return erroDeGravacao(existingId
      ? await sb.from('patrimonio').update(dados).eq('id', existingId).select('id')
      : await sb.from('patrimonio').insert({ church_id: churchId, external_id: extId, ...dados }).select('id'))
  }
  if (prop.change_type === 'atualizar') {
    if (!prop.patrimonio_id) return 'proposta sem bem vinculado'
    const upd: TablesUpdate<'patrimonio'> = {}
    for (const f of (prop.diff_fields || [])) (upd as Record<string, unknown>)[f] = pd[f] ?? null
    return erroDeGravacao(await sb.from('patrimonio').update(upd).eq('id', prop.patrimonio_id).select('id'))
  }
  return null // 'sumiu_planilha': nada em patrimonio — só resolve o status depois
}

export async function resolverPropostas(sb: Cliente, userId: string, ids: string[], status: 'aprovado' | 'rejeitado'): Promise<string | null> {
  const { data, error } = await sb.from('patrimonio_pending_changes')
    .update({ status, resolved_at: new Date().toISOString(), resolved_by: userId })
    .in('id', ids)
    .select('id')
  if (error) return error.message
  return (data?.length ?? 0) < ids.length ? 'o banco não confirmou a gravação' : null
}
