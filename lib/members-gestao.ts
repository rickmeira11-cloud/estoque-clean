// Regras da tela de Membros: campos travados no app, origem e filtros.
// Sem acesso a banco: tudo aqui é função pura (testada em tests/members-gestao.test.ts).

import { DATA_FIELDS } from '@/lib/members-sync'

type Row = Record<string, unknown>

const LOCKABLE = DATA_FIELDS as readonly string[]

// Campos que mudaram entre o registro atual e o que vai ser gravado.
// Compara como texto ('' e null são iguais), igual ao diff que já existia na tela.
export function changedFields(before: Row, after: Row): string[] {
  return Object.keys(after).filter(k => k !== 'updated_at' && String(before[k] ?? '') !== String(after[k] ?? ''))
}

// Só campos que a planilha também preenche podem ser travados (is_active, por exemplo, nunca é).
export function lockableOnly(fields: string[]): string[] {
  return fields.filter(f => LOCKABLE.includes(f))
}

export function mergeLocked(current: string[] | null | undefined, changed: string[]): string[] {
  return [...new Set([...(current ?? []), ...lockableOnly(changed)])].sort()
}

export function unlockField(current: string[] | null | undefined, field: string): string[] {
  return (current ?? []).filter(f => f !== field)
}

// sheet_snapshot nulo = o membro nunca apareceu na planilha (cadastro só no app)
export function memberOrigin(m: { sheet_snapshot?: unknown }): 'so_app' | 'planilha' {
  return m.sheet_snapshot ? 'planilha' : 'so_app'
}

export type MemberFilters = {
  status: 'todos' | 'ativos' | 'inativos'
  bairro: string      // '' = todos
  grupo: string       // '' = todos, '__sem__' = sem 2ou+, ou o nome do grupo
  ministerio: string  // '' = todos, ou o nome do ministério
  semVinculo: boolean
}

export const NO_FILTERS: MemberFilters = { status: 'todos', bairro: '', grupo: '', ministerio: '', semVinculo: false }

const norm = (s: string | null | undefined) => (s ?? '').trim().toLowerCase()
export const splitMinistries = (s: string | null | undefined) =>
  (s ?? '').split(',').map(x => x.trim()).filter(Boolean)

type Filterable = {
  id: string; is_active: boolean; neighborhood: string | null
  small_group: string | null; serves_in_ministry: string | null
}

// linkedIds: membros com vínculo ativo em algum ministério ou 2ou+ (tabelas de vínculo)
export function filterMembers<T extends Filterable>(members: T[], f: MemberFilters, linkedIds: Set<string>): T[] {
  return members.filter(m => {
    if (f.status === 'ativos' && !m.is_active) return false
    if (f.status === 'inativos' && m.is_active) return false
    if (f.bairro && norm(m.neighborhood) !== norm(f.bairro)) return false
    if (f.grupo === '__sem__' ? norm(m.small_group) !== '' : f.grupo && norm(m.small_group) !== norm(f.grupo)) return false
    if (f.ministerio && !splitMinistries(m.serves_in_ministry).some(x => norm(x) === norm(f.ministerio))) return false
    if (f.semVinculo && linkedIds.has(m.id)) return false
    return true
  })
}

// Valores distintos (sem diferenciar maiúsculas) para montar as listas de filtro
export function distinctValues(values: (string | null | undefined)[]): string[] {
  const seen = new Map<string, string>()
  for (const v of values) { const t = (v ?? '').trim(); if (t && !seen.has(norm(t))) seen.set(norm(t), t) }
  return [...seen.values()].sort((a, b) => a.localeCompare(b, 'pt-BR'))
}

// Auditoria sem valores: o log guarda só QUAIS campos mudaram/foram preenchidos, nunca o conteúdo.
export function auditFieldNames(fields: string[]): { fields: string[] } {
  return { fields: [...fields].sort() }
}

