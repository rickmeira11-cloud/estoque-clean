import { describe, it, expect } from 'vitest'
import { FONTES, linhasDa, kpisDe, periodoDe, visaoValida, formatarNumero, OPCOES_PERIODO } from '@/lib/relatorio-publico/visoes'
import { RELATORIOS } from '@/lib/relatorio-publico/filtros'

describe('catalogo de visoes', () => {
  it('toda fonte do escopo da rota tem catalogo, e toda medida/dimensao e unica', () => {
    for (const r of RELATORIOS) {
      expect(FONTES[r], r).toBeDefined()
      expect(FONTES[r].dimensoes.length).toBeGreaterThan(0)
      for (const d of FONTES[r].dimensoes) {
        expect(new Set(d.medidas.map(m => m.key)).size).toBe(d.medidas.length)
        expect(d.padrao.length).toBeGreaterThan(0)
        expect(d.padrao.every(k => d.medidas.some(m => m.key === k))).toBe(true)
        expect(visaoValida({ fonte: r, dimensao: d.key, medidas: d.padrao, visual: d.visualPadrao })).toBe(true)
      }
    }
  })
  it('visaoValida recusa dimensao, medida ou formato fora do catalogo e visao sem medida', () => {
    expect(visaoValida({ fonte: 'estoque_saldo', dimensao: 'dia', medidas: ['unidades'], visual: 'barras' })).toBe(false)
    expect(visaoValida({ fonte: 'estoque_saldo', dimensao: 'deposito', medidas: ['entradas'], visual: 'barras' })).toBe(false)
    expect(visaoValida({ fonte: 'estoque_saldo', dimensao: 'deposito', medidas: [], visual: 'barras' })).toBe(false)
    expect(visaoValida({ fonte: 'estoque_saldo', dimensao: 'deposito', medidas: ['unidades'], visual: 'pizza' as never })).toBe(false)
  })
})

describe('linhasDa e kpisDe', () => {
  it('estoque_saldo por deposito e categoria', () => {
    const d = { totais: { produtos: 10, unidades: 120, criticos: 2, zerados: 1 }, por_deposito: [{ deposito: 'Cozinha', unidades: 80, produtos: 6 }], por_categoria: [{ categoria: 'Limpeza', unidades: 40, produtos: 4 }] }
    expect(linhasDa('estoque_saldo', 'deposito', d)).toEqual([{ nome: 'Cozinha', unidades: 80, produtos: 6 }])
    expect(linhasDa('estoque_saldo', 'categoria', d)[0].nome).toBe('Limpeza')
    expect(kpisDe('estoque_saldo', d).map(k => k.valor)).toEqual(['10', '120', '2', '1'])
  })
  it('movimentacoes: dia vira DD/MM, tipo ganha rotulo, KPIs somam o periodo', () => {
    const d = { por_dia: [{ dia: '2026-12-01', entradas: 3, saidas: 1 }, { dia: '2026-12-02', entradas: 2, saidas: 4 }], por_tipo: [{ tipo: 'in', quantidade: 5, movimentos: 2 }], por_deposito: [] as unknown[] }
    expect(linhasDa('estoque_movimentacoes', 'dia', d)[0]).toEqual({ nome: '01/12', entradas: 3, saidas: 1 })
    expect(linhasDa('estoque_movimentacoes', 'tipo', d)[0].nome).toBe('Entradas')
    expect(kpisDe('estoque_movimentacoes', d).map(k => k.valor)).toEqual(['5', '5'])
  })
  it('patrimonio: so quantidades, sem nenhum campo de valor', () => {
    const d = { totais: { registros: 7, unidades: 9 }, por_categoria: [{ categoria: 'Som', unidades: 5, registros: 4 }], por_situacao: [{ situacao: 'em_manutencao', unidades: 1, registros: 1, valor: 999 }] }
    const l = linhasDa('patrimonio_resumo', 'situacao', d)
    expect(l[0].nome).toBe('Em manutenção')
    expect(JSON.stringify(l)).not.toContain('999')
    expect(kpisDe('patrimonio_resumo', d).map(k => k.rotulo)).toEqual(['Bens cadastrados', 'Unidades'])
  })
  it('presenca: servindo ausente vira travessao no KPI e nulo na linha', () => {
    const d = { resumo: { cultos: 2, media_adultos: 50.4, media_criancas: 10, media_servindo: null as number | null }, cultos: [{ dia: '2026-12-06', turno: 'Manhã', adultos: 50, criancas: 10, total: 60, servindo: null as number | null }] }
    expect(kpisDe('presenca_cultos', d)[3].valor).toBe('—')
    expect(linhasDa('presenca_cultos', 'culto', d)[0]).toMatchObject({ nome: '06/12 Manhã', total: 60, servindo: null as number | null })
  })
  it('dado ausente, estranho ou dimensao desconhecida nao quebra', () => {
    for (const d of [undefined, null, 'x', 5, [], {}, { por_deposito: 'x' }, { por_deposito: [null, 5, { deposito: 7, unidades: 'a' }] as unknown[] }]) {
      expect(() => linhasDa('estoque_saldo', 'deposito', d)).not.toThrow()
      expect(() => kpisDe('estoque_saldo', d)).not.toThrow()
    }
    expect(linhasDa('estoque_saldo', 'deposito', { por_deposito: [{ deposito: 7, unidades: 'a' }] })).toEqual([{ nome: '—', unidades: 0, produtos: 0 }])
    expect(linhasDa('estoque_saldo', 'inexistente', {})).toEqual([])
  })
  it('formatarNumero usa pt-BR e travessao para nulo', () => {
    expect(formatarNumero(null)).toBe('—')
    expect(formatarNumero(1234.56)).toBe('1.234,6')
  })
})

