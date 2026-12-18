import { describe, it, expect } from 'vitest'
import { nomesDosItens, nomesPtBr } from '@/lib/pendencias-dashboard'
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
