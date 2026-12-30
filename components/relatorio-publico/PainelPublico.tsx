'use client'
// Pagina publica de relatorios (link secreto). Layout A: painel com chips de filtro; layout B: botao Personalizar (construtor).
// O token vem do fragmento da URL (#...) e so sai daqui no corpo do POST; nunca vai para a URL de requisicao, para o
// armazenamento do navegador nem para o console.
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import Button from '@/components/ui/Button'
import Card from '@/components/ui/Card'
import CartaoVisao from './CartaoVisao'
import Construtor from './Construtor'
import { consultar } from '@/lib/relatorio-publico/cliente'
import type { Meta } from '@/lib/relatorio-publico/dados'
import { RELATORIOS, type Relatorio } from '@/lib/relatorio-publico/filtros'
import { FONTES, kpisDe, linhasDa, OPCOES_PERIODO, periodoDe, type OpcaoPeriodo, type Visao, type Visual } from '@/lib/relatorio-publico/visoes'
import { todayInSaoPaulo } from '@/lib/datas'

const COM_PERIODO: Relatorio[] = ['estoque_movimentacoes', 'presenca_cultos', 'igreja_eventos']
type Fase = 'carregando' | 'ok' | 'indisponivel' | 'erro'
type Ajuste = { dimensao: string; visual: Visual }
const fmtData = (iso: string) => new Date(iso).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' })

