import { describe, it, expect, vi } from 'vitest'

vi.mock('@supabase/ssr', () => ({ createServerClient: () => ({ auth: {} }) }))

import { config } from '@/middleware'

// O matcher do middleware e uma lista de rotas protegidas. A area publica de relatorios (link secreto) tem de ficar de fora,
// senao seria redirecionada para o login; e as telas privadas tem de continuar dentro.
function protegida(caminho: string): boolean {
  return config.matcher.some(m => {
    const base = m.replace('/:path*', '')
    return caminho === base || (m.endsWith('/:path*') && caminho.startsWith(base + '/'))
  })
}

describe('middleware: area publica de relatorios', () => {
  it.each(['/p', '/p/qualquer', '/api/p/dados', '/api/p'])('%s fica fora do matcher (sem login)', (c) => {
    expect(protegida(c)).toBe(false)
  })
  it.each(['/dashboard', '/relatorios', '/estoque', '/patrimonio', '/admin/relatorios-publicos', '/admin'])('%s continua protegida', (c) => {
    expect(protegida(c)).toBe(true)
  })
})
