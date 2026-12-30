'use client'
import { useEffect, useState } from 'react'
import { useProfile } from '@/hooks/useProfile'
import { createClient } from '@/lib/supabase/client'
import { alertDialog } from '@/components/ConfirmDialog'
import { mensagemDeErro } from '@/lib/erro'
import { inscricaoValida } from '@/lib/inscricao-push'

export function usePushNotifications() {
  const { profile } = useProfile()
  const [permission, setPermission] = useState<NotificationPermission>('default')
  const [subscribed, setSubscribed] = useState(false)

  useEffect(() => {
    if (typeof window === 'undefined' || !('Notification' in window)) return
    setPermission(Notification.permission)
    if (profile?.id) checkSubscription(profile.id)
  }, [profile?.id])

  // "Ativado" só quando a inscrição deste aparelho está de fato salva no banco
  async function checkSubscription(userId: string) {
    if (!('serviceWorker' in navigator)) return
    const reg = await navigator.serviceWorker.ready
    const sub = await reg.pushManager?.getSubscription()
    if (!sub) { setSubscribed(false); return }
    const { data } = await createClient().from('push_subscriptions').select('subscription').eq('user_id', userId).maybeSingle()
    setSubscribed(inscricaoValida(data?.subscription) && data.subscription.endpoint === sub.endpoint)
  }

  const fail = (message: string) => alertDialog({ title: 'Notificações não ativadas', message })

  async function subscribe() {
    if (!profile?.id) return
    try {
      const reg = await navigator.serviceWorker.ready
      const sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!)
      })
      const res = await fetch('/api/push', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ subscription: sub.toJSON() })
      })
      const data = await res.json().catch((): null => null)
      if (!res.ok || !data?.ok) {
        setSubscribed(false)
        await fail(res.status === 401 ? 'Sua sessão expirou. Entre novamente e tente de novo.'
          : res.status === 403 ? 'Seu usuário não tem permissão para receber notificações desta igreja.'
          : 'Não foi possível salvar a inscrição. Tente novamente em instantes.' + (data?.error ? ' (' + data.error + ')' : ''))
        return
      }
      setSubscribed(true)
    } catch (e) {
      console.error('Push subscription failed:', e)
      setSubscribed(false)
      await fail('Não foi possível ativar as notificações neste aparelho.' + (mensagemDeErro(e) ? ' (' + mensagemDeErro(e) + ')' : ''))
    }
  }

  async function requestPermission() {
    if (!('Notification' in window) || !('serviceWorker' in navigator) || !('PushManager' in window)) {
      await fail('Este navegador não suporta notificações. No iPhone, adicione o app à Tela de Início e abra por lá.')
      return
    }
    const result = await Notification.requestPermission()
    setPermission(result)
    if (result === 'granted') await subscribe()
    else await fail('A permissão de notificações não foi concedida. Libere nas configurações do navegador.')
    return result
  }

  function urlBase64ToUint8Array(base64String: string) {
    const padding = '='.repeat((4 - base64String.length % 4) % 4)
    const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/')
    const rawData = window.atob(base64)
    return Uint8Array.from([...rawData].map(c => c.charCodeAt(0)))
  }

  return { permission, subscribed, requestPermission, subscribe }
}