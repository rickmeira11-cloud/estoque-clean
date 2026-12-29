import { describe, it, expect } from 'vitest'
import { erroDeGravacao } from '@/lib/patrimonio/gravacao'
import { FORM_VAZIO, formDoBem, payloadDoForm } from '@/lib/patrimonio/form'
import { montarPrevia, payloadImportacao } from '@/lib/patrimonio/importacao'
import { displayCampo, nomeProposta } from '@/lib/patrimonio/propostas'
import type { Patrimonio, Proposta } from '@/lib/patrimonio/tipos'

// Dados inventados.
const bem = (o: Partial<Patrimonio>): Patrimonio => ({
  id: 'b1', name: 'Mesa de som', description: 'Modelo A', category: 'Áudio', serial_number: null, barcode: null, acquisition_date: '2024-12-28',
  acquisition_value: 1000, useful_life_years: 10, depreciation_rate: 10, location_id: null, physical_location: null, ministry_id: null,
  quantity: 1, nfe_key: null, nfe_file_path: null, status: 'ativo', notes: null, is_active: true, ...o,
})

describe('erroDeGravacao', () => {
  it('só é sucesso quando o banco devolve a linha', () => {
    expect(erroDeGravacao({ data: [{ id: 'x' }], error: null })).toBeNull()
    expect(erroDeGravacao({ data: [], error: null })).toBe('o banco não confirmou a gravação')
    expect(erroDeGravacao({ data: null, error: null })).toBe('o banco não confirmou a gravação')
    expect(erroDeGravacao({ data: null, error: { message: 'falhou' } })).toBe('falhou')
  })
})

describe('formulário do bem', () => {
  it('ida e volta: o formulário de edição reproduz o bem', () => {
    const f = formDoBem(bem({ supplier: 'Loja Exemplo', quantity: 3 }))
    expect(f).toMatchObject({ name: 'Mesa de som', acquisition_value: '1000', quantity: '3', supplier: 'Loja Exemplo', useful_life_years: '10' })
    expect(payloadDoForm(f, 'church-1')).toMatchObject({ church_id: 'church-1', acquisition_value: 1000, quantity: 3, supplier: 'Loja Exemplo', location_id: null })
  })
  it('campos vazios viram null e os numéricos têm padrão', () => {
    const p = payloadDoForm({ ...FORM_VAZIO, name: '  Bem  ', useful_life_years: '', quantity: '' }, 'c')
    expect(p).toMatchObject({ name: 'Bem', description: null, acquisition_value: null, useful_life_years: 5, quantity: 1, nfe_file_path: null })
  })
})

describe('prévia da importação', () => {
  const items = [bem({ id: 'b1', external_id: 'PL-1' }), bem({ id: 'b2', name: 'Projetor', description: 'Modelo X', external_id: null })]
  const cru = (id: string, nome: string, modelo = '') => ({ 'ID': id, 'Nome / Item': nome, 'Descrição': modelo, 'Quantidade': '2', 'Valor': '1.500,50' })
  it('classifica: atualizar por ID, possível duplicata por nome+modelo (desmarcada), novo; ignora sem ID ou sem nome', () => {
    const r = montarPrevia([cru('PL-1', 'Qualquer'), cru('PL-9', ' projetor ', 'MODELO  x'), cru('PL-10', 'Microfone'), cru('', 'Sem id'), cru('PL-11', '')], items)
    expect(r.map(x => [x.external_id, x.action, x.warning, x.selected])).toEqual([
      ['PL-1', 'atualizar', false, true], ['PL-9', 'criar', true, false], ['PL-10', 'criar', false, true],
    ])
    expect(r[2]).toMatchObject({ quantity: 2, acquisition_value: 1500.5 })
  })
  it('payload leva o ministério resolvido e troca vazios por null', () => {
    const [linha] = montarPrevia([cru('PL-10', 'Microfone')], [])
    expect(payloadImportacao(linha, 'church-1', 'min-1')).toMatchObject({ church_id: 'church-1', external_id: 'PL-10', ministry_id: 'min-1', serial_number: null, supplier: null })
  })
})

describe('propostas', () => {
  it('exibe campos formatados', () => {
    const mins = [{ id: 'm1', name: 'Louvor' }]
    expect(displayCampo('ministry_id', 'm1', mins)).toBe('Louvor')
    expect(displayCampo('ministry_id', 'm9', mins)).toBe('m9')
    expect(displayCampo('depreciation_rate', 20, mins)).toBe('20%')
    expect(displayCampo('acquisition_date', '2026-12-28', mins)).toBe('28/12/2026')
    expect(displayCampo('name', '', mins)).toBe('—')
    expect(displayCampo('name', null, mins)).toBe('—')
  })
  it('nome da proposta: novo, atual ou o ID externo', () => {
    const p = (o: Partial<Proposta>) => ({ id: '1', external_id: 'X-1', change_type: 'criar', status: 'pendente', patrimonio_id: null, diff_fields: null, current_data: null, proposed_data: null, ...o }) as Proposta
    expect(nomeProposta(p({ proposed_data: { name: 'Novo' }, current_data: { name: 'Velho' } }))).toBe('Novo')
    expect(nomeProposta(p({ current_data: { name: 'Velho' } }))).toBe('Velho')
    expect(nomeProposta(p({}))).toBe('X-1')
  })
})
