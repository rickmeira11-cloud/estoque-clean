import { createClient } from '@/lib/supabase/client'
import type { PendenciaItem, ResumoRow } from '@/lib/pendencias'

// O cliente do Supabase aqui não tem tipos gerados, então o rpc com argumentos vira "never".
// Estas duas funções concentram a chamada, com o formato do retorno tipado.
type Rpc = (fn: string, args: Record<string, unknown>) => PromiseLike<{ data: unknown; error: unknown }>
const rpc: Rpc = (fn, args) => (createClient().rpc as unknown as Rpc).call(createClient(), fn, args)

export async function buscarResumo(churchId: string): Promise<{ rows: ResumoRow[]; erro: boolean }> {
  const { data, error } = await rpc('pendencias_resumo', { p_church: churchId })
  return { rows: error ? [] : ((data || []) as ResumoRow[]), erro: !!error }
}

export async function buscarItens(churchId: string, tipo: string): Promise<{ itens: PendenciaItem[]; erro: boolean }> {
  const { data, error } = await rpc('pendencias_itens', { p_church: churchId, p_tipo: tipo })
  return { itens: error ? [] : ((data || []) as PendenciaItem[]), erro: !!error }
}
