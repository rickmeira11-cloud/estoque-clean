// Regras da tela de administracao dos links: validacao dos pedidos, status e mensagens. Sem acesso ao banco.
import { RELATORIOS, type Relatorio } from './filtros'

export const ROTULOS_RELATORIO: Record<Relatorio, string> = {
  estoque_saldo: 'Estoque: saldo por depósito',
  estoque_movimentacoes: 'Estoque: movimentações',
  patrimonio_resumo: 'Patrimônio (só quantidades)',
  presenca_cultos: 'Presença nos cultos',
  igreja_membros: 'Igreja: membros (só números)',
  igreja_ministerios: 'Igreja: ministérios (só números)',
  igreja_grupos: 'Igreja: 2ou+ (com o nome de cada 2ou+)',
  igreja_eventos: 'Igreja: eventos e batizados (só números)',
}

// Como o modal de criação agrupa os relatórios. A Igreja nasce desmarcada: dados de membros só vão para um link se alguém marcar.
export const GRUPOS_RELATORIO: { titulo: string; itens: readonly Relatorio[]; marcadosDeInicio: boolean }[] = [
  { titulo: 'Estoque, patrimônio e cultos', itens: ['estoque_saldo', 'estoque_movimentacoes', 'patrimonio_resumo', 'presenca_cultos'], marcadosDeInicio: true },
  { titulo: 'Igreja (só números, sem nomes de pessoas; mostra nomes de ministérios e de 2ou+)', itens: ['igreja_membros', 'igreja_ministerios', 'igreja_grupos', 'igreja_eventos'], marcadosDeInicio: false },
]
export const ESCOPO_INICIAL: Relatorio[] = GRUPOS_RELATORIO.filter(g => g.marcadosDeInicio).flatMap(g => [...g.itens])

export const VALIDADE_PADRAO_DIAS = 30
export const VALIDADE_MAXIMA_DIAS = 90
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export type Criacao = { church_id: string; nome: string; escopo: Relatorio[]; dias: number }
export type Resultado<T> = { ok: true; valor: T } | { ok: false; erro: string }

function diasValidos(v: unknown): number | null {
  return typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= VALIDADE_MAXIMA_DIAS ? v : null
}

export function lerCriacao(corpo: unknown): Resultado<Criacao> {
  if (typeof corpo !== 'object' || corpo === null || Array.isArray(corpo)) return { ok: false, erro: 'Pedido inválido.' }
  const c = corpo as Record<string, unknown>
  if (typeof c.church_id !== 'string' || !UUID.test(c.church_id)) return { ok: false, erro: 'Igreja inválida.' }
  const nome = typeof c.nome === 'string' ? c.nome.trim() : ''
  if (nome.length < 1 || nome.length > 80) return { ok: false, erro: 'Dê um nome ao link (até 80 caracteres).' }
  if (!Array.isArray(c.escopo) || c.escopo.length < 1) return { ok: false, erro: 'Escolha ao menos um relatório.' }
  const escopo = [...new Set(c.escopo)]
  if (!escopo.every((e): e is Relatorio => (RELATORIOS as readonly unknown[]).includes(e))) return { ok: false, erro: 'Relatório inválido.' }
  const dias = diasValidos(c.dias)
  if (dias === null) return { ok: false, erro: `A validade vai de 1 a ${VALIDADE_MAXIMA_DIAS} dias.` }
  return { ok: true, valor: { church_id: c.church_id.toLowerCase(), nome, escopo, dias } }
}

export function lerAcao(corpo: unknown): Resultado<{ acao: 'revogar' } | { acao: 'renovar'; dias: number }> {
  if (typeof corpo !== 'object' || corpo === null || Array.isArray(corpo)) return { ok: false, erro: 'Pedido inválido.' }
  const c = corpo as Record<string, unknown>
  if (c.acao === 'revogar') return { ok: true, valor: { acao: 'revogar' } }
  if (c.acao === 'renovar') {
    const dias = diasValidos(c.dias)
    return dias === null ? { ok: false, erro: `A validade vai de 1 a ${VALIDADE_MAXIMA_DIAS} dias.` } : { ok: true, valor: { acao: 'renovar', dias } }
  }
  return { ok: false, erro: 'Ação inválida.' }
}

export function idValido(id: string): boolean { return UUID.test(id) }

export type StatusLink = 'ativo' | 'expirado' | 'revogado'
export function statusDoLink(l: { revoked_at: string | null; expires_at: string }, agora: Date): StatusLink {
  if (l.revoked_at) return 'revogado'
  return new Date(l.expires_at).getTime() > agora.getTime() ? 'ativo' : 'expirado'
}

/** O token vai no fragmento (#): o navegador nao o envia ao servidor, entao ele nao entra nos logs de caminho. */
export function urlDoLink(origem: string, token: string): string {
  return `${origem.replace(/\/+$/, '')}/p#${token}`
}

/** Traduz o erro das funcoes do banco em status HTTP e mensagem para o admin. */
export function erroDoBanco(codigo: string | undefined): { status: number; erro: string } {
  if (codigo === '42501') return { status: 403, erro: 'Você não tem permissão para gerir links desta igreja.' }
  if (codigo === '22023') return { status: 400, erro: 'Dados inválidos.' }
  if (codigo === '54000') return { status: 409, erro: 'Limite de 25 links ativos por igreja. Revogue algum antes de criar outro.' }
  return { status: 500, erro: 'Não foi possível concluir. Tente novamente.' }
}

/** Pedidos de escrita so valem vindos do proprio site: se o navegador mandou Origin, o host tem de ser o mesmo. */
export function mesmaOrigem(req: Request): boolean {
  const origem = req.headers.get('origin')
  if (!origem) return true
  try { return new URL(origem).host === new URL(req.url).host } catch { return false }
}
