// Gravações da ficha do bem. Só vale como sucesso se o banco devolver a linha gravada.
import type { createClient } from '@/lib/supabase/client'
import type { TablesInsert } from '@/lib/supabase/database.types'
import { erroDeGravacao } from './gravacao'
import type { StatusBem } from './tipos'

type Cliente = ReturnType<typeof createClient>
export type PerfilGravacao = { id: string; church_id: string }

export async function mudarStatus(sb: Cliente, itemId: string, novo: StatusBem): Promise<string | null> {
  return erroDeGravacao(await sb.from('patrimonio').update({ status: novo }).eq('id', itemId).select('id'))
}

// Empréstimo e devolução são duas gravações: se o status falhar, desfaz a movimentação
export async function registrarMovimentacao(
  sb: Cliente, itemId: string, profile: PerfilGravacao,
  mov: Omit<TablesInsert<'patrimonio_movimentacoes'>, 'patrimonio_id' | 'church_id' | 'created_by'>, novo: StatusBem,
): Promise<string | null> {
  const res = await sb.from('patrimonio_movimentacoes')
    .insert({ patrimonio_id: itemId, church_id: profile.church_id, created_by: profile.id, ...mov })
    .select('id')
  const falha = erroDeGravacao(res)
  if (falha) return falha
  const falhaStatus = await mudarStatus(sb, itemId, novo)
  if (!falhaStatus) return null
  const desfeito = erroDeGravacao(await sb.from('patrimonio_movimentacoes').delete().eq('id', res.data![0].id).select('id'))
  return desfeito ? falhaStatus + ' (a movimentação ficou no histórico; o status não mudou)' : falhaStatus
}

// Registro no audit_log; falha aqui nunca bloqueia a ação principal
export async function registrarAuditoria(sb: Cliente, profile: PerfilGravacao, action: string, description: string) {
  try { await sb.from('audit_log').insert({ church_id: profile.church_id, user_id: profile.id, action, entity: 'patrimonio', description }) } catch (_) {}
}
