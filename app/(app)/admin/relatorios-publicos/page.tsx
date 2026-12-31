'use client'
import { useEffect, useState } from 'react'
import { alertDialog, confirmDialog } from '@/components/ConfirmDialog'
import Button from '@/components/ui/Button'
import Card from '@/components/ui/Card'
import Modal from '@/components/ui/Modal'
import PageHeader from '@/components/ui/PageHeader'
import StatusBadge from '@/components/ui/StatusBadge'
import Table from '@/components/ui/Table'
import { useProfile } from '@/hooks/useProfile'
import { createClient } from '@/lib/supabase/client'
import { type Relatorio } from '@/lib/relatorio-publico/filtros'
import { ESCOPO_INICIAL, GRUPOS_RELATORIO, ROTULOS_RELATORIO, VALIDADE_MAXIMA_DIAS, VALIDADE_PADRAO_DIAS, statusDoLink, urlDoLink, type StatusLink } from '@/lib/relatorio-publico/admin'

type Link = {
  id: string; nome: string; escopo: string[]; created_at: string; expires_at: string; renovado_em: string | null
  revoked_at: string | null; acessos: number; last_access_at: string | null; criador: { name: string } | null
}

const VALIDADES = [7, 30, 60, VALIDADE_MAXIMA_DIAS]
const TOM: Record<StatusLink, 'success' | 'warning' | 'neutral'> = { ativo: 'success', expirado: 'warning', revogado: 'neutral' }
const ROTULO_STATUS: Record<StatusLink, string> = { ativo: 'Ativo', expirado: 'Expirado', revogado: 'Revogado' }
type Resposta = { error?: string; token?: string } | null
async function lerJson(r: Response): Promise<Resposta> {
  try { return (await r.json()) as Resposta } catch { return null }
}
const fmt = (iso: string | null) => iso ? new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : '—'

