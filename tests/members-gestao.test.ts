import { describe, it, expect } from 'vitest'
import { mapRowMembro } from '@/lib/members-planilha'
import { toSnapshot } from '@/lib/members-sync'
import { changedFields, mergeLocked, unlockField, lockableOnly, memberOrigin, filterMembers, distinctValues, NO_FILTERS, auditFieldNames, filledFieldNames, exportPhone, restoreFromSnapshot, unlockConfirmOptions } from '@/lib/members-gestao'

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
  type Linha = { id: string; is_active: boolean; neighborhood: string | null; small_group: string | null; serves_in_ministry: string | null }
  const base: Omit<Linha, 'id'> = { is_active: true, neighborhood: null, small_group: null, serves_in_ministry: null }
  const ms: Linha[] = [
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
    const p: Record<string, string | boolean | null> = { church_id: 'x', source_row_id: null, submitted_at: 't', email: 'a@example.invalid', full_name: 'Fulano', phone: '', city: null, is_active: true }
    expect(filledFieldNames(p)).toEqual(['email', 'full_name', 'is_active'])
  })
  it('nenhum valor aparece no resultado', () => {
    const out = JSON.stringify(auditFieldNames(filledFieldNames({ full_name: 'Fulano Secreto', phone: '999' })))
    expect(out).not.toContain('Secreto'); expect(out).not.toContain('999')
  })
})

describe('telefone em relatório', () => {
  it('só sai se aceitou comunicação; senão mostra o aviso', () => {
    expect(exportPhone({ phone: '111', accepts_communication: true })).toBe('111')
    expect(exportPhone({ phone: '111', accepts_communication: false })).toBe('sem autorização de contato')
    expect(exportPhone({ phone: '111', accepts_communication: null })).toBe('sem autorização de contato')
    expect(exportPhone(undefined)).toBe('sem autorização de contato')
  })
  it('aceitou mas sem telefone: "—", diferente de quem não autorizou', () => {
    expect(exportPhone({ phone: '', accepts_communication: true })).toBe('—')
    expect(exportPhone({ phone: null, accepts_communication: true })).toBe('—')
  })
})

describe('voltar ao valor da planilha (regrava do sheet_snapshot)', () => {
  const linha = {
    'Carimbo de data/hora': '15/12/2026 21:30:00', 'Endereço de e-mail': 'ana@example.invalid', 'Nome completo': ' Ana Souza ',
    'Data de nascimento (dd/mm/aaaa)': '05/03/1990', 'Seu Número de telefone/WhatsApp (com ddd)': ' (14) 99999-0000 ', 'Cidade': '',
    'Você aceita receber comunicação (e-mail/whatsapp) por parte da igreja sobre eventos, ações e demais atividades?': 'Sim',
  }
  const snap = toSnapshot(mapRowMembro(linha)!) as Record<string, unknown>
  it('data: volta no formato ISO que o banco usa', () => expect(restoreFromSnapshot(snap, 'birth_date')).toEqual({ ok: true, value: '1990-03-05' }))
  it('telefone: volta aparado, como o sync grava', () => expect(restoreFromSnapshot(snap, 'phone')).toEqual({ ok: true, value: '(14) 99999-0000' }))
  it('campo vazio na planilha: volta null', () => expect(restoreFromSnapshot(snap, 'city')).toEqual({ ok: true, value: null }))
  it('consentimento volta booleano', () => expect(restoreFromSnapshot(snap, 'accepts_communication')).toEqual({ ok: true, value: true }))
  it('consentimento ausente vira false (coluna não aceita null)', () => expect(restoreFromSnapshot({ accepts_communication: null }, 'accepts_communication')).toEqual({ ok: true, value: false }))
  it('nome vazio não é restaurado', () => expect(restoreFromSnapshot({ full_name: '' }, 'full_name')).toEqual({ ok: false, reason: 'valor_invalido' }))
  it('membro só do app (sem snapshot) não tem valor a restaurar', () => expect(restoreFromSnapshot(null, 'city')).toEqual({ ok: false, reason: 'sem_snapshot' }))
  it('campo fora da planilha é recusado', () => { expect(restoreFromSnapshot(snap, 'is_active')).toEqual({ ok: false, reason: 'campo_invalido' }); expect(restoreFromSnapshot(snap, 'email')).toEqual({ ok: false, reason: 'campo_invalido' }) })
})

describe('confirmação de destravar', () => {
  it('com snapshot avisa que o valor atual será substituído', () => {
    const o = unlockConfirmOptions('Cidade', true)
    expect(o.message).toContain('"Cidade"'); expect(o.message).toContain('substituído'); expect(o.danger).toBe(true)
  })
  it('sem snapshot só remove a trava e mantém o valor', () => {
    const o = unlockConfirmOptions('Cidade', false)
    expect(o.message).toContain('mantido'); expect(o.confirmLabel).toBe('Destravar')
  })
})

import { isAnonymized, nameMatches, anonymizeErrorMessage, NOME_ANONIMIZADO } from '@/lib/members-gestao'
describe('anonimização (helpers)', () => {
  it('isAnonymized usa anonymized_at', () => {
    expect(isAnonymized({ anonymized_at: '2026-12-21T10:00:00Z' })).toBe(true)
    expect(isAnonymized({ anonymized_at: null })).toBe(false)
    expect(isAnonymized({})).toBe(false)
  })
  it('nameMatches ignora caixa e espaços, como o banco', () => {
    expect(nameMatches('  fulano   DE tal ', 'Fulano de Tal')).toBe(true)
    expect(nameMatches('Fulano', 'Fulano de Tal')).toBe(false)
    expect(nameMatches('', '')).toBe(false)
  })
  it('traduz cada recusa do banco', () => {
    expect(anonymizeErrorMessage('Ha uma conta de acesso ativa com este e-mail. Desative...')).toContain('Desative a conta')
    expect(anonymizeErrorMessage('O nome digitado nao confere')).toContain('não confere')
    expect(anonymizeErrorMessage('Membro ja anonimizado')).toContain('já foi anonimizado')
    expect(anonymizeErrorMessage('Membro nao encontrado ou sem permissao')).toContain('sem permissão')
    expect(anonymizeErrorMessage('boom')).toContain('Nada foi alterado')
    expect(NOME_ANONIMIZADO).toBe('Membro anonimizado')
  })
})
