import { describe, it, expect } from 'vitest'
import { classifyRun, safeSummary, situacao, ATRASO_HORAS } from '@/lib/cron-log'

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
