import { describe, it, expect } from 'vitest'
import { statusIntegracao, tempoAtras } from '@/lib/integracoes'

const agora = new Date('2026-12-16T12:00:00Z')
const run = (status: any, iso: string) => ({ job: 'events-sync', status, started_at: iso })
describe('integracoes', () => {
  it('ok recente', () => {
    const s = statusIntegracao(run('ok', '2026-12-16T07:15:00Z'), agora)
    expect(s.ok).toBe(true); expect(s.detalhe).toContain('há 4 horas')
  })
  it('falha, aviso, atraso e sem registro não ficam ok', () => {
    expect(statusIntegracao(run('error', '2026-12-16T07:15:00Z'), agora).titulo).toBe('Não sincronizou')
    expect(statusIntegracao(run('warning', '2026-12-16T07:15:00Z'), agora).ok).toBe(false)
    expect(statusIntegracao(run('ok', '2026-12-14T07:15:00Z'), agora).titulo).toBe('Sem atualizar')
    expect(statusIntegracao(null, agora).titulo).toBe('Sem registro ainda')
  })
  it('não expõe mensagem de erro nem contadores', () => {
    const s = statusIntegracao({ ...run('error', '2026-12-16T07:15:00Z'), error: 'x@y.com' } as any, agora)
    expect(JSON.stringify(s)).not.toContain('x@y.com')
  })
  it('tempoAtras', () => { expect(tempoAtras('2026-12-16T11:40:00Z', agora)).toBe('há menos de 1 hora'); expect(tempoAtras('2026-12-13T12:00:00Z', agora)).toBe('há 3 dias') })
})
