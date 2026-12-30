import { createClient } from '@supabase/supabase-js'
import type { Database } from '@/lib/supabase/database.types'

/** Cliente com a chave de servico, so para o servidor. Null se o ambiente estiver incompleto. */
export function clienteServico() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, chave = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !chave) return null
  return createClient<Database>(url, chave, { auth: { persistSession: false, autoRefreshToken: false } })
}
