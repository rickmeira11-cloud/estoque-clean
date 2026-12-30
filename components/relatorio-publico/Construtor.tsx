'use client'
import { useMemo, useState } from 'react'
import Button from '@/components/ui/Button'
import Modal from '@/components/ui/Modal'
import CartaoVisao from './CartaoVisao'
import { FONTES, linhasDa, visaoValida, type Visao, type Visual } from '@/lib/relatorio-publico/visoes'
import type { Relatorio } from '@/lib/relatorio-publico/filtros'

const VISUAIS: { id: Visual; rotulo: string }[] = [{ id: 'barras', rotulo: 'Barras' }, { id: 'linha', rotulo: 'Linha' }, { id: 'tabela', rotulo: 'Tabela' }]

/** Personalizar: o que ver, agrupar por, medidas e formato. Mostra a previa ao vivo e adiciona ao painel. */
export default function Construtor({ fontes, dados, onAdicionar, onClose }: {
  fontes: Relatorio[]; dados: Partial<Record<Relatorio, unknown>>; onAdicionar: (v: Omit<Visao, 'id'>) => void; onClose: () => void
}) {
  const [fonte, setFonte] = useState<Relatorio>(fontes[0])
  const [dimensao, setDimensao] = useState(FONTES[fontes[0]].dimensoes[0].key)
  const [medidas, setMedidas] = useState<string[]>(FONTES[fontes[0]].dimensoes[0].padrao)
  const [visual, setVisual] = useState<Visual>(FONTES[fontes[0]].dimensoes[0].visualPadrao)

  const dim = FONTES[fonte].dimensoes.find(d => d.key === dimensao) ?? FONTES[fonte].dimensoes[0]
  const linhas = useMemo(() => linhasDa(fonte, dim.key, dados[fonte]), [fonte, dim.key, dados])
  const candidato = { fonte, dimensao: dim.key, medidas, visual }

  function trocarFonte(f: Relatorio) {
    const d = FONTES[f].dimensoes[0]
    setFonte(f); setDimensao(d.key); setMedidas(d.padrao); setVisual(d.visualPadrao)
  }
  function trocarDimensao(k: string) {
    const d = FONTES[fonte].dimensoes.find(x => x.key === k) ?? dim
    setDimensao(d.key); setMedidas(d.padrao); setVisual(d.visualPadrao)
  }

  return (
    <Modal title="Personalizar" subtitle="Monte uma visão: o que ver, como agrupar e como mostrar." onClose={onClose} maxWidth="720px"
      footer={close => <>
        <Button onClick={close}>Cancelar</Button>
        <Button variant="primary" disabled={!visaoValida(candidato)} onClick={() => { onAdicionar(candidato); onClose() }}>Adicionar ao painel</Button>
      </>}>
      <div className="ui-form-grid">
        <div>
          <label className="ui-label" htmlFor="c-fonte">O que ver</label>
          <select id="c-fonte" value={fonte} onChange={e => trocarFonte(e.target.value as Relatorio)}>
            {fontes.map(f => <option key={f} value={f}>{FONTES[f].rotulo}</option>)}
          </select>
        </div>
        <div>
          <label className="ui-label" htmlFor="c-dim">Agrupar por</label>
          <select id="c-dim" value={dim.key} onChange={e => trocarDimensao(e.target.value)}>
            {FONTES[fonte].dimensoes.map(d => <option key={d.key} value={d.key}>{d.label}</option>)}
          </select>
        </div>
        <div>
          <span className="ui-label">Medidas</span>
          {dim.medidas.map(md => (
            <label key={md.key} className="ui-check">
              <input type="checkbox" checked={medidas.includes(md.key)} onChange={e => setMedidas(s => e.target.checked ? [...s, md.key] : s.filter(k => k !== md.key))} />
              {md.label}
            </label>
          ))}
        </div>
        <div>
          <span className="ui-label">Mostrar como</span>
          <div className="ui-segment" style={{ display: 'inline-flex' }} role="group" aria-label="Mostrar como">
            {VISUAIS.map(v => <button key={v.id} type="button" aria-pressed={visual === v.id} onClick={() => setVisual(v.id)}>{v.rotulo}</button>)}
          </div>
        </div>
      </div>
      <div className="ui-divider">
        <div className="ui-sub-title" style={{ marginBottom: 8 }}>Prévia</div>
        <CartaoVisao {...candidato} linhas={linhas} />
      </div>
    </Modal>
  )
}
