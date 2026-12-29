import type { createClient } from '@/lib/supabase/client'
import type { CompraFornecedor } from './formato'

type Sb = ReturnType<typeof createClient>

// Entradas com fornecedor no período. Data da compra: emissão da NF-e quando existe, senão a data do lançamento.
// Lê de 1000 em 1000 (limite da API) até acabar.
export async function buscarComprasFornecedor(sb: Sb, churchId: string, dateFrom: string, dateTo: string): Promise<{ rows: CompraFornecedor[]; error: string }> {
  const de = dateFrom + 'T00:00:00', ate = dateTo + 'T23:59:59'
  const out: CompraFornecedor[] = []
  for (let from = 0; ; from += 1000) {
    const { data, error } = await sb.from('stock_movements')
      .select('id,supplier,supplier_cnpj,nfe_key,quantity,unit_cost')
      .eq('church_id', churchId)
      .eq('type', 'in')
      .not('supplier', 'is', null)
      .or(`and(nfe_issued_at.gte.${de},nfe_issued_at.lte.${ate}),and(nfe_issued_at.is.null,created_at.gte.${de},created_at.lte.${ate})`)
      .order('id')
      .range(from, from + 999)
    if (error) return { rows: [], error: error.message }
    out.push(...(data || []))
    if (!data || data.length < 1000) break
  }
  return { rows: out, error: '' }
}
