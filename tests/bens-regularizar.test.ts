import { describe, it, expect } from 'vitest'
import { bensARegularizar } from '@/lib/patrimonio-pendencias'

const completo = { nfe_key: 'x', acquisition_value: 10, physical_location: 'Sala', location_id: null }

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
    const nada = { nfe_key: null, nfe_file_path: null, acquisition_value: null, physical_location: null, location_id: null }
    const r = bensARegularizar([nada, { ...completo, acquisition_value: null }])
    expect(r).toEqual({ semNF: 1, semValor: 2, semLocal: 1, total: 2 })
  })
})
