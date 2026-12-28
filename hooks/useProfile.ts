'use client'
import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'

export type Profile = {
  id: string
  name: string
  email: string
  role: string
  church_id: string | null
  is_active: boolean
  must_change_password: boolean
  theme_preference: string | null
  church?: { id: string; name: string; city: string | null; state: string | null; logo_url: string | null } | null
  churches?: { id: string; name: string; city: string | null; role: string }[]
}

type LinkedChurchRow = {
  church_id: string
  role: string
  church: { id: string; name: string; city: string | null; state: string | null; logo_url: string | null } | null
}

const ACTIVE_CHURCH_KEY ='gestoque_active_church'
const THEME_KEY = 'gestoque_theme'

export function useProfile() {
  const [profile, setProfile] = useState<Profile | null>(null)
  const [loading, setLoading] = useState(true)
  const [theme, setThemeState] = useState<'light' | 'dark'>('light')

  useEffect(() => {
    // Inicializa estado React com o tema já aplicado pelo script anti-flash
    try {
      const saved = (localStorage.getItem(THEME_KEY) as 'light' | 'dark') || 'light'
      setThemeState(saved)
      // Reaplica o atributo: se o React recriar a página (erro de hidratação),
      // o data-theme posto pelo script anti-flash se perde
      document.documentElement.setAttribute('data-theme', saved)
    } catch {}
    load()
  }, [])

  async function load() {
    const sb = createClient()
    const { data: { user } } = await sb.auth.getUser()
    if (!user) { setLoading(false); return }

    const { data: prof } = await sb
      .from('profiles')
      .select('*, church:churches(id,name,city,state,logo_url)')
      .eq('id', user.id)
      .single()

    if (!prof) { setLoading(false); return }

    // Aplica preferência de tema do perfil (sobrescreve localStorage se diferente)
    const dbTheme: 'light' | 'dark' = prof.theme_preference === 'dark' ? 'dark' : 'light'
    try {
      const localTheme = localStorage.getItem(THEME_KEY) as 'light' | 'dark' | null
      // profiles.theme_preference tem prioridade sobre localStorage
      if (!localTheme || localTheme !== dbTheme) {
        localStorage.setItem(THEME_KEY, dbTheme)
        document.documentElement.setAttribute('data-theme', dbTheme)
        setThemeState(dbTheme)
      }
    } catch {}

    // Igreja ativa — localStorage tem prioridade, fallback para profiles.church_id
    let activeChurchId: string | null = null
    try {
      activeChurchId = localStorage.getItem(ACTIVE_CHURCH_KEY)
    } catch {}

    if (!activeChurchId) {
      activeChurchId = prof.church_id
      try {
        if (activeChurchId) localStorage.setItem(ACTIVE_CHURCH_KEY, activeChurchId)
      } catch {}
    }

    // Buscar igrejas vinculadas (para troca de contexto)
    const { data: userChurches } = await sb
      .from('user_churches')
      .select('church_id, role, church:churches(id,name,city,state,logo_url)')
      .eq('user_id', user.id)
      .eq('is_active', true)
      .returns<LinkedChurchRow[]>()

    const links = (userChurches || []).filter(uc => uc.church)
    const churches = links.map(uc => ({
      id: uc.church!.id,
      name: uc.church!.name,
      city: uc.church!.city,
      role: uc.role,
    }))

    // Se a igreja ativa nao esta nos vinculos, usar a primeira disponivel
    if (activeChurchId && churches.length > 0 && !churches.find(c => c.id === activeChurchId)) {
      activeChurchId = churches[0].id
      try { localStorage.setItem(ACTIVE_CHURCH_KEY, activeChurchId) } catch {}
    }

    // `prof.church` e a igreja do perfil (profiles.church_id), nao a ativa: o nome e o logo
    // do cabecalho devem ser os da igreja ativa.
    const activeChurch = links.find(uc => uc.church!.id === activeChurchId)?.church ?? prof.church

    setProfile({
      ...prof,
      church_id: activeChurchId || prof.church_id,
      church: activeChurch,
      churches,
    })
    setLoading(false)
  }

  const isAdmin = profile?.role === 'super_admin' || profile?.role === 'admin'
  const canEdit = profile?.role !== 'viewer'

  function switchChurch(churchId: string) {
    try { localStorage.setItem(ACTIVE_CHURCH_KEY, churchId) } catch {}
    window.location.reload()
  }

  async function setTheme(next: 'light' | 'dark') {
    // Aplica imediatamente
    document.documentElement.setAttribute('data-theme', next)
    try { localStorage.setItem(THEME_KEY, next) } catch {}
    setThemeState(next)
    // Persiste no perfil de forma assíncrona
    if (profile) {
      await createClient().from('profiles').update({ theme_preference: next }).eq('id', profile.id)
    }
  }

  return { profile, loading, isAdmin, canEdit, switchChurch, theme, setTheme }
}
