'use client'
import { todayInSaoPaulo, daysBetween } from '@/lib/datas'
import type { AvisoManutencao, EmprestimoAberto } from '@/lib/patrimonio/tipos'

const dataBR = (d: string) => new Date(d + 'T12:00:00').toLocaleDateString('pt-BR')

// Alertas no topo da lista: empréstimos vencidos/a vencer e manutenções vencidas/próximas
export default function AlertasPatrimonio({ emprestimos, manutAvisos }: { emprestimos: EmprestimoAberto[]; manutAvisos: AvisoManutencao[] }) {
  return (
    <>
      {/* Alertas de emprestimos pendentes */}
      {emprestimos.length > 0 && (() => {
        const hoje = todayInSaoPaulo()
        const vencidos = emprestimos.filter(e => e.expected_return_date && e.expected_return_date < hoje)
        const proximos = emprestimos.filter(e => {
          if (!e.expected_return_date) return false
          const diff = daysBetween(hoje, e.expected_return_date)
          return diff >= 0 && diff <= 7
        })
        if (vencidos.length === 0 && proximos.length === 0 && emprestimos.length === 0) return null
        return (
          <>
            {vencidos.length > 0 && (
              <div className="ui-alert ui-alert-danger ui-alert-list">
                <strong>{vencidos.length} empréstimo(s) com devolução vencida</strong>
                {vencidos.map(e => (
                  <div key={e.id}>
                    <b>{e.patrimonio?.name}</b> — {e.responsible_person} · venceu em {dataBR(e.expected_return_date!)}
                  </div>
                ))}
              </div>
            )}
            {proximos.length > 0 && (
              <div className="ui-alert ui-alert-warning ui-alert-list">
                <strong>{proximos.length} devolução(ões) nos próximos 7 dias</strong>
                {proximos.map(e => (
                  <div key={e.id}>
                    <b>{e.patrimonio?.name}</b> — {e.responsible_person} · devolver até {dataBR(e.expected_return_date!)}
                  </div>
                ))}
              </div>
            )}
          </>
        )
      })()}

      {/* Alertas de manutenção a vencer/vencida (next_maintenance_date da manutenção mais recente) */}
      {manutAvisos.length > 0 && (() => {
        const hoje = todayInSaoPaulo()
        const dias = (d: string) => daysBetween(hoje, d)
        const vencidas = manutAvisos.filter(m => m.next_maintenance_date! < hoje)
        const proximas = manutAvisos.filter(m => {
          const diff = dias(m.next_maintenance_date!)
          return diff >= 0 && diff <= 30
        })
        if (vencidas.length === 0 && proximas.length === 0) return null
        return (
          <>
            {vencidas.length > 0 && (
              <div className="ui-alert ui-alert-danger ui-alert-list">
                <strong>{vencidas.length} manutenção(ões) vencida(s)</strong>
                {vencidas.map(m => (
                  <div key={m.patrimonio_id}>
                    <b>{m.patrimonio?.name}</b> · prevista {dataBR(m.next_maintenance_date!)} ({Math.abs(dias(m.next_maintenance_date!))} dias atrás)
                  </div>
                ))}
              </div>
            )}
            {proximas.length > 0 && (
              <div className="ui-alert ui-alert-warning ui-alert-list">
                <strong>{proximas.length} manutenção(ões) nos próximos 30 dias</strong>
                {proximas.map(m => (
                  <div key={m.patrimonio_id}>
                    <b>{m.patrimonio?.name}</b> · até {dataBR(m.next_maintenance_date!)} {dias(m.next_maintenance_date!) === 0 ? '(hoje)' : `(em ${dias(m.next_maintenance_date!)} dias)`}
                  </div>
                ))}
              </div>
            )}
          </>
        )
      })()}
    </>
  )
}
