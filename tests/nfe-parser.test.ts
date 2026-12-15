// @vitest-environment jsdom
import { describe, it, expect } from 'vitest'
import { parseNFe, NFeError } from '@/lib/nfe-parser'

const CHAVE = '35261212345678000190550010000001231000001234'

function nfe({ id = `NFe${CHAVE}`, emit = '<xNome>Atacadão Ltda</xNome><CNPJ>12345678000190</CNPJ>', nNF = '123', dets = '' } = {}) {
  const idAttr = id ? ` Id="${id}"` : ''
  const itens = dets || `
    <det nItem="1"><prod><cProd>A1</cProd><cEAN>789</cEAN><xProd>Arroz 5kg</xProd><uCom>UN</uCom><qCom>10.0000</qCom><vUnCom>25.5000000000</vUnCom></prod></det>
    <det nItem="2"><prod><cProd>B2</cProd><cEAN>SEM GTIN</cEAN><xProd>Feijão 1kg</xProd><uCom>UN</uCom><qCom>3.0000</qCom><vUnCom>8.9000000000</vUnCom></prod></det>`
  return `<?xml version="1.0" encoding="UTF-8"?>
<nfeProc xmlns="http://www.portalfiscal.inf.br/nfe"><NFe><infNFe${idAttr}>
  <ide><nNF>${nNF}</nNF><dhEmi>2026-12-10T14:30:00-03:00</dhEmi></ide>
  <emit>${emit}</emit>${itens}
</infNFe></NFe></nfeProc>`
}

describe('parseNFe — nota válida', () => {
  const r = parseNFe(nfe())
  it('emitente, CNPJ, número e emissão', () => {
    expect(r.supplier).toBe('Atacadão Ltda')
    expect(r.cnpj).toBe('12345678000190')
    expect(r.nNF).toBe('123')
    expect(r.dhEmi).toBe('2026-12-10T14:30:00-03:00')
  })
  it('chave de acesso de 44 dígitos (tira o prefixo "NFe")', () => expect(r.chave).toBe(CHAVE))
  it('itens com quantidade, valor unitário e posição na nota', () => {
    expect(r.items).toHaveLength(2)
    expect(r.items[0]).toMatchObject({ xProd: 'Arroz 5kg', qCom: 10, vUnCom: 25.5, nItem: 1, uCom: 'UN' })
    expect(r.items[1]).toMatchObject({ xProd: 'Feijão 1kg', qCom: 3, vUnCom: 8.9, nItem: 2 })
  })
  it('emitente pessoa física usa o CPF', () => {
    expect(parseNFe(nfe({ emit: '<xNome>José</xNome><CPF>12345678901</CPF>' })).cnpj).toBe('12345678901')
  })
})

describe('parseNFe — recusas com mensagem clara', () => {
  const erro = (xml: string) => { try { parseNFe(xml) } catch (e) { return e } return null }

  it('arquivo vazio', () => expect(erro('   ')).toBeInstanceOf(NFeError))
  it('XML malformado', () => expect((erro('<a><b></a>') as Error).message).toMatch(/malformado/i))
  it('XML de evento (cancelamento)', () => expect((erro('<procEventoNFe><evento/></procEventoNFe>') as Error).message).toMatch(/evento/i))
  it('XML de resumo (resNFe)', () => expect((erro('<resNFe><chNFe>1</chNFe></resNFe>') as Error).message).toMatch(/resumo/i))
  it('XML que não é NF-e', () => expect((erro('<pedido><item/></pedido>') as Error).message).toMatch(/não é uma NF-e/))
  it('sem chave de acesso (não dá para impedir duplicata)', () => expect((erro(nfe({ id: '' })) as Error).message).toMatch(/chave de acesso/i))
  it('chave com tamanho errado', () => expect((erro(nfe({ id: 'NFe123' })) as Error).message).toMatch(/chave de acesso/i))
  it('sem nome do emitente', () => expect((erro(nfe({ emit: '<CNPJ>12345678000190</CNPJ>' })) as Error).message).toMatch(/emitente/))
  it('sem número da nota', () => expect((erro(nfe({ nNF: '' })) as Error).message).toMatch(/número da nota/))
  it('nota sem itens', () => expect((erro(nfe({ dets: ' ' }).replace(/<det[\s\S]*?<\/det>/g, '')) as Error).message).toMatch(/nenhum item/))
  it('item com quantidade ou valor inválido lista o problema', () => {
    const det = '<det nItem="1"><prod><xProd>Sal</xProd><qCom>0</qCom><vUnCom>abc</vUnCom></prod></det>'
    const msg = (erro(nfe({ dets: det })) as Error).message
    expect(msg).toMatch(/quantidade/)
    expect(msg).toMatch(/valor unitário/)
    expect(msg).toMatch(/Sal/)
  })
})
