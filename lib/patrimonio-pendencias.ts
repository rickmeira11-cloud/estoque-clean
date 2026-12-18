// Bens com manutenção ou devolução vencida. Só o nome do bem: sem responsável (LGPD).
export type PendenciaBem = { bem: string; motivo: 'manutencao' | 'devolucao'; dias: number }

// "YYYY-MM-DD" como dia local (new Date('YYYY-MM-DD') seria UTC e erraria o dia no Brasil)
export function diaLocal(s: string): number {
  const [y, m, d] = s.slice(0, 10).split('-').map(Number)
  return new Date(y, m - 1, d).getTime()
}

export function pendenciasPatrimonio(
  manutencoes: { next_maintenance_date: string | null; patrimonio?: { name?: string | null } | null }[],
  emprestimos: { expected_return_date: string | null; patrimonio?: { name?: string | null } | null }[],
  agora: Date = new Date(),
): PendenciaBem[] {
  const hoje = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate()).getTime()
  const atraso = (data: string | null) => (data ? Math.round((hoje - diaLocal(data)) / 86400000) : 0)
  const out: PendenciaBem[] = []
  for (const m of manutencoes) {
    const dias = atraso(m.next_maintenance_date)
    if (dias > 0) out.push({ bem: m.patrimonio?.name || '(sem nome)', motivo: 'manutencao', dias })
  }
  for (const e of emprestimos) {
    const dias = atraso(e.expected_return_date)
    if (dias > 0) out.push({ bem: e.patrimonio?.name || '(sem nome)', motivo: 'devolucao', dias })
  }
  return out.sort((a, b) => b.dias - a.dias || a.bem.localeCompare(b.bem, 'pt-BR'))
}

// Bens a regularizar (mesma regra de pendencias_base no banco): texto vazio ou so espacos conta como falta;
// "sem local" so se nao ha localizacao fisica E nao ha local cadastrado (location_id).
export type BemRegularizar = {
  acquisition_value?: number | null; nfe_key?: string | null; nfe_file_path?: string | null
  physical_location?: string | null; location_id?: string | null
}
const vazio = (v: string | null | undefined) => !v || v.trim() === ''

// "Sem nota fiscal": nem chave nem arquivo da NF (vazio ou só espaços conta como falta)
export const semNotaFiscal = (b: Pick<BemRegularizar, 'nfe_key' | 'nfe_file_path'>): boolean => vazio(b.nfe_key) && vazio(b.nfe_file_path)

// "Sem local": sem localização física (vazio ou só espaços) E sem local cadastrado (location_id)
export const semLocalizacao = (b: Pick<BemRegularizar, 'physical_location' | 'location_id'>): boolean => vazio(b.physical_location) && !b.location_id

export function bensARegularizar(bens: BemRegularizar[]): { semNF: number; semValor: number; semLocal: number; total: number } {
  const semNF = semNotaFiscal
  const semValor = (b: BemRegularizar) => b.acquisition_value == null
  const semLocal = semLocalizacao
  return {
    semNF: bens.filter(semNF).length,
    semValor: bens.filter(semValor).length,
    semLocal: bens.filter(semLocal).length,
    total: bens.filter(b => semNF(b) || semValor(b) || semLocal(b)).length,
  }
}

// Cartões do Dashboard (devoluções e manutenções). Tudo pelo DIA LOCAL: new Date('YYYY-MM-DD') seria meia-noite UTC
// e, no Brasil, trataria o que vence hoje como já vencido.
const diasAte = (data: string, agora: Date): number =>
  Math.round((diaLocal(data) - new Date(agora.getFullYear(), agora.getMonth(), agora.getDate()).getTime()) / 86400000)

// Empréstimos com devolução prevista antes de hoje (hoje ainda não é atraso)
export function contarDevolucoesVencidas(emprestimos: { expected_return_date: string | null }[], agora: Date = new Date()): number {
  return emprestimos.filter(e => e.expected_return_date && diasAte(e.expected_return_date, agora) < 0).length
}

// Manutenções: vencidas (antes de hoje) e próximas (de hoje até 30 dias à frente, inclusive)
export function contarManutencoes(avisos: { next_maintenance_date: string | null }[], agora: Date = new Date()): { vencidas: number; proximas: number } {
  const dias = avisos.filter(m => m.next_maintenance_date).map(m => diasAte(m.next_maintenance_date as string, agora))
  return { vencidas: dias.filter(d => d < 0).length, proximas: dias.filter(d => d >= 0 && d <= 30).length }
}
