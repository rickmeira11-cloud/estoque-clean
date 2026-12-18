import { describe, it, expect } from 'vitest'
import { TIPOS, GRUPOS, FAIXAS, AVISO_GRUPO, contarMenu, montarGrupos, agruparPorFaixa, papelVePendencias, type ResumoRow, type PendenciaItem } from '@/lib/pendencias'
import { NAV_EXTRA } from '@/lib/nav'

const row = (tipo: string, grupo: string, v = 0, h = 0, p = 0, s = 0): ResumoRow =>
  ({ tipo, grupo, qtd_vencido: v, qtd_hoje: h, qtd_7d: p, qtd_sem_prazo: s, qtd: v + h + p + s })

describe('contarMenu', () => {
  it('soma só Vencido e Hoje', () => {
    expect(contarMenu([row('estoque_zerado', 'estoque', 2, 1, 5, 9), row('validade', 'estoque', 1, 0, 3, 4)])).toBe(4)
  })
  it('vazio, nulo e sem pendência dão 0', () => {
    expect(contarMenu([])).toBe(0)
    expect(contarMenu(null)).toBe(0)
    expect(contarMenu([row('estoque_baixo', 'estoque', 0, 0, 3, 7)])).toBe(0)
  })
})

describe('montarGrupos', () => {
  it('mostra só os grupos que a função devolveu, na ordem fixa', () => {
    const g = montarGrupos([row('pat_proposta', 'patrimonio', 0, 0, 0, 2), row('estoque_zerado', 'estoque', 1)])
    expect(g.map(x => x.id)).toEqual(['estoque', 'patrimonio'])
  })
  it('operator: sem Igreja, Sistema e Acessos', () => {
    const g = montarGrupos([row('validade', 'estoque'), row('pat_manutencao', 'patrimonio')])
    expect(g.map(x => x.id)).not.toContain('igreja')
    expect(g.map(x => x.id)).not.toContain('sistema')
    expect(g.map(x => x.id)).not.toContain('acessos')
  })
  it('viewer (função devolve vazio): nenhum grupo', () => {
    expect(montarGrupos([])).toEqual([])
    expect(montarGrupos(null)).toEqual([])
  })
  it('ignora grupo ou tipo desconhecido', () => {
    expect(montarGrupos([row('x', 'estoque'), row('validade', 'outro')])).toEqual([])
  })
  it('soma as faixas do grupo', () => {
    const [g] = montarGrupos([row('estoque_zerado', 'estoque', 2, 0, 0, 0), row('validade', 'estoque', 1, 1, 2, 3)])
    expect([g.vencido, g.hoje, g.prox7, g.semPrazo, g.qtd]).toEqual([3, 1, 2, 3, 9])
  })
})

describe('agruparPorFaixa', () => {
  const it_ = (faixa: any, titulo: string): PendenciaItem => ({ tipo: 'validade', grupo: 'estoque', faixa, titulo, detalhe: null, data: null, ref_id: null })
  it('ordem Vencido, Hoje, Próximos 7 dias, Sem prazo; faixa vazia some', () => {
    const r = agruparPorFaixa([it_('sem_prazo', 'd'), it_('vencido', 'a'), it_('prox7', 'c'), it_('vencido', 'b')])
    expect(r.map(f => f.faixa)).toEqual(['vencido', 'prox7', 'sem_prazo'])
    expect(r[0].items.map(i => i.titulo)).toEqual(['a', 'b'])
    expect(FAIXAS.map(f => f.label)).toEqual(['Vencido', 'Hoje', 'Próximos 7 dias', 'Sem prazo'])
  })
})

describe('catálogo', () => {
  const tiposDoBanco = ['estoque_zerado','estoque_baixo','validade','estoque_parado','pat_manutencao','pat_devolucao','pat_proposta','pat_regularizar','min_sem_lider','grupo_sem_lider','membro_sem_vinculo','culto_sem_presenca','presenca_hoje','integracao','cadastro_pendente']
  it('todo tipo do banco tem rótulo e link interno', () => {
    expect(Object.keys(TIPOS).sort()).toEqual([...tiposDoBanco].sort())
    for (const t of Object.values(TIPOS)) expect(t.href.startsWith('/')).toBe(true)
  })
  it('Sistema e Acessos avisam que não são da igreja ativa', () => {
    expect(AVISO_GRUPO.sistema).toMatch(/globais/)
    expect(AVISO_GRUPO.acessos).toMatch(/nenhuma igreja/)
    expect(GRUPOS.map(g => g.id)).toEqual(['estoque', 'patrimonio', 'igreja', 'sistema', 'acessos'])
  })
  it('papelVePendencias bate com o guard: viewer não', () => {
    expect(papelVePendencias('admin')).toBe(true)
    expect(papelVePendencias('operator')).toBe(true)
    expect(papelVePendencias('viewer')).toBe(false)
    expect(papelVePendencias(undefined)).toBe(false)
  })
  it('menu: item Pendências no primeiro nível, acesso operator', () => {
    const i = NAV_EXTRA.find(x => x.href === '/pendencias')
    expect(i?.access).toBe('operator')
  })
})
