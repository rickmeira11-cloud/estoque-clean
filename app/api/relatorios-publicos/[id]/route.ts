// Revoga ou renova um link. A permissao sobre a igreja do link e checada pela propria funcao do banco.
import { requireAdmin } from '@/lib/api-auth'
import { lerAcao, idValido, erroDoBanco, mesmaOrigem } from '@/lib/relatorio-publico/admin'
import { clienteServico } from '@/lib/relatorio-publico/servico'
import { respostaPrivada } from '@/lib/relatorio-publico/resposta'

export const dynamic = 'force-dynamic'

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }): Promise<Response> {
  if (!mesmaOrigem(req)) return respostaPrivada({ ok: false, error: 'forbidden' }, 403)
  const { id } = await params
  if (!idValido(id)) return respostaPrivada({ ok: false, error: 'Link inválido.' }, 400)
  let corpo: unknown
  try { corpo = await req.json() } catch { return respostaPrivada({ ok: false, error: 'Pedido inválido.' }, 400) }
  const pedido = lerAcao(corpo)
  if ('erro' in pedido) return respostaPrivada({ ok: false, error: pedido.erro }, 400)

  const { error, userId } = await requireAdmin(req)
  if (error) return error
  const sb = clienteServico()
  if (!sb || !userId) return respostaPrivada({ ok: false, error: 'Servidor mal configurado.' }, 500)

  if (pedido.valor.acao === 'revogar') {
    const { data, error: e } = await sb.rpc('relatorio_link_revogar', { p_id: id, p_user: userId })
    if (e) { const x = erroDoBanco(e.code); return respostaPrivada({ ok: false, error: x.erro }, x.status) }
    return data ? respostaPrivada({ ok: true }) : respostaPrivada({ ok: false, error: 'Link não encontrado ou já revogado.' }, 404)
  }
  const { data, error: e } = await sb.rpc('relatorio_link_renovar', { p_id: id, p_dias: pedido.valor.dias, p_user: userId })
  if (e) { const x = erroDoBanco(e.code); return respostaPrivada({ ok: false, error: x.erro }, x.status) }
  return data ? respostaPrivada({ ok: true, expira_em: data }) : respostaPrivada({ ok: false, error: 'Link não encontrado ou revogado.' }, 404)
}
