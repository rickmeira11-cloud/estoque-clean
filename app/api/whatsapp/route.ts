import { NextResponse } from 'next/server'
import { withCronLog } from '@/lib/cron-log'
import { createClient } from '@supabase/supabase-js'
import { APP_URL_PADRAO, enviarPush } from '@/lib/push-alert'
import { hojeSaoPaulo, textoValidade } from '@/lib/validade-mensagem'
import type { Database } from '@/lib/supabase/database.types'
import { mensagemDeErro } from '@/lib/erro'

const CHURCH_ID = '8db14705-9da8-4844-8b01-a73845297831'

// Vercel Cron chama com GET e Authorization: Bearer CRON_SECRET; o POST valida o secret.
export async function GET(request: Request) {
  if (request.headers.get('Authorization')) return POST(request)
  return Response.json({ ok: true, message: 'API de WhatsApp da Gestão Poiema ativa. Use POST para enviar alertas.' })
}

export async function POST(request: Request) {
  const auth = request.headers.get('Authorization')
  if (!process.env.CRON_SECRET || auth !== 'Bearer ' + process.env.CRON_SECRET) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  }

  return withCronLog('stock-alert', request, async () => {
  try {
    const sb = createClient<Database>(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!
    )

    const { data: products } = await sb
      .from('products')
      .select('name, quantity, min_stock, category, expiration_date')
      .eq('church_id', CHURCH_ID)
      .eq('is_active', true)

    if (!products) return NextResponse.json({ ok: false, error: 'no products' })

    const today = new Date()
    today.setHours(0, 0, 0, 0)
    const in7 = new Date(today)
    in7.setDate(today.getDate() + 7)

    const hojeIso = hojeSaoPaulo()  // só para o texto da mensagem; a regra abaixo não muda
    const baixo    = products.filter(p => p.quantity <= p.min_stock)
    const vencendo = products.filter(p => {
      if (!p.expiration_date) return false
      return new Date(p.expiration_date) <= in7
    })

    if (baixo.length === 0 && vencendo.length === 0) {
      return NextResponse.json({ ok: true, message: 'sem alertas' })
    }

    const dataHoje = new Date().toLocaleDateString('pt-BR', {
      weekday: 'long', day: '2-digit', month: 'long',
    })

    const lines: string[] = []
    lines.push('\uD83D\uDCE6 *Gestão Poiema - Alertas de Estoque*')
    lines.push('_' + dataHoje + '_')
    lines.push('')

    if (baixo.length > 0) {
      lines.push('\u26A0\uFE0F *Estoque baixo ou zerado:*')
      baixo.forEach(p => {
        const icon = p.quantity === 0 ? '\uD83D\uDD34' : '\uD83D\uDFE1'
        lines.push(icon + ' ' + p.name + ' - *' + p.quantity + '* (min: ' + p.min_stock + ')')
      })
    }

    if (vencendo.length > 0) {
      lines.push('')
      lines.push('\u23F0 *Validade proxima (7 dias):*')
      vencendo.forEach(p => {
        const { icon, txt } = textoValidade(p.expiration_date, hojeIso)
        lines.push(icon + ' ' + p.name + ' - ' + txt)
      })
    }

    lines.push('')
    lines.push('_Total: ' + baixo.length + ' item(s) baixo, ' + vencendo.length + ' vencendo_')
    lines.push('_Acesse: gestoquepoiema.vercel.app_')

    const msg = lines.join('\n')

    // Enviar via Callmebot
    const phone  = process.env.CALLMEBOT_PHONE!
    const apikey = process.env.CALLMEBOT_APIKEY!
    const encoded = encodeURIComponent(msg)
    const url = `https://api.callmebot.com/whatsapp.php?phone=${phone}&text=${encoded}&apikey=${apikey}`

    const res = await fetch(url)
    const text = await res.text()

    // Disparar push notifications
    const baseUrl = process.env.NEXT_PUBLIC_APP_URL || APP_URL_PADRAO
    const pushErros: string[] = []
    const zerados = baixo.filter(p => p.quantity === 0)
    const baixos  = baixo.filter(p => p.quantity > 0)

    if (zerados.length > 0) {
      const erro = await enviarPush(baseUrl, auth, {
        title: '🔴 Estoque zerado!',
        body: zerados.map(p => p.name).join(', '),
        url: '/estoque',
        tag: 'stock-empty',
      })
      if (erro) pushErros.push('zerado: ' + erro)
    }

    if (baixos.length > 0) {
      const erro = await enviarPush(baseUrl, auth, {
        title: '🟡 Estoque baixo',
        body: baixos.map(p => p.name + ' (' + p.quantity + ')').join(', '),
        url: '/estoque',
        tag: 'stock-low',
      })
      if (erro) pushErros.push('baixo: ' + erro)
    }
    if (pushErros.length > 0) console.error('Push error:', pushErros.join('; '))

    return NextResponse.json({
      ok: true,
      callmebot: text,
      callmebot_ok: res.ok && !/error/i.test(text),
      alertas: { baixo: baixo.length, vencendo: vencendo.length },
      push: pushErros.length === 0 ? 'ok' : pushErros,
    })

  } catch (err) {
    return NextResponse.json({ ok: false, error: mensagemDeErro(err, 'erro inesperado') }, { status: 500 })
  }
  })
}