'use client'
import dynamic from 'next/dynamic'
import { formatarNumero, FONTES, type Linha, type Visual, type Medida } from '@/lib/relatorio-publico/visoes'
import type { Relatorio } from '@/lib/relatorio-publico/filtros'

// O grafico (Recharts) carrega so no navegador e so quando ha algo para desenhar
const Grafico = dynamic(() => import('./Grafico'), { ssr: false, loading: () => <div className="ui-empty" style={{ height: 260 }}>Carregando gráfico...</div> })

export function TabelaDados({ linhas, medidas, rotuloNome }: { linhas: Linha[]; medidas: Medida[]; rotuloNome: string }) {
  return (
    <div style={{ overflowX: 'auto' }}>
      <table className="ui-plain-table">
        <thead><tr><th scope="col">{rotuloNome}</th>{medidas.map(md => <th key={md.key} scope="col" style={{ textAlign: 'right' }}>{md.label}</th>)}</tr></thead>
        <tbody>{linhas.map((l, i) => (
          <tr key={i}><th scope="row" style={{ textAlign: 'left', fontWeight: 400, textTransform: 'none', letterSpacing: 0, fontSize: 'var(--fs-body)', color: 'var(--text-1)' }}>{l.nome}</th>
            {medidas.map(md => <td key={md.key} style={{ textAlign: 'right', fontFamily: 'var(--font-mono)' }}>{formatarNumero(typeof l[md.key] === 'number' ? (l[md.key] as number) : null)}</td>)}</tr>
        ))}</tbody>
      </table>
    </div>
  )
}

/** Uma visao: grafico de barras, de linha ou tabela, a partir das linhas ja montadas. */
export default function CartaoVisao({ fonte, dimensao, medidas, visual, linhas }: { fonte: Relatorio; dimensao: string; medidas: string[]; visual: Visual; linhas: Linha[] }) {
  const dim = FONTES[fonte].dimensoes.find(d => d.key === dimensao)
  const ms = (dim?.medidas ?? []).filter(md => medidas.includes(md.key))
  if (!dim || ms.length === 0) return null
  if (linhas.length === 0) return <div className="ui-empty" role="status">Sem dados neste período.</div>
  return visual === 'tabela'
    ? <TabelaDados linhas={linhas} medidas={ms} rotuloNome={dim.label} />
    : <Grafico linhas={linhas} medidas={ms} tipo={visual} />
}
