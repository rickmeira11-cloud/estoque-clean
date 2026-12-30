// Mesclagem entre a planilha e o banco no sync de Membros.
//
// members.sheet_snapshot guarda o que foi lido da planilha na última execução.
// Um campo só é gravado quando o valor da planilha mudou em relação a essa cópia;
// assim, edições feitas no app sobrevivem. Se app e planilha mudaram o mesmo
// campo, a planilha vence e o valor substituído vira um conflito a registrar.
//
// Campos listados em members.app_locked_fields (editados no app) são pulados: a
// planilha não os sobrescreve, mas o sheet_snapshot continua sendo atualizado. Os
// nomes dos campos pulados voltam em `ignored` (só nomes, nunca valores).

import { createHash } from 'crypto'
import type { LinhaMembro } from '@/lib/members-planilha'

export const DATA_FIELDS = [
  'full_name', 'birth_date', 'birth_state', 'spouse_name', 'children_info',
  'address_street', 'address_complement', 'neighborhood', 'city', 'phone',
  'small_group', 'wants_to_host_group', 'serves_in_ministry',
  'wants_to_serve_other_ministry', 'accepts_communication',
] as const

// Metadados da resposta: o app não edita, então nunca geram conflito
const META_FIELDS = ['source_row_id', 'submitted_at'] as const

type Field = typeof DATA_FIELDS[number] | typeof META_FIELDS[number]
export type Snapshot = Partial<Record<Field, unknown>>
type Values = Record<string, unknown>

// A coluna sheet_snapshot e jsonb: so um objeto vale como copia anterior. Qualquer outra coisa (texto, numero, lista)
// equivale a nao ter copia, e a proxima execucao so regrava o snapshot, sem tocar nos dados.
export function snapshotDoBanco(j: unknown): Snapshot | null {
  return typeof j === 'object' && j !== null && !Array.isArray(j) ? (j as Snapshot) : null
}

export function toSnapshot(row: LinhaMembro): Snapshot {
  const snap: Snapshot = {}
  for (const f of [...DATA_FIELDS, ...META_FIELDS]) snap[f] = row[f]
  return snap
}

const same = (a: unknown, b: unknown) => (a ?? null) === (b ?? null)

// Com e-mail repetido vale só a resposta mais recente (empate ou sem carimbo: a linha de baixo)
export function latestByEmail<T extends LinhaMembro>(rows: T[]): T[] {
  const time = (r: T) => (r.submitted_at ? Date.parse(r.submitted_at) : 0)
  const byEmail = new Map<string, T>()
  for (const r of rows) {
    const current = byEmail.get(r.email!)
    if (!current || time(r) >= time(current)) byEmail.set(r.email!, r)
  }
  return [...byEmail.values()]
}

export function mergeMember(db: Values & { sheet_snapshot?: Snapshot | null; app_locked_fields?: string[] | null }, sheet: Snapshot) {
  const locked = new Set(db.app_locked_fields ?? [])
  const ignored: string[] = []
  const changes: Values = {}
  const replaced: Values = {}
  const applied: Values = {}
  const previous = db.sheet_snapshot
  let snapshotChanged = !previous

  // Sem cópia anterior (primeira execução): só registra a cópia, não toca nos dados
  if (previous) {
    for (const f of [...DATA_FIELDS, ...META_FIELDS]) {
      if (same(sheet[f], previous[f])) continue
      snapshotChanged = true
      const isData = (DATA_FIELDS as readonly string[]).includes(f)
      // submitted_at volta do banco em outro formato; é metadado, grava direto
      if (same(db[f], sheet[f])) continue
      // Travado no app: a planilha não escreve (nem gera conflito); o snapshot segue atualizado
      if (isData && locked.has(f)) { ignored.push(f); continue }
      changes[f] = sheet[f] ?? null
      if (isData && !same(db[f], previous[f])) {
        replaced[f] = db[f] ?? null
        applied[f] = sheet[f] ?? null
      }
    }
  }

  return {
    changes,
    snapshotChanged,
    ignored,
    dataChanged: Object.keys(changes).some(f => (DATA_FIELDS as readonly string[]).includes(f)),
    conflict: Object.keys(replaced).length ? { old_data: replaced, new_data: applied } : null,
  }
}

// Lista de bloqueio (members_bloqueados): sha256 hex de lower(btrim(email)). Mesma regra de public.email_block_hash no banco.
export function emailBlockHash(email: string): string {
  return createHash('sha256').update(email.trim().toLowerCase()).digest('hex')
}

// Separa as linhas da planilha cujo e-mail esta bloqueado (membro anonimizado). So devolve a contagem:
// nada do bloqueado (nem o e-mail) segue adiante, e o sync nao cria nem atualiza essas linhas.
export function splitBlocked<T extends { email?: string | null }>(rows: T[], blocked: ReadonlySet<string>) {
  const allowed: T[] = []
  let blockedCount = 0
  for (const r of rows) {
    if (r.email && blocked.has(emailBlockHash(r.email))) blockedCount++
    else allowed.push(r)
  }
  return { allowed, blockedCount }
}