// Campos preenchidos num cadastro novo (nomes apenas); ignora chaves de controle
const CONTROL_KEYS = new Set(['church_id', 'source_row_id', 'submitted_at', 'updated_at'])
export function filledFieldNames(payload: Row): string[] {
  return Object.keys(payload).filter(k => !CONTROL_KEYS.has(k) && payload[k] !== null && payload[k] !== undefined && payload[k] !== '')
}

// Telefone em relatório/exportação (LGPD): só aparece para quem aceitou comunicação.
// Quem não aceitou mostra o aviso abaixo, diferente de quem aceitou mas não tem telefone ('—').
export const SEM_AUTORIZACAO = 'sem autorização de contato'
export function exportPhone(m: { phone?: string | null; accepts_communication?: boolean | null } | null | undefined): string {
  if (m?.accepts_communication !== true) return SEM_AUTORIZACAO
  return m.phone || '—'
}

// "Voltar ao valor da planilha": o sheet_snapshot já guarda o valor normalizado pelo mapeamento do sync
// (mapRowMembro/toSnapshot: data ISO, texto aparado, vazio = null, consentimento booleano). Basta regravá-lo.
// Colunas NOT NULL não aceitam null: consentimento cai em false; nome vazio não é restaurado.
export function restoreFromSnapshot(
  snapshot: Record<string, unknown> | null | undefined, field: string,
): { ok: true; value: unknown } | { ok: false; reason: 'sem_snapshot' | 'campo_invalido' | 'valor_invalido' } {
  if (!snapshot) return { ok: false, reason: 'sem_snapshot' }
  if (!LOCKABLE.includes(field) || !(field in snapshot)) return { ok: false, reason: 'campo_invalido' }
  const v = snapshot[field] ?? null
  if (field === 'accepts_communication') return { ok: true, value: v === true }
  if (field === 'full_name' && (typeof v !== 'string' || !v.trim())) return { ok: false, reason: 'valor_invalido' }
  return { ok: true, value: v }
}

// Texto da confirmação do botão de destravar (confirmDialog). Com snapshot, o valor atual é substituído.
export function unlockConfirmOptions(label: string, restores: boolean) {
  return restores
    ? { title: 'Voltar ao valor da planilha', message: `Voltar "${label}" ao valor da planilha? O valor atual será substituído e a trava removida.`, confirmLabel: 'Voltar ao valor', danger: true }
    : { title: 'Destravar campo', message: `Remover a trava de "${label}"? O valor atual é mantido; o sync volta a poder atualizar este campo.`, confirmLabel: 'Destravar', danger: false }
}

// ---- Anonimização ----
export const NOME_ANONIMIZADO = 'Membro anonimizado'

export function isAnonymized(m: { anonymized_at?: string | null }): boolean {
  return !!m.anonymized_at
}

// Mesma regra do banco: ignora caixa e espaços repetidos/nas pontas.
function normName(s: string): string { return s.trim().replace(/\s+/g, ' ').toLowerCase() }
export function nameMatches(typed: string, fullName: string): boolean {
  const t = normName(typed)
  return t !== '' && t === normName(fullName)
}

// Mensagem em português para cada recusa da função anonymize_member.
export function anonymizeErrorMessage(message: string | null | undefined): string {
  const m = (message || '').toLowerCase()
  if (m.includes('conta de acesso ativa')) return 'Há uma conta de acesso ativa com este e-mail. Desative a conta antes de anonimizar o membro.'
  if (m.includes('nome digitado')) return 'O nome digitado não confere com o do membro.'
  if (m.includes('ja anonimizado')) return 'Este membro já foi anonimizado.'
  if (m.includes('nao encontrado') || m.includes('sem permissao')) return 'Membro não encontrado ou sem permissão para anonimizar.'
  return 'Não foi possível anonimizar o membro. Nada foi alterado.'
}

export type AnonymizePreview = { profiles_ativos: number; profiles_total: number; store_people: number }
