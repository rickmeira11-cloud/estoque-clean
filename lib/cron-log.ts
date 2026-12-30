import type { Database, Json } from '@/lib/supabase/database.types'
import { mensagemDeErro } from '@/lib/erro'
// Histórico de execução dos crons: grava cada rodada em cron_runs para a área Sistema mostrar
// "última execução e resultado" e avisar quando um job falha ou deixa de rodar.

export const JOBS = {
  'members-sync': { label: 'Sincronização de membros', schedule: '07:00 UTC, diário' },
  'events-sync':  { label: 'Sincronização de eventos do mural', schedule: '07:15 UTC, diário' },
  'stock-alert':  { label: 'Alerta de estoque (WhatsApp + push)', schedule: '07:30 UTC, diário' },
} as const
export type JobName = keyof typeof JOBS

export type RunStatus = 'ok' | 'warning' | 'error'

// Os crons são diários: passou de 26 h sem rodar (24 h + folga) é atraso
export const ATRASO_HORAS = 26

const SEM_DADOS_PESSOAIS = new Set(['ok', 'message', 'created', 'skippedCategory', 'skippedNoType', 'skippedPastOrInvalidDate',
  'skippedDuplicate', 'alertas', 'inserted', 'updated', 'unchanged', 'conflicts', 'total', 'skipped', 'skipped_no_email', 'skipped_error', 'failed', 'callmebot_ok', 'updated', 'linked', 'removed', 'deactivated', 'updateSkippedWithData', 'removalBlocked'])

// Decide o status de uma execução a partir da resposta HTTP e do JSON devolvido
export function classifyRun(httpStatus: number, body: any): { status: RunStatus; error: string | null } {
  if (httpStatus >= 400 || body?.ok === false) {
    return { status: 'error', error: String(body?.error ?? 'HTTP ' + httpStatus).slice(0, 500) }
  }
  // Alerta de estoque: a rota devolve ok mesmo quando o WhatsApp ou o push falham
  if (Array.isArray(body?.push) && body.push.length) return { status: 'warning', error: 'Push: ' + body.push.join('; ').slice(0, 480) }
  if (body?.skipped_error > 0) return { status: 'warning', error: body.skipped_error + ' linha(s) não gravada(s)' }
  if (body?.removalBlocked === true) return { status: 'warning', error: String(body.removalBlockedReason ?? 'Remoção de eventos bloqueada por segurança').slice(0, 480) }
  if (body?.failed > 0) return { status: 'warning', error: body.failed + ' registro(s) falharam ao gravar' }
  if (body?.callmebot_ok === false) return { status: 'warning', error: 'WhatsApp (CallMeBot) não confirmou o envio' }
  return { status: 'ok', error: null }
}

// Guarda só contadores simples: nada que possa conter nome, e-mail ou telefone
export function safeSummary(body: any): Record<string, Json> | null {
  if (!body || typeof body !== 'object') return null
  const out: Record<string, Json> = {}
  for (const [k, v] of Object.entries(body)) {
    if (!SEM_DADOS_PESSOAIS.has(k)) continue
    if (typeof v === 'number' || typeof v === 'boolean' || (typeof v === 'string' && v.length <= 80)) out[k] = v
    else if (v && typeof v === 'object' && !Array.isArray(v) && Object.values(v).every(x => typeof x === 'number')) out[k] = v as Json
  }
  return Object.keys(out).length ? out : null
}

export type UltimaRun = { job: string; status: RunStatus; started_at: string } | null

// Situação mostrada no painel
export function situacao(last: UltimaRun, agora: Date = new Date()): 'ok' | 'warning' | 'error' | 'atrasado' | 'nunca' {
  if (!last) return 'nunca'
  const horas = (agora.getTime() - Date.parse(last.started_at)) / 3600000
  if (last.status === 'error') return 'error'
  if (horas > ATRASO_HORAS) return 'atrasado'
  return last.status
}

// Roda o handler da rota e registra o resultado. Nunca deixa o log atrapalhar a resposta da rota.
// Exportada só para teste
export async function withCronLog(job: JobName, request: Request, handler: () => Promise<Response>): Promise<Response> {
  const started = new Date()
  const trigger = request.headers.get('Authorization') && !request.headers.get('cookie') ? 'cron' : 'manual'
  let res: Response
  try {
    res = await handler()
  } catch (e) {
    await gravar(job, trigger, started, 500, { ok: false, error: mensagemDeErro(e, 'erro inesperado') })
    throw e
  }
  let body: any = null
  try { body = await res.clone().json() } catch { /* resposta sem JSON */ }
  await gravar(job, trigger, started, res.status, body)
  return res
}

async function gravar(job: JobName, trigger: string, started: Date, httpStatus: number, body: any) {
  try {
    const { createClient } = await import('@supabase/supabase-js')
    const sb = createClient<Database>(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!)
    const { status, error } = classifyRun(httpStatus, body)
    const { error: insErr } = await sb.from('cron_runs').insert({
      job, trigger, status, http_status: httpStatus, started_at: started.toISOString(),
      summary: safeSummary(body), error,
    })
    if (insErr) throw new Error(insErr.message)
    // retenção: 120 dias
    if (Math.random() < 0.05) await sb.from('cron_runs').delete().lt('started_at', new Date(Date.now() - 120 * 86400000).toISOString())
  } catch (e) {
    console.error('[cron-log] não consegui gravar o histórico:', (e as Error).message)
  }
}