export default function RelatoriosPublicosPage() {
  const { profile, isAdmin } = useProfile()
  const [links, setLinks] = useState<Link[]>([])
  const [loading, setLoading] = useState(true)
  const [erroLista, setErroLista] = useState('')
  const [criando, setCriando] = useState(false)
  const [renovando, setRenovando] = useState<Link | null>(null)
  const [criado, setCriado] = useState<{ nome: string; url: string } | null>(null)

  async function carregar() {
    if (!profile?.church_id) return
    const sb = createClient() // `loading` já nasce true; recargas após criar/renovar/revogar atualizam a lista sem piscar
    const { data, error } = await sb
      .from('relatorio_links')
      .select('id, nome, escopo, created_by, created_at, expires_at, renovado_em, revoked_at, acessos, last_access_at')
      .eq('church_id', profile.church_id)
      .order('created_at', { ascending: false })
    setErroLista(error ? 'Não foi possível carregar os links.' : '')
    const linhas = data ?? []
    // Nome de quem criou: consulta à parte; se o perfil não for legível, a coluna mostra "—" e o resto da lista segue
    const ids = [...new Set(linhas.map(l => l.created_by).filter((x): x is string => !!x))]
    const nomes: Record<string, string> = {}
    if (ids.length) {
      const { data: perfis } = await sb.from('profiles').select('id, name').in('id', ids)
      for (const p of perfis ?? []) nomes[p.id] = p.name
    }
    setLinks(linhas.map(l => ({ ...l, criador: l.created_by && nomes[l.created_by] ? { name: nomes[l.created_by] } : null })))
    setLoading(false)
  }

  // Mesmo padrão das outras telas de cadastro: carrega quando a igreja do perfil fica conhecida
  // eslint-disable-next-line react-hooks/set-state-in-effect, react-hooks/exhaustive-deps
  useEffect(() => { if (profile?.church_id) carregar() }, [profile?.church_id])

  async function revogar(l: Link) {
    if (!(await confirmDialog({ title: 'Revogar link', message: `Revogar "${l.nome}"? Quem tem este link perde o acesso na hora. Não dá para desfazer; crie outro link se precisar.`, confirmLabel: 'Revogar', danger: true }))) return
    const r = await fetch(`/api/relatorios-publicos/${l.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ acao: 'revogar' }) })
    if (!r.ok) { const j = await lerJson(r); await alertDialog({ title: 'Não foi possível revogar', message: j?.error || 'Tente novamente.' }) }
    await carregar()
  }

  if (!isAdmin) return <div className="ui-page"><PageHeader title="Relatórios públicos" description="Sem permissão." /></div>

  const agora = new Date()
  return (
    <div className="ui-page">
      <PageHeader title="Relatórios públicos"
        description="Links secretos para ver relatórios sem login. Só números agregados, nunca nomes nem valores em reais."
        action={<Button variant="primary" icon="add" onClick={() => setCriando(true)}>Novo link</Button>} />

      <div className="ui-alert ui-alert-warning" role="note" style={{ marginBottom: 16 }}>
        <strong>Link secreto não é login.</strong> Qualquer pessoa com o link vê os relatórios liberados até ele expirar ou ser revogado.
        Envie só a quem deve ver e revogue se o link for parar em outro lugar.
      </div>

      {erroLista && <div className="ui-alert ui-alert-danger" role="alert">{erroLista}</div>}
      {loading ? <Card className="ui-empty">Carregando...</Card>
        : links.length === 0 ? <Card className="ui-empty">Nenhum link criado ainda.</Card>
        : <Table<Link> rows={links} rowKey={l => l.id} dimmed={l => statusDoLink(l, agora) !== 'ativo'}
            columns={[
              { header: 'Nome', kind: 'primary', sortValue: l => l.nome, cell: l => l.nome },
              { header: 'Relatórios', cell: l => l.escopo.map(e => ROTULOS_RELATORIO[e as Relatorio] ?? e).join(', ') },
              { header: 'Criado por', sortValue: l => l.criador?.name ?? '', cell: l => l.criador?.name ?? '—' },
              { header: 'Criado em', sortValue: l => l.created_at, cell: l => fmt(l.created_at) },
              { header: 'Expira em', sortValue: l => l.expires_at, cell: l => fmt(l.expires_at) },
              { header: 'Status', align: 'center', cell: l => { const s = statusDoLink(l, agora); return <StatusBadge tone={TOM[s]}>{ROTULO_STATUS[s]}</StatusBadge> } },
              { header: 'Acessos', align: 'right', sortValue: l => l.acessos, cell: l => l.acessos },
              { header: 'Último acesso', sortValue: l => l.last_access_at ?? '', cell: l => fmt(l.last_access_at) },
              { header: 'Ações', kind: 'actions', cell: l => l.revoked_at ? null : (<>
                <Button size="sm" onClick={() => setRenovando(l)}>Renovar</Button>
                <Button size="sm" variant="danger" onClick={() => revogar(l)}>Revogar</Button>
              </>) },
            ]} />}

      {criando && <NovoLink churchId={profile!.church_id!} onClose={() => setCriando(false)}
        onCriado={(nome, url) => { setCriando(false); setCriado({ nome, url }); carregar() }} />}
      {renovando && <Renovar link={renovando} onClose={() => setRenovando(null)} onFeito={() => { setRenovando(null); carregar() }} />}
      {criado && <LinkCriado nome={criado.nome} url={criado.url} onClose={() => setCriado(null)} />}
    </div>
  )
}

function NovoLink({ churchId, onClose, onCriado }: { churchId: string; onClose: () => void; onCriado: (nome: string, url: string) => void }) {
  const [nome, setNome] = useState('')
  const [escopo, setEscopo] = useState<Relatorio[]>([...ESCOPO_INICIAL])
  const [dias, setDias] = useState(VALIDADE_PADRAO_DIAS)
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState('')

  async function criar() {
    setErro('')
    if (!nome.trim()) return setErro('Dê um nome ao link.')
    if (escopo.length === 0) return setErro('Escolha ao menos um relatório.')
    setSalvando(true)
    try {
      const r = await fetch('/api/relatorios-publicos', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ church_id: churchId, nome: nome.trim(), escopo, dias }) })
      const j = await lerJson(r)
      if (!r.ok || !j?.token) return setErro(j?.error || 'Não foi possível criar o link.')
      onCriado(nome.trim(), urlDoLink(window.location.origin, j.token))
    } finally { setSalvando(false) }
  }

  return (
    <Modal title="Novo link" subtitle="O endereço completo aparece uma única vez, depois de criar." onClose={onClose} busy={salvando} dirty={!!nome}
      footer={close => <>
        <Button onClick={close} disabled={salvando}>Cancelar</Button>
        <Button variant="primary" onClick={criar} disabled={salvando}>{salvando ? 'Criando...' : 'Criar link'}</Button>
      </>}>
      <div className="ui-form-grid">
        <div>
          <label className="ui-label" htmlFor="rp-nome">Nome *</label>
          <input id="rp-nome" value={nome} maxLength={80} onChange={e => setNome(e.target.value)} placeholder="Ex: Painel da liderança" autoFocus />
        </div>
        <div>
          <span className="ui-label">Relatórios liberados *</span>
          {GRUPOS_RELATORIO.map(g => (
            <fieldset key={g.titulo} style={{ border: 'none', padding: 0, margin: '0 0 8px' }}>
              <legend className="ui-hint" style={{ margin: '4px 0' }}>{g.titulo}</legend>
              {g.itens.map(r => (
                <label key={r} style={{ display: 'flex', gap: 8, alignItems: 'center', padding: '4px 0' }}>
                  <input type="checkbox" checked={escopo.includes(r)} onChange={e => setEscopo(s => e.target.checked ? [...s, r] : s.filter(x => x !== r))} />
                  {ROTULOS_RELATORIO[r]}
                </label>
              ))}
            </fieldset>
          ))}
          <div className="ui-hint">Os de Igreja mostram só contagens; categorias com menos de 5 pessoas são somadas em "Outros". Quem tem o link vê esses números, e no 2ou+ o nome de cada grupo (que pode ser o de quem hospeda): marque só o necessário.</div>
        </div>
        <div>
          <label className="ui-label" htmlFor="rp-dias">Validade</label>
          <select id="rp-dias" value={dias} onChange={e => setDias(Number(e.target.value))}>
            {VALIDADES.map(d => <option key={d} value={d}>{d} dias{d === VALIDADE_PADRAO_DIAS ? ' (padrão)' : d === VALIDADE_MAXIMA_DIAS ? ' (máximo)' : ''}</option>)}
          </select>
        </div>
      </div>
      {erro && <div className="ui-alert ui-alert-danger" role="alert">{erro}</div>}
    </Modal>
  )
}

function Renovar({ link, onClose, onFeito }: { link: Link; onClose: () => void; onFeito: () => void }) {
  const [dias, setDias] = useState(VALIDADE_PADRAO_DIAS)
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState('')

  async function renovar() {
    setSalvando(true); setErro('')
    try {
      const r = await fetch(`/api/relatorios-publicos/${link.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ acao: 'renovar', dias }) })
      const j = await lerJson(r)
      if (!r.ok) return setErro(j?.error || 'Não foi possível renovar.')
      onFeito()
    } finally { setSalvando(false) }
  }

  return (
    <Modal title="Renovar link" subtitle={link.nome} onClose={onClose} busy={salvando}
      footer={close => <>
        <Button onClick={close} disabled={salvando}>Cancelar</Button>
        <Button variant="primary" onClick={renovar} disabled={salvando}>{salvando ? 'Renovando...' : 'Renovar'}</Button>
      </>}>
      <p style={{ marginTop: 0 }}>A nova validade conta a partir de agora. O endereço do link continua o mesmo.</p>
      <label className="ui-label" htmlFor="rp-renovar">Validade</label>
      <select id="rp-renovar" value={dias} onChange={e => setDias(Number(e.target.value))}>
        {VALIDADES.map(d => <option key={d} value={d}>{d} dias a partir de hoje</option>)}
      </select>
      {erro && <div className="ui-alert ui-alert-danger" role="alert">{erro}</div>}
    </Modal>
  )
}

function LinkCriado({ nome, url, onClose }: { nome: string; url: string; onClose: () => void }) {
  const [copiado, setCopiado] = useState(false)
  async function copiar() {
    try { await navigator.clipboard.writeText(url); setCopiado(true) } catch { setCopiado(false) }
  }
  return (
    <Modal title="Link criado" subtitle={nome} onClose={onClose} footer={<Button variant="primary" onClick={onClose}>Já guardei o link</Button>}>
      <div className="ui-alert ui-alert-warning" role="alert" style={{ marginBottom: 12 }}>
        <strong>Copie agora: este endereço não será mostrado de novo.</strong> Se perder, revogue este link e crie outro.
      </div>
      <input readOnly value={url} onFocus={e => e.currentTarget.select()} aria-label="Endereço do link" style={{ width: '100%' }} />
      <div style={{ marginTop: 8 }}>
        <Button icon="file" onClick={copiar}>{copiado ? 'Copiado!' : 'Copiar link'}</Button>
      </div>
    </Modal>
  )
}
