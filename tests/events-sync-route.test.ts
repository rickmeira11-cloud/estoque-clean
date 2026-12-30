import { describe, it, expect, beforeEach, vi } from 'vitest'

// Rota real de /api/events/sync com os dois bancos (calendário e app) simulados em memória.
const world = vi.hoisted(() => ({ calendar: [] as any[], tables: {} as Record<string, any[]>, calendarError: null as null | { message: string }, nextId: 1, files: {} as Record<string, string[]>, storageRemoveError: null as null | string, removedFiles: [] as string[] }))

function builder(rows: any[], tableName: string, isCalendar: boolean) {
  let filters: ((r: any) => boolean)[] = []
  let op: 'select' | 'insert' | 'update' | 'delete' = 'select'
  let patch: any = null, inserted: any = null, wantSingle = false, cols: string | null = null
  const q: any = {
    select(c?: string) { if (op === 'select') cols = c ?? null; return q },
    insert(r: any) { op = 'insert'; inserted = r; return q },
    update(p: any) { op = 'update'; patch = p; return q },
    delete() { op = 'delete'; return q },
    eq(k: string, v: any) { filters.push(r => r[k] === v); return q },
    gte(k: string, v: any) { filters.push(r => r[k] >= v); return q },
    gt(k: string, v: any) { filters.push(r => r[k] > v); return q },
    in(k: string, vs: any[]) { filters.push(r => vs.includes(r[k])); return q },
    single() { wantSingle = true; return q },
    then(res: any, rej: any) {
      let out: any
      if (isCalendar && world.calendarError) out = { data: null, error: world.calendarError }
      else if (op === 'insert') { const row = { id: 'new-' + world.nextId++, ...inserted }; rows.push(row); out = { data: wantSingle ? { id: row.id } : [row], error: null } }
      else if (op === 'update') { rows.filter(r => filters.every(f => f(r))).forEach(r => Object.assign(r, patch)); out = { data: null, error: null } }
      else if (op === 'delete') { for (let i = rows.length - 1; i >= 0; i--) if (filters.every(f => f(rows[i]))) rows.splice(i, 1); out = { data: null, error: null } }
      else out = { data: rows.filter(r => filters.every(f => f(r))).map(r => ({ ...r })), error: null }
      return Promise.resolve(out).then(res, rej)
    },
  }
  return q
}

vi.mock('@supabase/supabase-js', () => ({
  createClient: (url: string) => ({
    storage: { from: () => ({
      list: async (folder: string): Promise<Record<string, unknown>> => ({ data: (world.files[folder] || []).map(n => ({ name: n, id: 'f-' + n })), error: null }),
      remove: async (paths: string[]): Promise<Record<string, unknown>> => world.storageRemoveError ? { data: null, error: { message: world.storageRemoveError } } : (world.removedFiles.push(...paths), { data: paths.map(p => ({ name: p })), error: null }),
    }) },
    from: (t: string) => {
      if (url === 'http://calendar') return builder(world.calendar, t, true)
      world.tables[t] ??= []
      return builder(world.tables[t], t, false)
    },
  }),
}))
vi.mock('@/lib/api-auth', () => ({ requireAdmin: async (): Promise<{ userId: string | null }> => ({ userId: null }) }))
vi.mock('@/lib/cron-log', () => ({ withCronLog: async (_j: string, _r: Request, h: () => Promise<Response>) => h() }))
vi.mock('@/lib/datas', () => ({ todayInSaoPaulo: () => '2026-12-16' }))

process.env.CALENDAR_SUPABASE_URL = 'http://calendar'
process.env.CALENDAR_SUPABASE_SERVICE_ROLE_KEY = 'k'
process.env.NEXT_PUBLIC_SUPABASE_URL = 'http://app'
process.env.SUPABASE_SERVICE_ROLE_KEY = 'k'

const CH = '8db14705-9da8-4844-8b01-a73845297831'
const mural = (id: string, text: string, day: number, extra: any = {}) => ({ id, year: 2026, month: 12, day, text, category: 'culto', hour: '10h', location: null, ...extra })
const evento = (id: string, name: string, date: string, extra: any = {}) => ({ id, church_id: CH, name, event_date: date, event_time: '10:00:00', description: null, mural_event_id: null, is_active: true, ...extra })

async function rodar() {
  const { POST } = await import('@/app/api/events/sync/route')
  const res = await POST(new Request('http://x/api/events/sync', { method: 'POST', headers: { Authorization: 'Bearer s' } }))
  return res.json()
}
const eventos = () => world.tables.events

