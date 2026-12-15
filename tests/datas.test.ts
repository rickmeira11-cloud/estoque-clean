import { describe, it, expect } from 'vitest'
import { todayInSaoPaulo, formatDate, daysBetween } from '@/lib/datas'
import { parseDataBR, parseValorBR, parseTaxaDepreciacao } from '@/lib/patrimonio-planilha'

// Datas "só dia" são texto AAAA-MM-DD: new Date('AAAA-MM-DD') é meia-noite UTC e no Brasil vira o dia anterior.

describe('todayInSaoPaulo', () => {
  it('21h30 em SP (00h30 UTC) ainda é o dia anterior', () => expect(todayInSaoPaulo(new Date('2026-12-15T00:30:00Z'))).toBe('2026-12-14'))
  it('02h59 UTC ainda é o dia anterior em SP', () => expect(todayInSaoPaulo(new Date('2026-12-15T02:59:00Z'))).toBe('2026-12-14'))
  it('03h00 UTC já é o dia novo em SP', () => expect(todayInSaoPaulo(new Date('2026-12-15T03:00:00Z'))).toBe('2026-12-15'))
  it('virada de ano', () => expect(todayInSaoPaulo(new Date('2027-01-01T02:00:00Z'))).toBe('2026-12-31'))
})

describe('formatDate', () => {
  it('sem deslocamento de fuso', () => expect(formatDate('2024-06-10')).toBe('10/06/2024'))
  it('1º de janeiro', () => expect(formatDate('2025-01-01')).toBe('01/01/2025'))
  it('aceita timestamp e usa só o dia', () => expect(formatDate('2025-03-09T23:59:59-03:00')).toBe('09/03/2025'))
})

describe('daysBetween', () => {
  it('vence hoje = 0 dias (não é vencido)', () => expect(daysBetween('2026-12-14', '2026-12-14')).toBe(0))
  it('ontem = -1', () => expect(daysBetween('2026-12-14', '2026-12-13')).toBe(-1))
  it('virada de ano', () => expect(daysBetween('2026-12-31', '2027-01-07')).toBe(7))
  it('ano bissexto', () => expect(daysBetween('2028-02-28', '2028-03-01')).toBe(2))
})

describe('parsers da planilha de patrimônio', () => {
  it('data BR vira ISO', () => expect(parseDataBR('5/3/2024')).toBe('2024-03-05'))
  it('data ilegível', () => { expect(parseDataBR('2024-03-05')).toBeNull(); expect(parseDataBR('')).toBeNull() })
  it('valor em reais', () => expect(parseValorBR('R$ 6.890,00')).toBe(6890))
  it('valor vazio ou inválido', () => { expect(parseValorBR('')).toBeNull(); expect(parseValorBR('abc')).toBeNull() })
  it('taxa 0 é valor válido (não cai no padrão 20)', () => { expect(parseTaxaDepreciacao('0')).toBe(0); expect(parseTaxaDepreciacao('0%')).toBe(0) })
  it('taxa em branco ou ilegível vale 20', () => { expect(parseTaxaDepreciacao('')).toBe(20); expect(parseTaxaDepreciacao('x')).toBe(20) })
})
