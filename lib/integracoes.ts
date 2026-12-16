import { situacao, type RunStatus } from '@/lib/cron-log'

export const INTEGRACOES = [
  { job: 'events-sync', nome: 'Calendário da igreja', desc: 'eventos do calendário' },
  { job: 'members-sync', nome: 'Planilha de membros', desc: 'cadastros da planilha' },
] as const

export type IntegracaoRun = { job: string; status: RunStatus; started_at: string } | null

export function tempoAtras(iso: string, agora: Date = new Date()): string {
  const h = Math.floor((agora.getTime() - Date.parse(iso)) / 3600000)
  if (h < 1) return 'há menos de 1 hora'
  if (h < 24) return `há ${h} ${h === 1 ? 'hora' : 'horas'}`
  const d = Math.floor(h / 24)
  return `há ${d} ${d === 1 ? 'dia' : 'dias'}`
}

// Texto em linguagem simples, sem detalhes técnicos nem dados pessoais
export function statusIntegracao(run: IntegracaoRun, agora: Date = new Date()): { ok: boolean; titulo: string; detalhe: string } {
  const s = situacao(run, agora)
  const quando = run ? tempoAtras(run.started_at, agora) : ''
  switch (s) {
    case 'ok': return { ok: true, titulo: 'Sincronizado', detalhe: `Última atualização ${quando}.` }
    case 'warning': return { ok: false, titulo: 'Sincronizou, mas com avisos', detalhe: `Última atualização ${quando}. Avise o responsável pelo sistema.` }
    case 'error': return { ok: false, titulo: 'Não sincronizou', detalhe: `A última tentativa ${quando} falhou. Avise o responsável pelo sistema.` }
    case 'atrasado': return { ok: false, titulo: 'Sem atualizar', detalhe: `Última atualização ${quando}. Deveria atualizar todo dia.` }
    default: return { ok: false, titulo: 'Sem registro ainda', detalhe: 'Ainda não há registro de sincronização.' }
  }
}