beforeEach(() => {
  world.calendar = []; world.calendarError = null; world.nextId = 1; world.files = {}; world.storageRemoveError = null; world.removedFiles = []
  world.tables = { events: [], event_types: [{ id: 't-culto', church_id: CH, name: 'Culto' }], event_field_values: [], event_field_members: [], event_attachments: [], stock_movements: [], audit_log: [] }
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

describe('/api/events/sync — evento do app acompanha o calendário', () => {
  it('evento novo do calendário é criado já vinculado', async () => {
    world.calendar = [mural('m1', 'Culto', 20)]
    const r = await rodar()
    expect(r).toMatchObject({ ok: true, created: 1, removed: 0 })
    expect(eventos()[0]).toMatchObject({ name: 'Culto', event_date: '2026-12-20', mural_event_id: 'm1' })
  })

  it('REMOVIDO do calendário e sem dados: é excluído do sistema', async () => {
    world.calendar = [mural('m1', 'Culto', 20), mural('m2', 'Culto', 27), mural('m3', 'Culto', 28)]
    world.tables.events = [
      evento('e1', 'Culto', '2026-12-20', { mural_event_id: 'm1' }),
      evento('e2', 'Culto', '2026-12-27', { mural_event_id: 'm2' }),
      evento('e3', 'Culto', '2026-12-28', { mural_event_id: 'gone' }), // sumiu do calendário
    ]
    const r = await rodar()
    expect(r).toMatchObject({ ok: true, removed: 1, deactivated: 0, removalBlocked: false })
    expect(eventos().map(e => e.id).sort()).toEqual(['e1', 'e2'])
    expect(world.tables.audit_log[0]).toMatchObject({ action: 'event_removed_from_calendar', entity_id: 'e3' })
  })

  it('REMOVIDO e com arquivo solto na pasta: apaga o arquivo do storage ANTES do evento', async () => {
    world.calendar = [mural('m1', 'Culto', 20)]
    world.tables.events = [
      evento('e1', 'Culto', '2026-12-20', { mural_event_id: 'm1' }),
      evento('e3', 'Culto', '2026-12-28', { mural_event_id: 'gone' }),
    ]
    world.files[CH + '/e3'] = ['ata.pdf']
    const r = await rodar()
    expect(r).toMatchObject({ removed: 1, failed: 0 })
    expect(world.removedFiles).toEqual([CH + '/e3/ata.pdf'])
    expect(eventos().map(e => e.id)).toEqual(['e1'])
  })

  it('REMOVIDO mas o storage falha: o evento NAO e apagado', async () => {
    world.calendar = [mural('m1', 'Culto', 20)]
    world.tables.events = [
      evento('e1', 'Culto', '2026-12-20', { mural_event_id: 'm1' }),
      evento('e3', 'Culto', '2026-12-28', { mural_event_id: 'gone' }),
    ]
    world.files[CH + '/e3'] = ['ata.pdf']
    world.storageRemoveError = 'storage fora do ar'
    const r = await rodar()
    expect(r).toMatchObject({ removed: 0, failed: 1 })
    expect(eventos().map(e => e.id).sort()).toEqual(['e1', 'e3'])
  })

  it('removido do calendário mas COM dados: é desativado, não apagado', async () => {
    world.calendar = [mural('m1', 'Culto', 20), mural('m2', 'Culto', 27), mural('m3', 'Culto', 29)]
    world.tables.events = [
      evento('e1', 'Culto', '2026-12-20', { mural_event_id: 'm1' }),
      evento('e2', 'Culto', '2026-12-27', { mural_event_id: 'm2' }),
      evento('e3', 'Culto', '2026-12-29', { mural_event_id: 'm3' }),
      evento('e4', 'Culto', '2026-12-30', { mural_event_id: 'gone' }),
    ]
    world.tables.event_field_values = [{ event_id: 'e4', value: '120' }]
    const r = await rodar()
    expect(r).toMatchObject({ removed: 0, deactivated: 1 })
    expect(eventos().find(e => e.id === 'e4')).toMatchObject({ is_active: false })
    expect(world.tables.event_field_values).toHaveLength(1) // dados preservados
  })

  it('evento criado no app (sem vínculo) NUNCA é removido', async () => {
    world.calendar = [mural('m1', 'Culto', 20)]
    world.tables.events = [evento('e1', 'Culto', '2026-12-20', { mural_event_id: 'm1' }), evento('manual', 'Reunião interna', '2026-12-22')]
    await rodar()
    expect(eventos().map(e => e.id)).toContain('manual')
  })

  it('mudou a data no calendário: atualiza o mesmo evento, sem duplicar', async () => {
    world.calendar = [mural('m1', 'Culto', 27)]
    world.tables.events = [evento('e1', 'Culto', '2026-12-20', { mural_event_id: 'm1' })]
    const r = await rodar()
    expect(r).toMatchObject({ updated: 1, created: 0 })
    expect(eventos()).toHaveLength(1)
    expect(eventos()[0]).toMatchObject({ id: 'e1', event_date: '2026-12-27' })
  })

  it('mudou no calendário, mas o evento já tem dados: não reescreve', async () => {
    world.calendar = [mural('m1', 'Culto', 27)]
    world.tables.events = [evento('e1', 'Culto', '2026-12-20', { mural_event_id: 'm1' })]
    world.tables.event_field_values = [{ event_id: 'e1' }]
    const r = await rodar()
    expect(r).toMatchObject({ updated: 0, updateSkippedWithData: 1 })
    expect(eventos()[0].event_date).toBe('2026-12-20')
  })

  it('evento antigo sem vínculo, igual ao do calendário: ganha o vínculo, sem duplicar', async () => {
    world.calendar = [mural('m1', 'Culto', 20)]
    world.tables.events = [evento('e1', 'Culto', '2026-12-20')]
    const r = await rodar()
    expect(r).toMatchObject({ linked: 1, created: 0 })
    expect(eventos()).toHaveLength(1)
    expect(eventos()[0].mural_event_id).toBe('m1')
  })

  it('o evento recém-vinculado só pode ser removido numa execução futura (nunca na mesma)', async () => {
    world.calendar = [mural('m1', 'Culto', 20)]
    world.tables.events = [evento('e1', 'Culto', '2026-12-20')]
    const r = await rodar()
    expect(r.removed).toBe(0)
  })

  it('calendário fora do ar: nada é removido e a rota falha', async () => {
    world.tables.events = [evento('e1', 'Culto', '2026-12-20', { mural_event_id: 'm1' })]
    world.calendarError = { message: 'timeout' }
    const r = await rodar()
    expect(r.ok).toBe(false)
    expect(eventos()).toHaveLength(1)
  })

  it('calendário vazio: bloqueia a remoção e avisa', async () => {
    world.calendar = []
    world.tables.events = [evento('e1', 'Culto', '2026-12-20', { mural_event_id: 'm1' }), evento('e2', 'Culto', '2026-12-27', { mural_event_id: 'm2' })]
    const r = await rodar()
    expect(r).toMatchObject({ ok: true, removed: 0, removalBlocked: true })
    expect(eventos()).toHaveLength(2)
  })

  it('remoção em massa é bloqueada', async () => {
    world.calendar = [mural('m0', 'Culto', 20)]
    world.tables.events = Array.from({ length: 10 }, (_, i) => evento('e' + i, 'Culto', `2026-12-${20 + i}`, { mural_event_id: 'm' + i }))
    const r = await rodar()
    expect(r).toMatchObject({ removed: 0, removalBlocked: true })
    expect(eventos()).toHaveLength(10)
  })

  it('eventos passados nunca são removidos', async () => {
    world.calendar = [mural('m9', 'Culto', 20)]
    world.tables.events = [evento('velho', 'Culto', '2026-11-01', { mural_event_id: 'gone' }), evento('e9', 'Culto', '2026-12-20', { mural_event_id: 'm9' })]
    const r = await rodar()
    expect(r.removed).toBe(0)
    expect(eventos().map(e => e.id)).toContain('velho')
  })
})

describe('/api/events/sync — dois cultos no mesmo dia (10h e 18h)', () => {
  const duplo = (id: string, day: number, hour: string) => mural(id, 'Culto', day, { hour })

  it('os dois cultos do calendário são criados, cada um com o seu vínculo', async () => {
    world.calendar = [duplo('m10', 20, '10h'), duplo('m18', 20, '18h')]
    const r = await rodar()
    expect(r).toMatchObject({ created: 2, skippedDuplicate: 0 })
    expect(eventos().map(e => [e.event_time, e.mural_event_id]).sort()).toEqual([['10:00:00', 'm10'], ['18:00:00', 'm18']])
  })

  it('eventos antigos sem vínculo: cada um casa com a sua linha (por hora)', async () => {
    world.calendar = [duplo('m10', 20, '10h'), duplo('m18', 20, '18h')]
    world.tables.events = [evento('a10', 'Culto', '2026-12-20', { event_time: '10:00:00' }), evento('a18', 'Culto', '2026-12-20', { event_time: '18:00:00' })]
    const r = await rodar()
    expect(r).toMatchObject({ linked: 2, created: 0 })
    expect(eventos().find(e => e.id === 'a10')!.mural_event_id).toBe('m10')
    expect(eventos().find(e => e.id === 'a18')!.mural_event_id).toBe('m18')
  })

  it('removido só o culto das 18h: sai o das 18h e fica o das 10h', async () => {
    world.calendar = [duplo('m10', 20, '10h'), duplo('x1', 27, '10h'), duplo('x2', 27, '18h'), duplo('x3', 28, '10h')]
    world.tables.events = [
      evento('a10', 'Culto', '2026-12-20', { event_time: '10:00:00', mural_event_id: 'm10' }),
      evento('a18', 'Culto', '2026-12-20', { event_time: '18:00:00', mural_event_id: 'm18' }), // m18 sumiu do calendário
      evento('b10', 'Culto', '2026-12-27', { event_time: '10:00:00', mural_event_id: 'x1' }),
      evento('b18', 'Culto', '2026-12-27', { event_time: '18:00:00', mural_event_id: 'x2' }),
      evento('c10', 'Culto', '2026-12-28', { event_time: '10:00:00', mural_event_id: 'x3' }),
    ]
    const r = await rodar()
    expect(r).toMatchObject({ removed: 1, removalBlocked: false })
    expect(eventos().map(e => e.id).sort()).toEqual(['a10', 'b10', 'b18', 'c10'])
  })

  it('linha duplicada de verdade no calendário (mesma hora) não cria evento repetido', async () => {
    world.calendar = [duplo('m1', 20, '10h'), duplo('m2', 20, '10h')]
    const r = await rodar()
    expect(r.created).toBe(1)
    expect(eventos()).toHaveLength(1)
  })
})
