'use client'
import Card from '@/components/ui/Card'
import Icon from '@/components/ui/Icon'
import type { GrupoEvento } from '@/lib/relatorios/saidas'

type Props = {
  rows: GrupoEvento[]
  loading: boolean
  period: string
  setPeriod: (v: string) => void
}

export default function EventosTab({ rows, loading, period, setPeriod }: Props) {
  return (
    <div>
      <div style={{ display:'flex', gap:'8px', marginBottom:'16px', flexWrap:'wrap', alignItems:'center' }}>
        <span style={{ fontSize:'13px', color:'var(--text-2)' }}>Período:</span>
        {[{v:'30',l:'30 dias'},{v:'90',l:'3 meses'},{v:'365',l:'1 ano'}].map(o => (
          <button key={o.v} type="button" className="ui-pill" aria-pressed={period===o.v} onClick={() => setPeriod(o.v)}>
            {o.l}
          </button>
        ))}
      </div>
      {loading ? (
        <div className="ui-empty">Carregando...</div>
      ) : rows.length === 0 ? (
        <div className="ui-empty">
          <div style={{ fontSize:'32px', marginBottom:'12px' }}>📅</div>
          <div>Nenhuma saída vinculada a eventos neste período.</div>
          <div style={{ fontSize:'12px', color:'var(--text-3)', marginTop:'6px' }}>Vincule saídas a eventos na tela de Movimentação.</div>
        </div>
      ) : (
        <div style={{ display:'flex', flexDirection:'column', gap:'12px' }}>
          {rows.map((ev, i) => (
            <Card key={i}>
              <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:'12px' }}>
                <div style={{ display:'flex', alignItems:'center', gap:'10px' }}>
                  <div style={{ width:'36px', height:'36px', borderRadius:'8px', background:'var(--brand-dim)', display:'flex', alignItems:'center', justifyContent:'center' }}>
                    <span style={{ display:'inline-flex', color:'var(--brand-light)' }}><Icon name="calendar" size={16}/></span>
                  </div>
                  <div>
                    <div style={{ fontSize:'14px', fontWeight:'600', color:'var(--text-1)' }}>{ev.name}</div>
                    <div style={{ fontSize:'11px', color:'var(--text-3)' }}>
                      {ev.date ? new Date(ev.date + 'T12:00:00').toLocaleDateString('pt-BR', {day:'2-digit',month:'long',year:'numeric'}) : ''}
                      {' · '}{Object.keys(ev.produtos).length} produto(s)
                    </div>
                  </div>
                </div>
                <div style={{ textAlign:'right' }}>
                  <div style={{ fontSize:'22px', fontWeight:'700', color:'var(--empty)', fontFamily:'var(--font-mono)' }}>{ev.total}</div>
                  <div style={{ fontSize:'10px', color:'var(--text-3)' }}>unidades</div>
                </div>
              </div>
              <div style={{ display:'flex', flexWrap:'wrap', gap:'6px' }}>
                {Object.entries(ev.produtos).sort(([,a],[,b]) => b-a).map(([prod, qty]) => (
                  <div key={prod} className="ui-badge ui-badge-neutral">
                    <span style={{ color:'var(--text-1)', fontWeight:'500' }}>{prod}</span>
                    <span style={{ color:'var(--empty)', fontWeight:'700', fontFamily:'var(--font-mono)' }}>-{qty}</span>
                  </div>
                ))}
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  )
}
