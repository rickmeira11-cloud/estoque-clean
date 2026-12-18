import { describe, it, expect } from 'vitest'
import { bensVencidos, linhasCulto, nomesDosItens, nomesPtBr } from '@/lib/pendencias-dashboard'
import type { PendenciaItem } from '@/lib/pendencias'

const item = (titulo: string, extra: Partial<PendenciaItem> = {}): PendenciaItem =>
  ({ tipo: 'min_sem_lider', grupo: 'igreja', faixa: 'sem_prazo', titulo, detalhe: null, data: null, ref_id: null, ...extra })

describe('mapeamento dos itens para o Dashboard', () => {
  it('nomesDosItens mantém a ordem da função', () => {
    expect(nomesDosItens([item('Louvor'), item('Mídia'), item('Células')])).toEqual(['Louvor', 'Mídia', 'Células'])
  })
  it('lista vazia dá lista vazia', () => {
    expect(nomesDosItens([])).toEqual([])
    expect(nomesPtBr([])).toEqual([])
  })
  it('nomesPtBr ordena em pt-BR (acentos junto da letra base, sem diferenciar maiúsculas)', () => {
    const r = nomesPtBr([item('Zélia'), item('álvaro'), item('Ana'), item('Éder'), item('Bruno')])
    expect(r).toEqual(['álvaro', 'Ana', 'Bruno', 'Éder', 'Zélia'])
  })
  it('nomesPtBr mantém homônimos e não altera a lista original', () => {
    const itens = [item('Maria'), item('João'), item('Maria')]
    expect(nomesPtBr(itens)).toEqual(['João', 'Maria', 'Maria'])
    expect(itens.map(i => i.titulo)).toEqual(['Maria', 'João', 'Maria'])
  })
})

describe('linhasCulto (cultos sem presença)', () => {
  const culto = (titulo: string, data: string | null) => item(titulo, { tipo: 'culto_sem_presenca', faixa: 'vencido', data })
  it('formata "DD/MM · nome", do mais recente para o mais antigo', () => {
    const r = linhasCulto([culto('Culto de domingo', '2026-12-06'), culto('Culto de domingo', '2026-12-13'), culto('Culto de quarta', '2026-12-09')])
    expect(r).toEqual(['13/12 · Culto de domingo', '09/12 · Culto de quarta', '06/12 · Culto de domingo'])
  })
  it('mesmo dia: desempata pelo nome em pt-BR', () => {
    expect(linhasCulto([culto('Culto B', '2026-12-13'), culto('Culto A', '2026-12-13')])).toEqual(['13/12 · Culto A', '13/12 · Culto B'])
  })
  it('sem data não quebra', () => {
    expect(linhasCulto([culto('Culto X', null)])).toEqual(['--/-- · Culto X'])
    expect(linhasCulto([])).toEqual([])
  })
})

describe('bensVencidos (lista "Bens com pendência vencida")', () => {
  const agora = new Date(2026, 11, 18, 9, 0)
  const bem = (tipo: string, titulo: string, faixa: PendenciaItem['faixa'], data: string | null) =>
    item(titulo, { tipo, grupo: 'patrimonio', faixa, data })
  it('une manutenção e devolução vencidas, do mais atrasado ao menos, com nome pt-BR como desempate', () => {
    const r = bensVencidos([
      bem('pat_manutencao', 'Projetor', 'vencido', '2026-12-10'),
      bem('pat_devolucao', 'Caixa de som', 'vencido', '2026-12-16'),
      bem('pat_devolucao', 'Álbum', 'vencido', '2026-12-10'),
    ], agora)
    expect(r).toEqual([
      { bem: 'Álbum', motivo: 'devolucao', dias: 8 },
      { bem: 'Projetor', motivo: 'manutencao', dias: 8 },
      { bem: 'Caixa de som', motivo: 'devolucao', dias: 2 },
    ])
  })
  it('só a faixa vencido entra (hoje e próximos 7 dias ficam de fora)', () => {
    const r = bensVencidos([
      bem('pat_manutencao', 'A', 'hoje', '2026-12-18'),
      bem('pat_manutencao', 'B', 'prox7', '2026-12-22'),
      bem('pat_devolucao', 'C', 'vencido', '2026-12-17'),
    ], agora)
    expect(r.map(x => x.bem)).toEqual(['C'])
  })
  it('ignora outros tipos de patrimônio', () => {
    expect(bensVencidos([bem('pat_proposta', 'X', 'vencido', '2026-12-01'), bem('pat_sem_nf', 'Y', 'vencido', null)], agora)).toEqual([])
  })
  it('dias contados pelo dia local: vencido ontem = 1 dia, mesmo à meia-noite', () => {
    const r = bensVencidos([bem('pat_devolucao', 'Z', 'vencido', '2026-12-17')], new Date(2026, 11, 18, 0, 5))
    expect(r[0].dias).toBe(1)
  })
  it('sem data ou sem título não quebra e nunca mostra 0 dias', () => {
    const r = bensVencidos([bem('pat_manutencao', '', 'vencido', null)], agora)
    expect(r).toEqual([{ bem: '(sem nome)', motivo: 'manutencao', dias: 1 }])
    expect(bensVencidos([], agora)).toEqual([])
  })
})
