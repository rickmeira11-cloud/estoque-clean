// Cria um link secreto de relatorios. Admin da igreja (ou super_admin), com sessao. O token e gerado aqui,
// so o hash vai ao banco, e o token volta UMA vez na resposta: nao fica gravado em lugar nenhum.
import { requireAdmin } from '@/lib/api-auth'
import { lerCriacao, erroDoBanco, mesmaOrigem } from '@/lib/relatorio-publico/admin'
import { gerarToken } from '@/lib/relatorio-publico/token'
import { clienteServico } from '@/lib/relatorio-publico/servico'
import { respostaPrivada } from '@/lib/relatorio-publico/resposta'

export const dynamic = 'force-dynamic'

export async function POST(req: Request): Promise<Response> {
  if (!mesmaOrigem(req)) return respostaPrivada({ ok: false, error: 'forbidden' }, 403)
  let corpo: unknown
  try { corpo = await req.json() } catch { return respostaPrivada({ ok: false, error: 'Pedido inválido.' }, 400) }
  const pedido = lerCriacao(corpo)
  if ('erro' in pedido) return respostaPrivada({ ok: false, error: pedido.erro }, 400)

  const { error, userId } = await requireAdmin(req, { churchId: pedido.valor.church_id })
  if (error) return error
  const sb = clienteServico()
  if (!sb || !userId) return respostaPrivada({ ok: false, error: 'Servidor mal configurado.' }, 500)

  const { token, hash } = gerarToken()
  const { data, error: erroBanco } = await sb.rpc('relatorio_link_criar', {
    p_church: pedido.valor.church_id, p_nome: pedido.valor.nome, p_escopo: pedido.valor.escopo,
    p_dias: pedido.valor.dias, p_hash: hash, p_user: userId,
  })
  if (erroBanco || !data) {
    const e = erroDoBanco(erroBanco?.code)
    return respostaPrivada({ ok: false, error: e.erro }, e.status)
  }
  return respostaPrivada({ ok: true, id: data, token })
}
