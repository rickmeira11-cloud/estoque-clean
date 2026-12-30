// Cliente Supabase falso para testes de tela: nenhuma rede, nenhum dado real.
// Cada `from(...)` vira uma "chamada" registrada (tabela, select e filtros encadeados); o teste decide o que devolver.
// O encadeamento aceita qualquer método (eq, not, gte, order, range...) e termina em `await`, como o cliente real.

export type FakeCall = {
  table: string
  select: string
  selectOpts?: { count?: string; head?: boolean }
  ops: [string, ...unknown[]][]
}
export type FakeResult = { data?: unknown; count?: number | null; error?: { message: string } | null }

export function createFakeSupabase(resolve: (call: FakeCall) => FakeResult) {
  const calls: FakeCall[] = []
  const client = {
    from(table: string) {
      const call: FakeCall = { table, select: '', ops: [] }
      calls.push(call)
      const chain: unknown = new Proxy({}, {
        get(_t, prop) {
          if (typeof prop === 'symbol') return undefined
          if (prop === 'then') {
            return (ok: (v: unknown) => unknown, fail?: (e: unknown) => unknown) =>
              Promise.resolve()
                .then((): Record<string, unknown> => ({ data: null, count: null, error: null, ...resolve(call) }))
                .then(ok, fail)
          }
          return (...args: unknown[]) => {
            if (prop === 'select') { call.select = String(args[0] ?? ''); call.selectOpts = args[1] as FakeCall['selectOpts'] }
            else call.ops.push([prop, ...args])
            return chain
          }
        },
      })
      return chain
    },
  }
  return { client, calls }
}

/** Valor do primeiro filtro com este nome (ex.: opArg(call, 'gte', 'created_at') → o limite usado). */
export function opArgs(call: FakeCall, name: string): unknown[][] {
  return call.ops.filter(o => o[0] === name).map(o => o.slice(1))
}
