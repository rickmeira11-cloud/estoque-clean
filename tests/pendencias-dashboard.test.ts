import { describe, it, expect } from 'vitest'
import { linhasCulto, nomesDosItens, nomesPtBr } from '@/lib/pendencias-dashboard'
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
