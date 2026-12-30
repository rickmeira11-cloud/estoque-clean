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
