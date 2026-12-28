import { createClient } from '@/lib/supabase/client'
import type { PendenciaItem, ResumoRow } from '@/lib/pendencias'

// Os tipos gerados cobrem as duas funções; o cast do retorno só estreita `faixa` (string -> Faixa)
// e os campos que a função devolve como null.
export async function buscarResumo(churchId: string): Promise<{ rows: ResumoRow[]; erro: boolean }> {
  const { data, error } = await createClient().rpc('pendencias_resumo', { p_church: churchId })
  return { rows: error ? [] : ((data || []) as ResumoRow[]), erro: !!error }
}

export async function buscarItens(churchId: string, tipo: string): Promise<{ itens: PendenciaItem[]; erro: boolean }> {
  const { data, error } = await createClient().rpc('pendencias_itens', { p_church: churchId, p_tipo: tipo })
  return { itens: error ? [] : ((data || []) as PendenciaItem[]), erro: !!error }
}
