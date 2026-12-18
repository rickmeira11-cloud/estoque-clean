'use client'
import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { buscarItens, buscarResumo } from '@/lib/pendencias-api'
import { useProfile } from '@/hooks/useProfile'
import {
  AVISO_GRUPO, LIMITE_ITENS, LIMITE_LISTA_POR_PENDENCIA, TIPOS, agruparPorFaixa, ehPorPendencia, montarGrupos, pendenciasDeBens, tiposParaCarregar,
  type GrupoResumo, type PendenciaItem, type ResumoRow,
} from '@/lib/pendencias'

const panel: React.CSSProperties = { background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: 'var(--radius)', marginBottom: '12px', overflow: 'hidden' }
const FAIXA_COR: Record<string, { bg: string; fg: string }> = {
  vencido: { bg: 'var(--empty-dim)', fg: 'var(--empty)' },
  hoje: { bg: 'var(--low-dim)', fg: 'var(--low)' },
  prox7: { bg: 'var(--bg-3)', fg: 'var(--text-2)' },
  sem_prazo: { bg: 'var(--bg-3)', fg: 'var(--text-3)' },
}

function Pilula({ n, label, faixa }: { n: number; label: string; faixa: string }) {
  if (!n) return null
  const c = FAIXA_COR[faixa]
  return <span style={{ fontSize: '11px', fontWeight: 600, padding: '2px 8px', borderRadius: '99px', background: c.bg, color: c.fg, whiteSpace: 'nowrap' }}>{n} {label.toLowerCase()}</span>
}

type Estado = { status: 'carregando' } | { status: 'erro' } | { status: 'ok'; itens: PendenciaItem[] }

