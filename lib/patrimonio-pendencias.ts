// Bens com manutenção ou devolução vencida. Só o nome do bem: sem responsável (LGPD).
export type PendenciaBem = { bem: string; motivo: 'manutencao' | 'devolucao'; dias: number }

// "YYYY-MM-DD" como dia local (new Date('YYYY-MM-DD') seria UTC e erraria o dia no Brasil)
function diaLocal(s: string): number {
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
