import { describe, it, expect } from 'vitest'
import { estimateChildrenCount as n } from '@/lib/criancas'

// Estimativa a partir de texto livre ("Nome do(s) filho(s) e idade"); não é contagem exata.

describe('crianças por família', () => {
  it.each(['', '-', '.', '0', 'não tenho', 'Ainda não temos', 'nenhum', 'Sem filhos', 'N/A'])('sem filhos: "%s"', t => expect(n(t, 'Ana Souza')).toBe(0))

  it('conta pelas idades', () => expect(n('Pedro 3, Ana 5', 'Ana Souza')).toBe(2))
  it('idade em meses é criança', () => expect(n('Bebê 8 meses', 'Ana Souza')).toBe(1))
  it('"1 ano e 10 meses" é uma idade só', () => expect(n('Davi 1 ano e 10 meses', 'Ana Souza')).toBe(1))
  it('maior de idade não conta como criança', () => expect(n('Lucas 19, Mari 7', 'Ana Souza')).toBe(1))
  it('gêmeos com uma idade só valem duas crianças', () => expect(n('Gêmeos 2 anos', 'Ana Souza')).toBe(2))

  it('sem idades, conta os nomes', () => expect(n('Pedro, Ana e João', 'Maria Lima')).toBe(3))
  it('observação entre parênteses não é nome', () => expect(n('Pedro (adotivo), Ana', 'Maria Lima')).toBe(2))
  it('a pessoa repetiu o próprio nome no campo', () => expect(n('Maria Lima', 'Maria Lima')).toBe(0))
  it('repetiu só parte do próprio nome', () => expect(n('Maria', 'Maria Lima')).toBe(0))
  it('ignora acento e caixa ao comparar com o próprio nome', () => expect(n('JOSÉ', 'Jose Silva')).toBe(0))
})
