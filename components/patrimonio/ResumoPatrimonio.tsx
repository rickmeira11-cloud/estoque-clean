'use client'
import Card from '@/components/ui/Card'
import { fmtBRL } from '@/lib/formato-moeda'
import { valorAtual, valorAquisicaoTotal } from '@/lib/patrimonio-calc'
import type { Patrimonio } from '@/lib/patrimonio/tipos'

export default function ResumoPatrimonio({ items }: { items: Patrimonio[] }) {
  const totalAquisicao = items.reduce((s, p) => s + valorAquisicaoTotal(p), 0)
  const totalAtual = items.reduce((s, p) => s + valorAtual(p), 0)
  return (
    <div className="ui-form-grid ui-mb">
      <Card>
        <div className="ui-stat-label">Total de bens</div>
        <div className="ui-stat-value">{items.length}</div>
      </Card>
      <Card>
        <div className="ui-stat-label">Valor de aquisição</div>
        <div className="ui-stat-value" style={{ color: 'var(--ok)' }}>{fmtBRL(totalAquisicao)}</div>
      </Card>
      <Card>
        <div className="ui-stat-label">Valor atual (depreciado)</div>
        <div className="ui-stat-value" style={{ color: 'var(--low)' }}>{fmtBRL(totalAtual)}</div>
      </Card>
    </div>
  )
}
