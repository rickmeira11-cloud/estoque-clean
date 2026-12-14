import type { ReactNode } from 'react'

export type StatusTone = 'success' | 'warning' | 'danger' | 'info' | 'neutral'

export default function StatusBadge({ tone = 'neutral', children }: { tone?: StatusTone; children: ReactNode }) {
  return <span className={`ui-badge ui-badge-${tone}`}>{children}</span>
}

// O par mais comum, para todas as telas usarem o mesmo texto e a mesma cor
export function ActiveBadge({ active, on = 'Ativo', off = 'Inativo' }: { active: boolean; on?: string; off?: string }) {
  return <StatusBadge tone={active ? 'success' : 'neutral'}>{active ? on : off}</StatusBadge>
}

