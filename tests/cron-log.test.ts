import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { classifyRun, safeSummary, situacao, withCronLog, ATRASO_HORAS } from '@/lib/cron-log'

const db = vi.hoisted(() => ({ inserts: [] as any[], insertError: null as null | { message: string } }))
vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({ from: () => ({ insert: async (row: any) => { db.inserts.push(row); return { error: db.insertError } }, delete: () => ({ lt: async () => ({}) }) }) }),
}))

describe('classifyRun', () => {
  it('ok', () => expect(classifyRun(200, { ok: true, created: 3 })).toEqual({ status: 'ok', error: null }))
  it('HTTP de erro vira error com a mensagem da rota', () =>
    expect(classifyRun(502, { ok: false, error: 'Falha ao ler mural_events' })).toEqual({ status: 'error', error: 'Falha ao ler mural_events' }))
  it('ok:false mesmo com HTTP 200 é erro', () => expect(classifyRun(200, { ok: false, error: 'x' }).status).toBe('error'))
  it('resposta sem JSON em 500 é erro', () => expect(classifyRun(500, null)).toEqual({ status: 'error', error: 'HTTP 500' }))
  it('push com falha é aviso, mesmo com ok:true', () => expect(classifyRun(200, { ok: true, push: ['baixo: 410'] }).status).toBe('warning'))
  it('push "ok" (texto) não é aviso', () => expect(classifyRun(200, { ok: true, push: 'ok' }).status).toBe('ok'))
  it('WhatsApp sem confirmação é aviso', () => expect(classifyRun(200, { ok: true, callmebot_ok: false }).status).toBe('warning'))
  it('linhas de membros não gravadas é aviso', () => expect(classifyRun(200, { ok: true, skipped_error: 2 }).status).toBe('warning'))
  it('inserts de eventos que falharam é aviso', () => expect(classifyRun(200, { ok: true, failed: 1 }).status).toBe('warning'))
})

describe('safeSummary (sem dados pessoais)', () => {
  it('guarda contadores e descarta o resto', () => {
    const s = safeSummary({ ok: true, inserted: 1, updated: 2, skipped_reasons: ['linha 3: Ana Souza sem e-mail'], nullHourEvents: [{ name: 'Culto', date: '2026-12-20' }], callmebot: '<html>telefone 5514...</html>' })
    expect(s).toEqual({ ok: true, inserted: 1, updated: 2 })
  })
  it('mapa de contadores é permitido', () => expect(safeSummary({ alertas: { baixo: 2, vencendo: 0 } })).toEqual({ alertas: { baixo: 2, vencendo: 0 } }))
  it('corpo vazio ou inválido', () => { expect(safeSummary(null)).toBeNull(); expect(safeSummary({ nada: 1 })).toBeNull() })
})

describe('situacao', () => {
  const agora = new Date('2026-12-16T12:00:00Z')
  const h = (n: number) => new Date(agora.getTime() - n * 3600000).toISOString()
  it('nunca rodou', () => expect(situacao(null, agora)).toBe('nunca'))
  it('rodou há pouco com sucesso', () => expect(situacao({ job: 'x', status: 'ok', started_at: h(5) }, agora)).toBe('ok'))
  it('aviso recente continua aviso', () => expect(situacao({ job: 'x', status: 'warning', started_at: h(5) }, agora)).toBe('warning'))
  it('erro vence o atraso', () => expect(situacao({ job: 'x', status: 'error', started_at: h(60) }, agora)).toBe('error'))
  it('passou de 26 h sem rodar é atrasado', () => expect(situacao({ job: 'x', status: 'ok', started_at: h(ATRASO_HORAS + 1) }, agora)).toBe('atrasado'))
  it('exatamente no limite ainda não é atraso', () => expect(situacao({ job: 'x', status: 'ok', started_at: h(ATRASO_HORAS) }, agora)).toBe('ok'))
})

describe('withCronLog (gravação em cron_runs)', () => {
  beforeEach(() => { db.inserts.length = 0; db.insertError = null; process.env.NEXT_PUBLIC_SUPABASE_URL = 'http://x'; process.env.SUPABASE_SERVICE_ROLE_KEY = 'x' })
  afterEach(() => vi.restoreAllMocks())

  const botao = () => new Request('http://x/api', { method: 'POST', headers: { cookie: 'sb=1' } })
  const cron = () => new Request('http://x/api', { method: 'POST', headers: { Authorization: 'Bearer s' } })

  it('execução manual (botão, com cookie) grava trigger=manual', async () => {
    const res = await withCronLog('members-sync', botao(), async () => Response.json({ ok: true, inserted: 2 }))
    expect(res.status).toBe(200)
    expect(db.inserts).toHaveLength(1)
    expect(db.inserts[0]).toMatchObject({ job: 'members-sync', trigger: 'manual', status: 'ok', http_status: 200, summary: { ok: true, inserted: 2 } })
  })
  it('execução do cron (Authorization) grava trigger=cron', async () => {
    await withCronLog('stock-alert', cron(), async () => Response.json({ ok: true, callmebot_ok: false }))
    expect(db.inserts[0]).toMatchObject({ trigger: 'cron', status: 'warning' })
  })
  it('falha da rota grava error e a resposta segue igual', async () => {
    const res = await withCronLog('events-sync', cron(), async () => Response.json({ ok: false, error: 'x' }, { status: 502 }))
    expect(res.status).toBe(502)
    expect(db.inserts[0]).toMatchObject({ status: 'error', http_status: 502, error: 'x' })
  })
  it('exceção na rota é registrada e relançada', async () => {
    await expect(withCronLog('events-sync', cron(), async () => { throw new Error('boom') })).rejects.toThrow('boom')
    expect(db.inserts[0]).toMatchObject({ status: 'error', error: 'boom' })
  })
  it('se o insert falhar (ex.: sem permissão), a resposta da rota não é afetada e o erro vai para o log', async () => {
    db.insertError = { message: 'permission denied for table cron_runs' }
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    const res = await withCronLog('members-sync', botao(), async () => Response.json({ ok: true }))
    expect(res.status).toBe(200)
    expect(log).toHaveBeenCalledWith(expect.stringContaining('[cron-log]'), expect.stringContaining('permission denied'))
  })
})

describe('sync de eventos: novos contadores', () => {
  it('remoção bloqueada por segurança é aviso com o motivo', () =>
    expect(classifyRun(200, { ok: true, removalBlocked: true, removalBlockedReason: '8 de 10 eventos sumiram de uma vez: nada foi removido' }))
      .toEqual({ status: 'warning', error: '8 de 10 eventos sumiram de uma vez: nada foi removido' }))
  it('remoções normais não são aviso', () => expect(classifyRun(200, { ok: true, removed: 1, removalBlocked: false }).status).toBe('ok'))
  it('contadores entram no resumo; o motivo (texto livre) não', () =>
    expect(safeSummary({ ok: true, removed: 1, deactivated: 0, updated: 2, linked: 5, removalBlocked: false, removalBlockedReason: 'x'.repeat(10) }))
      .toEqual({ ok: true, removed: 1, deactivated: 0, updated: 2, linked: 5, removalBlocked: false }))
})
