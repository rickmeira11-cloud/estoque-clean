import { describe, it, expect } from 'vitest'
import { mapRowMembro } from '@/lib/members-planilha'
import { mergeMember, latestByEmail, toSnapshot, emailBlockHash, splitBlocked, snapshotDoBanco } from '@/lib/members-sync'

const linha = {
  'Carimbo de data/hora': '15/12/2026 21:30:00', 'Endereço de e-mail': 'ana@example.com', 'Nome completo': 'Ana Souza',
  'Data de nascimento (dd/mm/aaaa)': '05/03/1990', 'Cidade': 'Bauru',
  'Você aceita receber comunicação (e-mail/whatsapp) por parte da igreja sobre eventos, ações e demais atividades?': 'Sim',
}

describe('mapRowMembro', () => {
  const m = mapRowMembro(linha)!
  it('mapeia colunas, data de nascimento e consentimento', () => {
    expect(m).toMatchObject({ full_name: 'Ana Souza', email: 'ana@example.com', birth_date: '1990-03-05', city: 'Bauru', accepts_communication: true })
  })
  it('carimbo do Forms vira horário de Brasília (-03:00), sem depender do fuso da máquina', () =>
    expect(m.submitted_at).toBe('2026-12-15T21:30:00-03:00'))
  it('id da linha é estável', () => expect(mapRowMembro(linha)!.source_row_id).toBe(m.source_row_id))
  it('mesma pessoa em outro envio gera outro id', () =>
    expect(mapRowMembro({ ...linha, 'Carimbo de data/hora': '16/12/2026 10:00:00' })!.source_row_id).not.toBe(m.source_row_id))
  it('linha sem nome é ignorada', () => expect(mapRowMembro({ ...linha, 'Nome completo': '' })).toBeNull())
  it('sem resposta "Sim" não há consentimento', () =>
    expect(mapRowMembro({ ...linha, 'Você aceita receber comunicação (e-mail/whatsapp) por parte da igreja sobre eventos, ações e demais atividades?': 'Não' })!.accepts_communication).toBe(false))
})

describe('latestByEmail', () => {
  const a = mapRowMembro(linha)!
  const b = mapRowMembro({ ...linha, 'Carimbo de data/hora': '16/12/2026 10:00:00', Cidade: 'Lençóis' })!
  it('com e-mail repetido vale a resposta mais recente', () => expect(latestByEmail([b, a])[0].city).toBe('Lençóis'))
})

describe('mergeMember (planilha x edições feitas no app)', () => {
  const snap = toSnapshot(mapRowMembro(linha)!)
  it('primeira execução só registra a cópia e não toca nos dados', () => {
    const r = mergeMember({ city: 'Outra' }, snap)
    expect(r.changes).toEqual({})
    expect(r.snapshotChanged).toBe(true)
  })
  it('sem mudança na planilha, edição do app sobrevive', () => {
    const r = mergeMember({ ...snap, city: 'Editada no app', sheet_snapshot: snap }, snap)
    expect(r.changes).toEqual({})
    expect(r.conflict).toBeNull()
  })
  it('planilha mudou e o app não: aplica sem conflito', () => {
    const r = mergeMember({ ...snap, sheet_snapshot: snap }, { ...snap, city: 'Nova' })
    expect(r.changes).toEqual({ city: 'Nova' })
    expect(r.dataChanged).toBe(true)
    expect(r.conflict).toBeNull()
  })
  it('os dois mudaram o mesmo campo: planilha vence e o valor do app vira conflito', () => {
    const r = mergeMember({ ...snap, city: 'Editada no app', sheet_snapshot: snap }, { ...snap, city: 'Nova' })
    expect(r.changes).toEqual({ city: 'Nova' })
    expect(r.conflict).toEqual({ old_data: { city: 'Editada no app' }, new_data: { city: 'Nova' } })
  })
})

