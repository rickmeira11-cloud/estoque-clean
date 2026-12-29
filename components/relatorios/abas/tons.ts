import type { StatusTone } from '@/components/ui/StatusBadge'

// Cor de status (token) → tom do StatusBadge
export function toneOf(c: string): StatusTone {
  return c.includes('--ok') ? 'success' : c.includes('--low') ? 'warning' : c.includes('--empty') ? 'danger' : c.includes('--info') ? 'info' : 'neutral'
}
