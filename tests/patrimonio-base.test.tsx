// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { act, renderHook, waitFor } from '@testing-library/react'
import { createFakeSupabase } from './helpers/supabase-fake'

const h = vi.hoisted(() => ({ client: null as unknown }))
vi.mock('@/lib/supabase/client', () => ({ createClient: () => h.client }))

import { usePatrimonioBase } from '@/hooks/patrimonio/usePatrimonioBase'

describe('usePatrimonioBase — estado de carregamento', () => {
  it('"loading" vale só na primeira leitura; recarregar não volta a mostrar "Carregando..."', async () => {
    h.client = createFakeSupabase(() => ({ data: [] })).client
    const renders: boolean[] = []
    const { result } = renderHook(() => { const r = usePatrimonioBase('church-1'); renders.push(r.loading); return r })
    expect(result.current.loading).toBe(true)
    await waitFor(() => expect(result.current.loading).toBe(false))

    renders.length = 0
    // ato síncrono: a renderização do início da releitura é confirmada antes de as respostas chegarem
    let leitura: Promise<unknown> = Promise.resolve()
    act(() => { leitura = result.current.recarregar() })
    expect(renders.every(l => l === false)).toBe(true)
    await act(async () => { await leitura })
    expect(renders.every(l => l === false)).toBe(true)
  })

  it('sem igreja não lê nada e continua carregando', () => {
    const fake = createFakeSupabase(() => ({ data: [] }))
    h.client = fake.client
    const { result } = renderHook(() => usePatrimonioBase(undefined))
    expect(result.current.loading).toBe(true)
    expect(fake.calls).toEqual([])
  })
})
