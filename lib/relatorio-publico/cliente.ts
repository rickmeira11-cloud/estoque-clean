// Chamada da pagina publica a rota /api/p/dados. O token sai do fragmento da URL e vai no CORPO do POST.
import type { Chamada } from './filtros'
import type { Meta } from './dados'

export type RespostaPublica =
  | { estado: 'ok'; meta: Meta; dados: unknown }
  | { estado: 'indisponivel' }   // 404 (e tambem token ausente): um unico aviso, sem dizer o motivo
  | { estado: 'erro' }

export async function consultar(token: string, relatorio: Chamada, periodo?: { inicio: string; fim: string }): Promise<RespostaPublica> {
  try {
    const r = await fetch('/api/p/dados', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, cache: 'no-store', referrerPolicy: 'no-referrer',
      body: JSON.stringify({ token, relatorio, ...(periodo ?? {}) }),
    })
    if (r.status === 404) return { estado: 'indisponivel' }
    if (!r.ok) return { estado: 'erro' }
    const j = (await r.json()) as { ok?: boolean; meta?: Meta; dados?: unknown }
    return j.ok && j.meta ? { estado: 'ok', meta: j.meta, dados: j.dados } : { estado: 'erro' }
  } catch {
    return { estado: 'erro' }
  }
}
