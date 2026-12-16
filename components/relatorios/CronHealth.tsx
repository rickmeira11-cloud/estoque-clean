'use client'
import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { JOBS, situacao, type JobName, type RunStatus } from '@/lib/cron-log'
import Card from '@/components/ui/Card'

type Run = { id: number; job: JobName; trigger: string; status: RunStatus; started_at: string; error: string | null; summary: Record<string, unknown> | null }

const ROTULO = { ok: 'OK', warning: 'Com aviso', error: 'Falhou', atrasado: 'Atrasado', nunca: 'Nunca rodou' } as const
const CLASSE = { ok: 'ui-badge-success', warning: 'ui-badge-warning', error: 'ui-badge-danger', atrasado: 'ui-badge-warning', nunca: 'ui-badge-neutral' } as const

const fmt = (iso: string) => new Date(iso).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })

function resumo(s: Record<string, unknown> | null) {
  if (!s) return ''
  return Object.entries(s).filter(([k]) => k !== 'ok').map(([k, v]) => `${k}: ${typeof v === 'object' ? JSON.stringify(v) : String(v)}`).join(' · ')
}

export default function CronHealth() {
  const [runs, setRuns] = useState<Run[] | null>(null)

  useEffect(() => {
    createClient().from('cron_runs').select('id,job,trigger,status,started_at,error,summary')
      .order('started_at', { ascending: false }).limit(60)
      .then(({ data }) => setRuns((data as Run[]) || []))
  }, [])

  if (!runs) return <div className="skeleton" style={{ height: '120px', borderRadius: '8px' }} />

  const jobs = Object.keys(JOBS) as JobName[]
  const pior = jobs.map(j => situacao(runs.find(r => r.job === j) || null)).filter(s => s !== 'ok')

  return (
    <Card>
      <div className="ui-panel-head">
        <span className="ui-panel-title">Saúde das rotinas automáticas</span>
        <span className="ui-hint" style={{ margin: 0 }}>{pior.length ? `${pior.length} precisa(m) de atenção` : 'Tudo em dia'}</span>
      </div>
      <div style={{ overflowX: 'auto' }}>
        <table className="ui-plain-table" style={{ width: '100%' }}>
          <thead><tr><th>Rotina</th><th>Última execução</th><th>Situação</th><th>Detalhe</th></tr></thead>
          <tbody>
            {jobs.map(j => {
              const last = runs.find(r => r.job === j) || null
              const sit = situacao(last)
              return (
                <tr key={j}>
                  <td>{JOBS[j].label}<div className="ui-hint" style={{ margin: 0 }}>{JOBS[j].schedule}</div></td>
                  <td>{last ? fmt(last.started_at) + (last.trigger === 'manual' ? ' (manual)' : '') : '—'}</td>
                  <td><span className={'ui-badge ' + CLASSE[sit]}>{ROTULO[sit]}</span></td>
                  <td style={{ maxWidth: 360 }}>{last?.error || resumo(last?.summary ?? null) || (sit === 'nunca' ? 'Aparece após a primeira execução depois desta atualização.' : '')}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      {runs.length > 0 && (
        <details style={{ marginTop: 'var(--space-3)' }}>
          <summary className="ui-hint" style={{ cursor: 'pointer' }}>Histórico recente ({Math.min(runs.length, 15)})</summary>
          <table className="ui-plain-table" style={{ width: '100%', marginTop: 'var(--space-2)' }}>
            <tbody>
              {runs.slice(0, 15).map(r => (
                <tr key={r.id}><td>{fmt(r.started_at)}</td><td>{JOBS[r.job]?.label}</td><td><span className={'ui-badge ' + CLASSE[r.status]}>{ROTULO[r.status]}</span></td><td>{r.error || resumo(r.summary)}</td></tr>
              ))}
            </tbody>
          </table>
        </details>
      )}
    </Card>
  )
}
