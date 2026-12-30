// Dados dos relatorios publicos (link secreto). Sem login: quem tem o token le. Somente POST, token no CORPO
// (a pagina o le do fragmento da URL, que nao chega ao servidor nem aos logs de caminho da Vercel).
// Igreja, escopo e validade vem do link no banco; o pedido so escolhe um relatorio da lista e, onde cabe, o periodo.
import { createClient } from '@supabase/supabase-js'
import type { Database } from '@/lib/supabase/database.types'
import { lerRequisicao } from '@/lib/relatorio-publico/filtros'
import { hashDoToken } from '@/lib/relatorio-publico/token'
import { hashDoIp, ipDoPedido } from '@/lib/relatorio-publico/ip'
import { buscarMeta, buscarRelatorio } from '@/lib/relatorio-publico/dados'
import { INDISPONIVEL, respostaPrivada } from '@/lib/relatorio-publico/resposta'

export const dynamic = 'force-dynamic'
const TAMANHO_MAXIMO = 2000

export async function POST(req: Request): Promise<Response> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const chave = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !chave) return respostaPrivada({ ok: false, error: 'servidor_mal_configurado' }, 500)

  const texto = await req.text()
  if (texto.length > TAMANHO_MAXIMO) return respostaPrivada({ ok: false, error: 'requisicao_invalida' }, 400)
  let corpo: unknown
  try { corpo = JSON.parse(texto) } catch { return respostaPrivada({ ok: false, error: 'requisicao_invalida' }, 400) }
  const pedido = lerRequisicao(corpo)
  if (!pedido) return respostaPrivada({ ok: false, error: 'requisicao_invalida' }, 400)

  const sb = createClient<Database>(url, chave, { auth: { persistSession: false, autoRefreshToken: false } })
  const { data: linhas, error } = await sb.rpc('relatorio_link_resolver', {
    p_hash: hashDoToken(pedido.token),
    p_ip_hash: hashDoIp(ipDoPedido(req.headers), chave),
    p_relatorio: pedido.relatorio,
  })
  if (error) {
    console.error('relatorio publico: falha ao validar o link', error.code ?? '')
    return respostaPrivada({ ok: false, error: 'erro_temporario' }, 503)
  }
  const link = linhas?.[0]
  if (!link) return respostaPrivada(INDISPONIVEL, 404)

  const meta = await buscarMeta(sb, link.o_link_id, link.o_church_id)
  if (!meta) return respostaPrivada(INDISPONIVEL, 404)
  if (pedido.relatorio === 'indice') return respostaPrivada({ ok: true, meta })

  const { dados, erro } = await buscarRelatorio(sb, pedido.relatorio, link.o_church_id, { inicio: pedido.inicio, fim: pedido.fim })
  if (erro) {
    console.error('relatorio publico: falha ao ler o relatorio', pedido.relatorio, erro)
    return respostaPrivada({ ok: false, error: 'erro_temporario' }, 503)
  }
  return respostaPrivada({ ok: true, meta, relatorio: pedido.relatorio, dados })
}
