// Domínio atual do app. O domínio antigo (gestoquepoiema) redireciona para este, e o fetch
// descarta o cabeçalho Authorization ao seguir um redirecionamento para outra origem.
import { mensagemDeErro } from '@/lib/erro'

export const APP_URL_PADRAO = 'https://poiemagestao.vercel.app'

export type PushPayload = { title: string; body: string; url: string; tag: string }

// Chama /api/push direto no domínio atual, sem seguir redirecionamento.
// Retorna null se enviou, ou o motivo da falha (nunca lança).
export async function enviarPush(baseUrl: string, authorization: string, payload: PushPayload): Promise<string | null> {
  try {
    const res = await fetch(baseUrl.replace(/\/+$/, '') + '/api/push', {
      method: 'POST',
      redirect: 'manual',
      headers: { 'Content-Type': 'application/json', Authorization: authorization },
      body: JSON.stringify(payload),
    })
    if (res.ok) return null
    return res.status >= 300 && res.status < 400 ? 'redirecionamento ' + res.status + ': ajuste NEXT_PUBLIC_APP_URL' : 'HTTP ' + res.status
  } catch (e) {
    return mensagemDeErro(e, 'falha de rede')
  }
}
