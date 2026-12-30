// Chamadas fixas e parametrizadas as funcoes de relatorio. A igreja vem do link; nenhum texto do pedido entra em SQL.
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database, Json } from '@/lib/supabase/database.types'
import type { Relatorio } from './filtros'

type Cliente = SupabaseClient<Database>
export type Periodo = { inicio?: string; fim?: string }

export async function buscarRelatorio(sb: Cliente, relatorio: Relatorio, churchId: string, { inicio, fim }: Periodo): Promise<{ dados: Json | null; erro: string | null }> {
  const periodo = { p_inicio: inicio, p_fim: fim }
  const { data, error } =
    relatorio === 'estoque_saldo' ? await sb.rpc('relatorio_estoque_saldo', { p_church: churchId })
    : relatorio === 'estoque_movimentacoes' ? await sb.rpc('relatorio_estoque_movimentacoes', { p_church: churchId, ...periodo })
    : relatorio === 'patrimonio_resumo' ? await sb.rpc('relatorio_patrimonio_resumo', { p_church: churchId })
    : relatorio === 'presenca_cultos' ? await sb.rpc('relatorio_presenca_cultos', { p_church: churchId, ...periodo })
    : relatorio === 'igreja_membros' ? await sb.rpc('relatorio_igreja_membros', { p_church: churchId })
    : relatorio === 'igreja_ministerios' ? await sb.rpc('relatorio_igreja_ministerios', { p_church: churchId })
    : relatorio === 'igreja_grupos' ? await sb.rpc('relatorio_igreja_grupos', { p_church: churchId })
    : await sb.rpc('relatorio_igreja_eventos', { p_church: churchId, ...periodo })
  return { dados: data ?? null, erro: error ? error.code || 'erro' : null }
}

export type Meta = { igreja: string; nome: string; escopo: string[]; expira_em: string }

/** Nome da igreja e do link, relatorios liberados e validade: o que a pagina precisa para se montar. */
export async function buscarMeta(sb: Cliente, linkId: string, churchId: string): Promise<Meta | null> {
  const [{ data: link }, { data: igreja }] = await Promise.all([
    sb.from('relatorio_links').select('nome, escopo, expires_at').eq('id', linkId).maybeSingle(),
    sb.from('churches').select('name').eq('id', churchId).maybeSingle(),
  ])
  if (!link || !igreja) return null
  return { igreja: igreja.name, nome: link.nome, escopo: link.escopo, expira_em: link.expires_at }
}
