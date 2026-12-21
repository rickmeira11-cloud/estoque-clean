import { describe, it, expect } from 'vitest'
import { changedFields, mergeLocked, unlockField, lockableOnly, memberOrigin, filterMembers, distinctValues, NO_FILTERS, auditFieldNames, filledFieldNames, exportPhone } from '@/lib/members-gestao'

describe('campos travados', () => {
  it('detecta só o que mudou, tratando vazio e nulo como iguais', () => {
    expect(changedFields({ city: 'A', phone: null, x: 1 }, { city: 'B', phone: '', x: 1, updated_at: 'z' })).toEqual(['city'])
  })
  it('is_active e campos fora da planilha nunca travam', () => {
    expect(lockableOnly(['city', 'is_active', 'email'])).toEqual(['city'])
  })
  it('mergeLocked une sem duplicar e ordena', () => {
    expect(mergeLocked(['phone'], ['city', 'phone', 'is_active'])).toEqual(['city', 'phone'])
    expect(mergeLocked(null, ['city'])).toEqual(['city'])
  })
  it('"voltar ao valor da planilha" remove só aquela trava', () => {
    expect(unlockField(['city', 'phone'], 'city')).toEqual(['phone'])
    expect(unlockField(null, 'city')).toEqual([])
  })
})

describe('origem', () => {
  it('sheet_snapshot nulo = só app', () => {
    expect(memberOrigin({ sheet_snapshot: null })).toBe('so_app')
    expect(memberOrigin({})).toBe('so_app')
    expect(memberOrigin({ sheet_snapshot: { city: 'x' } })).toBe('planilha')
  })
})

describe('filtros', () => {
  const base = { is_active: true, neighborhood: null, small_group: null, serves_in_ministry: null }
  const ms = [
    { ...base, id: '1', neighborhood: 'Centro', small_group: 'Grupo A', serves_in_ministry: 'Louvor, Mídia' },
    { ...base, id: '2', is_active: false, neighborhood: 'centro ' },
    { ...base, id: '3', neighborhood: 'Vila', small_group: 'Grupo B', serves_in_ministry: 'Mídia' },
  ]
  const ids = (f: Partial<typeof NO_FILTERS>, linked: string[] = []) =>
    filterMembers(ms, { ...NO_FILTERS, ...f }, new Set(linked)).map(m => m.id)
  it('sem filtro devolve todos', () => expect(ids({})).toEqual(['1', '2', '3']))
  it('status', () => { expect(ids({ status: 'ativos' })).toEqual(['1', '3']); expect(ids({ status: 'inativos' })).toEqual(['2']) })
  it('bairro ignora caixa e espaços', () => expect(ids({ bairro: 'Centro' })).toEqual(['1', '2']))
  it('2ou+ por nome e "sem 2ou+"', () => { expect(ids({ grupo: 'Grupo B' })).toEqual(['3']); expect(ids({ grupo: '__sem__' })).toEqual(['2']) })
  it('ministério procura em cada item da lista separada por vírgula', () => expect(ids({ ministerio: 'mídia' })).toEqual(['1', '3']))
  it('sem vínculo exclui quem tem vínculo ativo', () => expect(ids({ semVinculo: true }, ['1', '3'])).toEqual(['2']))
  it('filtros combinam', () => expect(ids({ status: 'ativos', bairro: 'centro', ministerio: 'Louvor' })).toEqual(['1']))
  it('distinctValues junta variações de caixa', () => expect(distinctValues(['Centro', 'centro ', null, 'Vila'])).toEqual(['Centro', 'Vila']))
})

describe('auditoria sem valores', () => {
  it('só nomes dos campos, ordenados', () => expect(auditFieldNames(['phone', 'city'])).toEqual({ fields: ['city', 'phone'] }))
  it('cadastro novo: nomes dos campos preenchidos, sem controle nem vazios', () => {
    const p = { church_id: 'x', source_row_id: null, submitted_at: 't', email: 'a@example.invalid', full_name: 'Fulano', phone: '', city: null, is_active: true }
    expect(filledFieldNames(p)).toEqual(['email', 'full_name', 'is_active'])
  })
  it('nenhum valor aparece no resultado', () => {
    const out = JSON.stringify(auditFieldNames(filledFieldNames({ full_name: 'Fulano Secreto', phone: '999' })))
    expect(out).not.toContain('Secreto'); expect(out).not.toContain('999')
  })
})

describe('telefone em relatório', () => {
  it('só sai se aceitou comunicação', () => {
    expect(exportPhone({ phone: '111', accepts_communication: true })).toBe('111')
    expect(exportPhone({ phone: '111', accepts_communication: false })).toBeNull()
    expect(exportPhone({ phone: '111', accepts_communication: null })).toBeNull()
    expect(exportPhone({ phone: '', accepts_communication: true })).toBeNull()
    expect(exportPhone(undefined)).toBeNull()
  })
})
