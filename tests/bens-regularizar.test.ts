import { describe, it, expect } from 'vitest'
import { bensARegularizar, semLocalizacao, semNotaFiscal, type BemRegularizar } from '@/lib/patrimonio-pendencias'

const completo: BemRegularizar = { nfe_key: 'x', acquisition_value: 10, physical_location: 'Sala', location_id: null }

describe('bensARegularizar (mesma regra de pendencias_base)', () => {
  it('bem completo não conta', () => {
    expect(bensARegularizar([completo])).toEqual({ semNF: 0, semValor: 0, semLocal: 0, total: 0 })
  })
  it('local cadastrado (location_id) sem localização física NÃO é "sem local"', () => {
    const r = bensARegularizar([{ ...completo, physical_location: null, location_id: 'abc' }])
    expect(r.semLocal).toBe(0)
    expect(r.total).toBe(0)
  })
  it('sem localização física e sem location_id é "sem local"', () => {
    expect(bensARegularizar([{ ...completo, physical_location: null, location_id: null }]).semLocal).toBe(1)
  })
  it('texto vazio ou só espaços conta como falta (nota e local)', () => {
    const r = bensARegularizar([{ nfe_key: '', nfe_file_path: ' ', acquisition_value: 1, physical_location: '', location_id: null }])
    expect(r).toEqual({ semNF: 1, semValor: 0, semLocal: 1, total: 1 })
  })
  it('nota: basta a chave OU o arquivo', () => {
    expect(bensARegularizar([{ ...completo, nfe_key: null, nfe_file_path: 'a.pdf' }]).semNF).toBe(0)
    expect(bensARegularizar([{ ...completo, nfe_key: null, nfe_file_path: null }]).semNF).toBe(1)
  })
  it('valor só é falta quando nulo (zero é valor informado)', () => {
    expect(bensARegularizar([{ ...completo, acquisition_value: 0 }]).semValor).toBe(0)
    expect(bensARegularizar([{ ...completo, acquisition_value: null }]).semValor).toBe(1)
  })
  it('total é de bens distintos, não a soma das pendências', () => {
    const nada: BemRegularizar = { nfe_key: null, nfe_file_path: null, acquisition_value: null, physical_location: null, location_id: null }
    const r = bensARegularizar([nada, { ...completo, acquisition_value: null }])
    expect(r).toEqual({ semNF: 1, semValor: 2, semLocal: 1, total: 2 })
  })
})

describe('semLocalizacao (Relatórios usa a mesma regra do banco)', () => {
  it('vazio, nulo e só espaços sem location_id = sem local', () => {
    for (const v of [null, undefined, '', '   ']) expect(semLocalizacao({ physical_location: v, location_id: null })).toBe(true)
  })
  it('com localização física ou com location_id = tem local', () => {
    expect(semLocalizacao({ physical_location: 'Sala 2', location_id: null })).toBe(false)
    expect(semLocalizacao({ physical_location: '', location_id: 'abc' })).toBe(false)
    expect(semLocalizacao({ physical_location: null, location_id: 'abc' })).toBe(false)
  })
  it('é o mesmo critério da contagem do Dashboard', () => {
    const bens: BemRegularizar[] = [{ physical_location: null, location_id: 'x' }, { physical_location: ' ', location_id: null }, { physical_location: 'A', location_id: null }]
    expect(bens.filter(semLocalizacao).length).toBe(bensARegularizar(bens).semLocal)
  })
})

describe('semNotaFiscal (Relatórios usa a mesma regra do banco)', () => {
  it('nulo, vazio e só espaços nos dois campos = sem nota', () => {
    for (const v of [null, undefined, '', '   ']) expect(semNotaFiscal({ nfe_key: v, nfe_file_path: v })).toBe(true)
  })
  it('basta a chave OU o arquivo para ter nota', () => {
    expect(semNotaFiscal({ nfe_key: '123', nfe_file_path: '' })).toBe(false)
    expect(semNotaFiscal({ nfe_key: ' ', nfe_file_path: 'a.pdf' })).toBe(false)
  })
  it('é o mesmo critério da contagem do Dashboard', () => {
    const bens = [{ nfe_key: '', nfe_file_path: ' ' }, { nfe_key: null, nfe_file_path: null }, { nfe_key: 'x', nfe_file_path: null }]
    expect(bens.filter(semNotaFiscal).length).toBe(bensARegularizar(bens).semNF)
  })
})