describe('relatorios da Igreja', () => {
  it('membros: listas {nome, valor}, crescimento vira MM/AA e KPIs de totais', () => {
    const d = { totais: { ativos: 120, inativos: 8, sem_ministerio: 40, sem_grupo: 55 },
      por_faixa_etaria: [{ nome: '26-40', valor: 50 }, { nome: 'Outras faixas', valor: 9 }], por_bairro: [{ nome: 'Centro', valor: 30 }, { nome: 'Outros bairros', valor: 12 }],
      cobertura: [{ nome: 'Nenhum dos dois', valor: 20 }], comunicacao: [{ nome: 'Aceita', valor: 90 }], crescimento: [{ mes: '2026-11', novos: 3 }, { mes: '2026-12', novos: 5 }] }
    expect(linhasDa('igreja_membros', 'faixa', d)[1]).toEqual({ nome: 'Outras faixas', valor: 9 })
    expect(linhasDa('igreja_membros', 'bairro', d)[0]).toEqual({ nome: 'Centro', valor: 30 })
    expect(linhasDa('igreja_membros', 'cobertura', d)[0].nome).toBe('Nenhum dos dois')
    expect(linhasDa('igreja_membros', 'comunicacao', d)[0].valor).toBe(90)
    expect(linhasDa('igreja_membros', 'crescimento', d)).toEqual([{ nome: '11/26', novos: 3 }, { nome: '12/26', novos: 5 }])
    expect(kpisDe('igreja_membros', d).map(k => k.valor)).toEqual(['120', '8', '40', '55'])
  })
  it('ministerios, 2ou+ e eventos', () => {
    expect(linhasDa('igreja_ministerios', 'ministerio', { por_ministerio: [{ nome: 'Louvor', valor: 12 }] })).toEqual([{ nome: 'Louvor', valor: 12 }])
    expect(kpisDe('igreja_ministerios', { totais: { ativos: 6, sem_lider: 1, vazios: 0, membros_servindo: 40 } }).map(k => k.valor)).toEqual(['6', '1', '0', '40'])
    expect(linhasDa('igreja_grupos', 'grupo', { por_grupo: [{ nome: '2ou+ 1', valor: 7 }] })[0].nome).toBe('2ou+ 1')
    expect(kpisDe('igreja_grupos', { totais: { ativos: 9, membros_em_grupos: 60, sem_lider: 2, potencial_lideranca: 4 } }).map(k => k.valor)).toEqual(['9', '60', '2', '4'])
    expect(linhasDa('igreja_eventos', 'tipo', { por_tipo: [{ nome: 'Culto', valor: 4 }] })).toEqual([{ nome: 'Culto', valor: 4 }])
    expect(kpisDe('igreja_eventos', { totais: { eventos: 9, batizados: null } }).map(k => k.valor)).toEqual(['9', '—'])
    expect(kpisDe('igreja_eventos', { totais: { eventos: 9, batizados: 3 } })[1].valor).toBe('3')
  })
  it('dado ausente ou estranho nao quebra nenhuma area da Igreja', () => {
    for (const f of ['igreja_membros', 'igreja_ministerios', 'igreja_grupos', 'igreja_eventos'] as const) {
      for (const d of [undefined, null, 'x', [], {}, { totais: 'x', por_bairro: 5, crescimento: [null, 1] }]) {
        for (const dim of FONTES[f].dimensoes) expect(() => linhasDa(f, dim.key, d)).not.toThrow()
        expect(() => kpisDe(f, d)).not.toThrow()
      }
    }
  })
})

describe('periodoDe', () => {
  it('mes, ano e janelas moveis, sempre dentro de 366 dias', () => {
    expect(periodoDe('mes', '2026-12-30')).toEqual({ inicio: '2026-12-01', fim: '2026-12-30' })
    expect(periodoDe('ano', '2026-12-30')).toEqual({ inicio: '2026-01-01', fim: '2026-12-30' })
    expect(periodoDe('30', '2026-12-30')).toEqual({ inicio: '2026-12-01', fim: '2026-12-30' })
    expect(periodoDe('90', '2026-03-01')).toEqual({ inicio: '2025-12-02', fim: '2026-03-01' })
    for (const o of OPCOES_PERIODO) {
      const p = periodoDe(o.id, '2026-12-31')
      expect((Date.parse(p.fim) - Date.parse(p.inicio)) / 86400000).toBeLessThanOrEqual(365)
    }
  })
})