export default function PendenciasPage() {
  const { profile, loading } = useProfile()
  const churchId = profile?.church_id ?? null
  const [resumo, setResumo] = useState<ResumoRow[] | null>(null)
  const [erro, setErro] = useState(false)
  const [abertos, setAbertos] = useState<Record<string, boolean>>({})
  const [itens, setItens] = useState<Record<string, Estado>>({})

  useEffect(() => {
    if (!churchId) return
    let alive = true
    buscarResumo(churchId).then(({ rows, erro }) => {
      if (!alive) return
      if (erro) setErro(true); else setResumo(rows)
    })
    return () => { alive = false }
  }, [churchId])

  // Itens só quando o grupo é aberto: uma chamada por tipo que tem pendência
  const carregarItens = useCallback(async (g: GrupoResumo) => {
    if (!churchId) return
    setItens(s => ({ ...s, [g.id]: { status: 'carregando' } }))
    const respostas = await Promise.all(tiposParaCarregar(g.tipos).map(t => buscarItens(churchId, t.tipo)))
    if (respostas.some(r => r.erro)) { setItens(s => ({ ...s, [g.id]: { status: 'erro' } })); return }
    setItens(s => ({ ...s, [g.id]: { status: 'ok', itens: respostas.flatMap(r => r.itens) } }))
  }, [churchId])

  function alternar(g: GrupoResumo) {
    const abrir = !abertos[g.id]
    setAbertos(a => ({ ...a, [g.id]: abrir }))
    if (abrir && !itens[g.id] && g.qtd > 0) carregarItens(g)
  }

  const grupos = montarGrupos(resumo)

  return (
    <div>
      <div style={{ marginBottom: '20px' }}>
        <h1 style={{ fontSize: '22px', fontWeight: 600, letterSpacing: '-0.02em' }}>Pendências</h1>
        <p style={{ fontSize: '13px', color: 'var(--text-3)', marginTop: '4px' }}>
          {profile?.church?.name ? `${profile.church.name} · ` : ''}o que precisa de atenção, do mais urgente ao que não tem prazo.
        </p>
      </div>

      {(loading || (!resumo && !erro)) && <div className="skeleton" style={{ height: '120px', borderRadius: '12px' }} />}
      {erro && <div role="alert" style={{ ...panel, padding: '16px', fontSize: '13px', color: 'var(--empty)' }}>Não foi possível carregar as pendências. Tente recarregar a página.</div>}

      {resumo && grupos.length === 0 && (
        <div style={{ ...panel, padding: '28px', textAlign: 'center', fontSize: '13px', color: 'var(--text-3)' }}>
          Nenhuma pendência para o seu perfil nesta igreja.
        </div>
      )}

      {grupos.map(g => {
        const aberto = !!abertos[g.id]
        const est = itens[g.id]
        return (
          <section key={g.id} style={panel} aria-label={g.label}>
            <button type="button" onClick={() => alternar(g)} aria-expanded={aberto}
              style={{ width: '100%', display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap', padding: '14px 16px', background: 'transparent', border: 'none', cursor: 'pointer', textAlign: 'left' }}>
              <span style={{ fontSize: '14px', fontWeight: 600, color: 'var(--text-1)', flex: '1 1 140px' }}>{g.label}</span>
              {g.qtd === 0
                ? <span style={{ fontSize: '12px', color: 'var(--text-3)' }}>nada pendente ✓</span>
                : <>
                    <Pilula n={g.vencido} label="vencido" faixa="vencido" />
                    <Pilula n={g.hoje} label="hoje" faixa="hoje" />
                    <Pilula n={g.prox7} label="em 7 dias" faixa="prox7" />
                    <Pilula n={g.semPrazo} label="sem prazo" faixa="sem_prazo" />
                  </>}
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="var(--text-3)" strokeWidth="2" style={{ transform: aberto ? 'rotate(180deg)' : 'none', transition: 'transform 0.15s' }}><path d="M19 9l-7 7-7-7" /></svg>
            </button>

            {aberto && (
              <div style={{ borderTop: '1px solid var(--border)', padding: '12px 16px' }}>
                {AVISO_GRUPO[g.id] && (
                  <div role="note" style={{ fontSize: '12px', color: 'var(--text-2)', background: 'var(--bg-3)', borderRadius: '8px', padding: '8px 12px', marginBottom: '12px' }}>
                    {AVISO_GRUPO[g.id]}
                  </div>
                )}
                {g.qtd === 0 && <div style={{ fontSize: '13px', color: 'var(--text-3)' }}>Tudo em dia neste grupo.</div>}
                {est?.status === 'carregando' && <div className="skeleton" style={{ height: '60px', borderRadius: '8px' }} />}
                {est?.status === 'erro' && <div role="alert" style={{ fontSize: '13px', color: 'var(--empty)' }}>Não foi possível carregar os itens deste grupo.</div>}
                {est?.status === 'ok' && agruparPorFaixa(est.itens.filter(it => !ehPorPendencia(it.tipo))).map(f => (
                  <div key={f.faixa} style={{ marginBottom: '14px' }}>
                    <div style={{ fontSize: '11px', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.06em', color: FAIXA_COR[f.faixa].fg, marginBottom: '4px' }}>{f.label} · {f.items.length}</div>
                    <div style={{ maxHeight: '320px', overflowY: 'auto' }}>
                      {f.items.map((it, i) => {
                        const t = TIPOS[it.tipo]
                        return (
                          <Link key={`${it.tipo}-${it.ref_id ?? 'x'}-${i}`} href={t?.href ?? '/dashboard'}
                            style={{ display: 'flex', justifyContent: 'space-between', gap: '12px', padding: '8px 0', borderTop: i ? '1px solid var(--border)' : 'none', textDecoration: 'none', fontSize: '13px' }}>
                            <span style={{ color: 'var(--text-1)', minWidth: 0 }}>
                              {it.titulo}
                              {it.detalhe && <span style={{ display: 'block', fontSize: '12px', color: 'var(--text-3)' }}>{it.detalhe}</span>}
                            </span>
                            <span style={{ fontSize: '12px', color: 'var(--brand-light)', whiteSpace: 'nowrap', flexShrink: 0 }}>{t?.label ?? it.tipo} →</span>
                          </Link>
                        )
                      })}
                    </div>
                  </div>
                ))}
                {pendenciasDeBens(g.tipos).length > 0 && (
                  <div style={{ marginBottom: '14px' }}>
                    <div style={{ fontSize: '11px', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--text-2)', marginBottom: '4px' }}>Bens a regularizar</div>
                    {pendenciasDeBens(g.tipos).map((t, n) => {
                      const lista = est?.status === 'ok' ? est.itens.filter(it => it.tipo === t.tipo) : []
                      const listar = t.qtd <= LIMITE_LISTA_POR_PENDENCIA
                      return (
                        <div key={t.tipo} style={{ padding: '8px 0', borderTop: n ? '1px solid var(--border)' : 'none' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px', alignItems: 'baseline', fontSize: '13px' }}>
                            <span style={{ color: 'var(--text-1)', fontWeight: 600 }}>{TIPOS[t.tipo].label} <span style={{ color: 'var(--text-3)', fontWeight: 500 }}>· {t.qtd} {t.qtd === 1 ? 'bem' : 'bens'}</span></span>
                            <Link href={TIPOS[t.tipo].href} style={{ fontSize: '12px', color: 'var(--brand-light)', whiteSpace: 'nowrap', textDecoration: 'none' }}>Ver em Patrimônio →</Link>
                          </div>
                          {!listar && <div style={{ fontSize: '12px', color: 'var(--text-3)', marginTop: '2px' }}>São mais de {LIMITE_LISTA_POR_PENDENCIA} bens: veja a lista completa em Patrimônio.</div>}
                          {listar && lista.map((it, i) => (
                            <Link key={`${it.tipo}-${it.ref_id ?? 'x'}-${i}`} href={TIPOS[t.tipo].href} style={{ display: 'block', fontSize: '13px', color: 'var(--text-2)', textDecoration: 'none', padding: '3px 0 0 10px' }}>{it.titulo}</Link>
                          ))}
                        </div>
                      )
                    })}
                  </div>
                )}
                {g.tipos.filter(t => t.qtd > LIMITE_ITENS && !ehPorPendencia(t.tipo)).map(t => (
                  <div key={t.tipo} style={{ fontSize: '12px', color: 'var(--text-3)' }}>
                    {TIPOS[t.tipo].label}: mostrando os {LIMITE_ITENS} primeiros de {t.qtd}. <Link href={TIPOS[t.tipo].href} style={{ color: 'var(--brand-light)' }}>Ver todos →</Link>
                  </div>
                ))}
              </div>
            )}
          </section>
        )
      })}
    </div>
  )
}