describe('mergeMember com campos travados no app (app_locked_fields)', () => {
  const base = { ...snap0(), sheet_snapshot: snap0() }
  function snap0() { return toSnapshot(mapRowMembro(linha)!) }
  it('campo travado: planilha mudou, não grava, não gera conflito e informa só o nome', () => {
    const r = mergeMember({ ...base, city: 'Editada no app', app_locked_fields: ['city'] }, { ...snap0(), city: 'Nova' })
    expect(r.changes).toEqual({})
    expect(r.conflict).toBeNull()
    expect(r.ignored).toEqual(['city'])
    expect(r.snapshotChanged).toBe(true) // o snapshot continua sendo atualizado
    expect(r.dataChanged).toBe(false)
  })
  it('campo não travado: grava normalmente, mesmo havendo outro travado', () => {
    const r = mergeMember({ ...base, app_locked_fields: ['phone'] }, { ...snap0(), city: 'Nova' })
    expect(r.changes).toEqual({ city: 'Nova' })
    expect(r.ignored).toEqual([])
  })
  it('conflito: travado é pulado e o não travado, editado nos dois lados, ainda vira conflito', () => {
    const r = mergeMember(
      { ...base, city: 'App', neighborhood: 'Bairro app', app_locked_fields: ['city'] },
      { ...snap0(), city: 'Planilha', neighborhood: 'Bairro planilha' },
    )
    expect(r.changes).toEqual({ neighborhood: 'Bairro planilha' })
    expect(r.ignored).toEqual(['city'])
    expect(r.conflict).toEqual({ old_data: { neighborhood: 'Bairro app' }, new_data: { neighborhood: 'Bairro planilha' } })
  })
  it('travado mas a planilha não mudou: nada a ignorar', () => {
    const r = mergeMember({ ...base, city: 'Editada no app', app_locked_fields: ['city'] }, snap0())
    expect(r.ignored).toEqual([])
    expect(r.changes).toEqual({})
  })
  it('valores nunca aparecem em ignored', () => {
    const r = mergeMember({ ...base, city: 'SEGREDO', app_locked_fields: ['city'] }, { ...snap0(), city: 'Nova' })
    expect(JSON.stringify(r.ignored)).not.toContain('SEGREDO')
  })
})

describe('membro criado manualmente (sem sheet_snapshot) e depois visto na planilha', () => {
  const manual: Record<string, string | null> = { full_name: 'Maria', phone: '999', birth_date: null, sheet_snapshot: null, submitted_at: '2026-12-16T10:00:00Z' }
  const linha = { full_name: 'Maria Souza', phone: '111', birth_date: '1990-01-02', submitted_at: '2026-12-10T10:00:00+00:00', source_row_id: 'x' }
  it('só registra a cópia da planilha: não altera dados nem gera conflito', () => {
    const r = mergeMember(manual as any, linha as any)
    expect(r.snapshotChanged).toBe(true)
    expect(r.changes).toEqual({})
    expect(r.dataChanged).toBe(false)
    expect(r.conflict).toBeNull()
  })
})

describe('lista de bloqueio (membros anonimizados)', () => {
  it('hash igual ao do banco: sha256 de lower(btrim(email)) (vetor medido no Postgres)', () => {
    expect(emailBlockHash(' A@Example.invalid ')).toBe('2f761a0ba6fc6541787d69b3833f6979dadb036ef2c610f73e3ecb0ad843eb76')
    expect(emailBlockHash('a@example.invalid')).toBe(emailBlockHash('A@EXAMPLE.INVALID'))
  })
  const rows = [{ email: 'bloqueado@example.invalid', n: 1 }, { email: 'livre@example.invalid', n: 2 }, { email: null, n: 3 }]
  const blocked = new Set([emailBlockHash('Bloqueado@Example.invalid')])
  it('ignora o e-mail bloqueado (qualquer caixa) e conta só quantos foram', () => {
    const r = splitBlocked(rows, blocked)
    expect(r.blockedCount).toBe(1)
    expect(r.allowed.map(x => x.n)).toEqual([2, 3])
  })
  it('sem bloqueios, nada é removido', () => {
    const r = splitBlocked(rows, new Set())
    expect(r.blockedCount).toBe(0); expect(r.allowed).toHaveLength(3)
  })
  it('o resultado não carrega o e-mail bloqueado', () => {
    const r = splitBlocked(rows, blocked)
    expect(JSON.stringify(r)).not.toContain('bloqueado@')
  })
})

describe('snapshotDoBanco', () => {
  it('devolve o objeto gravado e trata qualquer outra coisa como sem copia anterior', () => {
    const copia = { full_name: 'Pessoa Exemplo', email: 'a@example.invalid' }
    expect(snapshotDoBanco(copia)).toBe(copia)
    for (const v of [null, undefined, 'texto', 7, true, ['lista']]) expect(snapshotDoBanco(v)).toBeNull()
  })
  it('sem copia anterior o merge so registra o snapshot, sem tocar nos dados', () => {
    const r = mergeMember({ full_name: 'Pessoa Exemplo', sheet_snapshot: snapshotDoBanco('lixo') }, { full_name: 'Outro Nome' })
    expect(r.snapshotChanged).toBe(true)
    expect(r.changes).toEqual({})
  })
})