export default function PainelPublico() {
  // Fragmento da URL (#token): so existe no navegador. `montado` evita decidir antes de hidratar.
  const montado = useSyncExternalStore(() => () => {}, () => true, () => false)
  const hash = useSyncExternalStore(
    cb => { window.addEventListener('hashchange', cb); return () => window.removeEventListener('hashchange', cb) },
    () => window.location.hash.slice(1), () => '')
  const token: string | null = hash || null
  const [faseConsulta, setFase] = useState<Fase>('carregando')
  const [meta, setMeta] = useState<Meta | null>(null)
  const [dados, setDados] = useState<Partial<Record<Relatorio, unknown>>>({})
  const [falhas, setFalhas] = useState<Relatorio[]>([])
  const [periodo, setPeriodo] = useState<OpcaoPeriodo>('mes')
  const [ocultos, setOcultos] = useState<Relatorio[]>([])
  const [ajustes, setAjustes] = useState<Partial<Record<Relatorio, Ajuste>>>({})
  const [visoes, setVisoes] = useState<Visao[]>([])
  const [construtor, setConstrutor] = useState(false)
  const [rodada, setRodada] = useState(0)
  const [atualizadoEm, setAtualizadoEm] = useState<Date | null>(null)
  const primeiraRodadaDoPeriodo = useRef(true)

  useEffect(() => {
    if (!token) return
    let vivo = true
    consultar(token, 'indice').then(r => {
      if (!vivo) return
      if (r.estado === 'ok') { setMeta(r.meta); setFase('ok'); document.title = `${r.meta.igreja} — Relatórios` }
      else setFase(r.estado)
    })
    return () => { vivo = false }
  }, [token, rodada])

  const carregar = useCallback(async (rel: Relatorio, op: OpcaoPeriodo) => {
    if (!token) return
    const r = await consultar(token, rel, COM_PERIODO.includes(rel) ? periodoDe(op, todayInSaoPaulo()) : undefined)
    if (r.estado === 'ok') {
      setDados(d => ({ ...d, [rel]: r.dados })); setFalhas(f => f.filter(x => x !== rel)); setAtualizadoEm(new Date())
    } else if (r.estado === 'indisponivel') setFase('indisponivel') // revogado ou expirado durante a visita
    else setFalhas(f => (f.includes(rel) ? f : [...f, rel]))
  }, [token])

  // Sem token no endereco: indisponivel, sem chamar a rota
  const fase: Fase = !montado ? 'carregando' : !token ? 'indisponivel' : faseConsulta
  // Na ordem do catálogo (estoque, patrimônio, cultos, Igreja), não na ordem em que o link foi marcado
  const escopo = RELATORIOS.filter(r => (meta?.escopo ?? []).includes(r))

  useEffect(() => { // abriu ou atualizou: le todos os relatorios liberados
    if (fase === 'ok' && meta) escopo.forEach(rel => { void carregar(rel, periodo) })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [meta, rodada])

  useEffect(() => { // trocou o periodo: so os relatorios que usam periodo
    if (primeiraRodadaDoPeriodo.current) { primeiraRodadaDoPeriodo.current = false; return }
    if (fase === 'ok') escopo.filter(r => COM_PERIODO.includes(r)).forEach(rel => { void carregar(rel, periodo) })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [periodo])

  if (fase === 'carregando') return <div className="ui-page"><Card className="ui-empty" role="status">Carregando relatórios...</Card></div>
  if (fase === 'indisponivel' || fase === 'erro') {
    return (
      <div className="ui-page" style={{ maxWidth: 520, margin: '12vh auto 0' }}>
        <Card style={{ padding: 24, textAlign: 'center' }} role="alert">
          <h1 className="ui-title" style={{ fontSize: 20 }}>{fase === 'erro' ? 'Não foi possível carregar' : 'Link indisponível'}</h1>
          <p className="ui-description">
            {fase === 'erro' ? 'Houve um problema temporário. Tente de novo em instantes.'
              : 'Este link não está disponível. Ele pode ter expirado ou sido desativado. Peça um novo a quem o enviou.'}
          </p>
          {fase === 'erro' && <Button variant="primary" onClick={() => { setFase('carregando'); setRodada(r => r + 1) }}>Tentar de novo</Button>}
        </Card>
      </div>
    )
  }

  const visiveis = escopo.filter(r => !ocultos.includes(r))
  const temPeriodo = escopo.some(r => COM_PERIODO.includes(r))
  const ajusteDe = (rel: Relatorio): Ajuste => ajustes[rel] ?? { dimensao: FONTES[rel].dimensoes[0].key, visual: FONTES[rel].dimensoes[0].visualPadrao }

  return (
    <main className="ui-page ui-page-wide" style={{ maxWidth: 1200, margin: '0 auto', padding: '24px 20px 48px' }}>
      <header className="ui-page-head">
        <div>
          <h1 className="ui-title">{meta!.igreja}</h1>
          <p className="ui-description">{meta!.nome} · link válido até {fmtData(meta!.expira_em)}{atualizadoEm ? ` · atualizado às ${atualizadoEm.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}` : ''}</p>
        </div>
        <div className="ui-head-actions">
          <Button icon="sync" onClick={() => setRodada(r => r + 1)}>Atualizar</Button>
          <Button variant="primary" icon="fields" onClick={() => setConstrutor(true)}>Personalizar</Button>
        </div>
      </header>

      <div className="ui-stack ui-mb">
        {temPeriodo && (
          <div role="group" aria-label="Período" style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
            <span className="ui-sub-title">Período</span>
            {OPCOES_PERIODO.map(o => <button key={o.id} type="button" className="ui-pill" aria-pressed={periodo === o.id} onClick={() => setPeriodo(o.id)}>{o.rotulo}</button>)}
          </div>
        )}
        {escopo.length > 1 && (
          <div role="group" aria-label="Relatórios" style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
            <span className="ui-sub-title">Mostrar</span>
            {escopo.map(r => (
              <button key={r} type="button" className="ui-pill" aria-pressed={!ocultos.includes(r)}
                onClick={() => setOcultos(o => (o.includes(r) ? o.filter(x => x !== r) : [...o, r]))}>{FONTES[r].rotulo}</button>
            ))}
          </div>
        )}
      </div>

      <div className="ui-stack">
        {visiveis.map(rel => {
          const fonte = FONTES[rel], a = ajusteDe(rel), dim = fonte.dimensoes.find(d => d.key === a.dimensao) ?? fonte.dimensoes[0]
          const d = dados[rel]
          return (
            <Card key={rel} className="ui-panel" aria-label={fonte.rotulo}>
              <div className="ui-panel-head" style={{ flexWrap: 'wrap' }}>
                <h2 className="ui-panel-title">{fonte.rotulo}</h2>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', minWidth: 0 }}>
                  {fonte.dimensoes.length > 1 && (
                    <div role="group" aria-label={`Agrupar ${fonte.rotulo} por`} style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                      {fonte.dimensoes.map(x => (
                        <button key={x.key} type="button" className="ui-pill" aria-pressed={dim.key === x.key}
                          onClick={() => setAjustes(s => ({ ...s, [rel]: { dimensao: x.key, visual: x.visualPadrao } }))}>{x.label}</button>
                      ))}
                    </div>
                  )}
                  <div className="ui-segment" role="group" aria-label={`Formato de ${fonte.rotulo}`}>
                    <button type="button" aria-pressed={a.visual !== 'tabela'} onClick={() => setAjustes(s => ({ ...s, [rel]: { dimensao: dim.key, visual: dim.visualPadrao === 'tabela' ? 'barras' : dim.visualPadrao } }))}>Gráfico</button>
                    <button type="button" aria-pressed={a.visual === 'tabela'} onClick={() => setAjustes(s => ({ ...s, [rel]: { dimensao: dim.key, visual: 'tabela' } }))}>Tabela</button>
                  </div>
                </div>
              </div>
              <div style={{ padding: '16px 20px 20px' }}>
                {falhas.includes(rel) ? (
                  <div className="ui-alert ui-alert-danger" role="alert">Não foi possível carregar este relatório. <Button size="sm" onClick={() => { void carregar(rel, periodo) }}>Tentar de novo</Button></div>
                ) : d === undefined ? <div className="ui-empty" role="status">Carregando...</div> : (<>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 16, marginBottom: 16 }}>
                    {kpisDe(rel, d).map(k => <div key={k.rotulo}><div className="ui-stat-label">{k.rotulo}</div><div className="ui-stat-value">{k.valor}</div></div>)}
                  </div>
                  <CartaoVisao fonte={rel} dimensao={dim.key} medidas={(a.visual === 'tabela' ? dim.medidas.map(x => x.key) : dim.padrao)} visual={a.visual} linhas={linhasDa(rel, dim.key, d)} />
                </>)}
              </div>
            </Card>
          )
        })}

        {visoes.map(v => (
          <Card key={v.id} className="ui-panel" aria-label="Visão personalizada">
            <div className="ui-panel-head" style={{ flexWrap: 'wrap' }}>
              <h2 className="ui-panel-title">{FONTES[v.fonte].rotulo} por {FONTES[v.fonte].dimensoes.find(x => x.key === v.dimensao)?.label.toLowerCase()}</h2>
              <Button size="sm" icon="close" onClick={() => setVisoes(s => s.filter(x => x.id !== v.id))}>Remover</Button>
            </div>
            <div style={{ padding: '16px 20px 20px' }}>
              {dados[v.fonte] === undefined ? <div className="ui-empty" role="status">Carregando...</div>
                : <CartaoVisao fonte={v.fonte} dimensao={v.dimensao} medidas={v.medidas} visual={v.visual} linhas={linhasDa(v.fonte, v.dimensao, dados[v.fonte])} />}
            </div>
          </Card>
        ))}
      </div>

      <p className="ui-hint" style={{ marginTop: 24 }}>Números agregados: sem nomes de pessoas e sem valores em reais.{escopo.some(r => r.startsWith('igreja_')) && ' Nos relatórios da Igreja, categorias com menos de 5 pessoas aparecem somadas em "Outros".'} Quem tem este link vê estes relatórios; não compartilhe com quem não deve vê-los.</p>

      {construtor && escopo.length > 0 && (
        <Construtor fontes={escopo} dados={dados} onClose={() => setConstrutor(false)}
          onAdicionar={v => setVisoes(s => [...s, { ...v, id: `${Date.now()}-${s.length}` }])} />
      )}
    </main>
  )
}
