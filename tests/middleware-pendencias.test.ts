import { describe, it, expect, vi } from 'vitest'
import { NextRequest } from 'next/server'

// O middleware lê o papel das claims do JWT; aqui o Supabase é simulado e a claim varia por teste.
let claims: Record<string, unknown> = {}
vi.mock('@supabase/ssr', () => ({
  createServerClient: () => ({
    auth: {
      getUser: async () => ({ data: { user: { id: 'u1' } } }),
      getSession: async () => ({ data: { session: { access_token: 'h.' + btoa(JSON.stringify(claims)) + '.s' } } }),
    },
  }),
}))

import { middleware } from '@/middleware'

async function ir(path: string, role: string | null, extra: Record<string, unknown> = {}) {
  claims = { is_active: true, church_id: 'c1', ...(role ? { user_role: role } : {}), ...extra }
  const res = await middleware(new NextRequest('http://localhost' + path))
  return { status: res.status, location: res.headers.get('location') }
}

describe('middleware: /pendencias', () => {
  it('viewer é redirecionado para /sem-permissao', async () => {
    const r = await ir('/pendencias', 'viewer')
    expect(r.status).toBe(307)
    expect(new URL(r.location!).pathname).toBe('/sem-permissao')
  })
  it('sem papel na claim conta como viewer', async () => {
    const r = await ir('/pendencias', null)
    expect(new URL(r.location!).pathname).toBe('/sem-permissao')
  })
  it('operator, admin e super_admin passam', async () => {
    for (const role of ['operator', 'admin', 'super_admin']) {
      const r = await ir('/pendencias', role)
      expect(r.location, role).toBeNull()
    }
  })
  it('perfil inativo ou sem igreja vai para aguardando-aprovacao, como nas outras telas', async () => {
    const r = await ir('/pendencias', 'admin', { is_active: false })
    expect(new URL(r.location!).pathname).toBe('/aguardando-aprovacao')
  })
  it('não muda as outras telas: viewer ainda abre /estoque; operator ainda não abre /membros', async () => {
    expect((await ir('/estoque', 'viewer')).location).toBeNull()
    expect(new URL((await ir('/membros', 'operator')).location!).pathname).toBe('/sem-permissao')
  })
})

import { config } from '@/middleware'
describe('middleware: matcher', () => {
  it('inclui /pendencias (sem isso o guard não roda)', () => {
    expect(config.matcher).toContain('/pendencias')
  })
})
