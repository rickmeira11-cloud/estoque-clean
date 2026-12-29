import { useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { aplicarNoGestoque, nomeProposta, resolverPropostas } from '@/lib/patrimonio/propostas'
import type { Patrimonio, Proposta } from '@/lib/patrimonio/tipos'

type Opcoes = {
  profile: { id: string; church_id: string } | null | undefined
  pendingChanges: Proposta[]
  recarregar: () => Promise<Patrimonio[]>
  setActionError: (msg: string) => void
}

// Propostas de alteração vindas da planilha: verificar, aprovar e rejeitar (uma a uma ou em lote).
export function usePropostas({ profile, pendingChanges, recarregar, setActionError }: Opcoes) {
  const [showPending, setShowPending] = useState(false)
  const [syncing, setSyncing] = useState(false)
  const [syncMsg, setSyncMsg] = useState('')
  const [resolvingId, setResolvingId] = useState<string | null>(null)
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  const [bulkProgress, setBulkProgress] = useState<{ done: number; total: number } | null>(null)

  async function verificarPlanilha() {
    setSyncing(true); setSyncMsg('')
    try {
      const res = await fetch('/api/patrimonio/sync-planilha', { method: 'POST' })
      const json = await res.json()
      if (!json.ok) {
        setSyncMsg('Erro: ' + (json.error || 'falha na verificação'))
      } else {
        setSyncMsg(json.novas + ' nova(s), ' + json.atualizadas + ' atualizada(s) · ' + json.total_pendentes + ' pendente(s)')
        await recarregar()
        if (json.total_pendentes > 0) setShowPending(true)
      }
    } catch (e) {
      setSyncMsg('Erro: ' + (e instanceof Error ? e.message : String(e)))
    }
    setSyncing(false)
    setTimeout(() => setSyncMsg(''), 6000)
  }

  async function aprovarProposta(prop: Proposta) {
    setResolvingId(prop.id); setActionError('')
    const sb = createClient()
    const falha = await aplicarNoGestoque(sb, profile!.church_id, prop)
    if (falha) {
      setActionError('Não foi possível aprovar "' + nomeProposta(prop) + '": ' + falha + '. A mudança continua na fila.')
    } else {
      const falhaStatus = await resolverPropostas(sb, profile!.id, [prop.id], 'aprovado')
      if (falhaStatus) setActionError('"' + nomeProposta(prop) + '" foi gravado, mas a proposta não saiu da fila: ' + falhaStatus + '.')
    }
    setResolvingId(null)
    await recarregar()
  }

  async function rejeitarProposta(prop: Proposta) {
    setResolvingId(prop.id); setActionError('')
    const falha = await resolverPropostas(createClient(), profile!.id, [prop.id], 'rejeitado')
    if (falha) setActionError('Não foi possível rejeitar "' + nomeProposta(prop) + '": ' + falha + '. A mudança continua na fila.')
    setResolvingId(null)
    await recarregar()
  }

  async function aprovarEmLote(props: Proposta[]) {
    if (props.length === 0) return
    const sb = createClient()
    setBulkProgress({ done: 0, total: props.length })
    const ids: string[] = []
    const falhas: string[] = []
    setActionError('')
    for (let i = 0; i < props.length; i++) {
      const falha = await aplicarNoGestoque(sb, profile!.church_id, props[i])
      if (falha) falhas.push(nomeProposta(props[i]) + ' (' + falha + ')')
      else ids.push(props[i].id)
      setBulkProgress({ done: i + 1, total: props.length })
    }
    // Marca de uma vez só as que o banco confirmou
    const falhaStatus = ids.length ? await resolverPropostas(sb, profile!.id, ids, 'aprovado') : null
    const avisos: string[] = []
    if (falhas.length) avisos.push(falhas.length + ' mudança(s) não foram gravadas e continuam na fila: ' + falhas.slice(0, 5).join('; ') + (falhas.length > 5 ? '; ...' : ''))
    if (falhaStatus) avisos.push('Bens gravados, mas as propostas não saíram da fila: ' + falhaStatus)
    setActionError(avisos.join('. '))
    setBulkProgress(null)
    setSelectedIds(new Set())
    await recarregar()
  }

  async function rejeitarEmLote(props: Proposta[]) {
    if (props.length === 0) return
    setActionError('')
    setBulkProgress({ done: props.length, total: props.length })
    const falha = await resolverPropostas(createClient(), profile!.id, props.map(p => p.id), 'rejeitado')
    if (falha) setActionError('Não foi possível rejeitar todas as mudanças: ' + falha + '. As que continuam na fila não foram rejeitadas.')
    setBulkProgress(null)
    setSelectedIds(new Set())
    await recarregar()
  }

  function toggleSelected(id: string) {
    setSelectedIds(prev => {
      const n = new Set(prev)
      if (n.has(id)) n.delete(id); else n.add(id)
      return n
    })
  }

  function toggleSelectAll() {
    setSelectedIds(prev => prev.size === pendingChanges.length ? new Set() : new Set(pendingChanges.map(p => p.id)))
  }

  return { showPending, setShowPending, syncing, syncMsg, resolvingId, selectedIds, bulkProgress, verificarPlanilha, aprovarProposta, rejeitarProposta, aprovarEmLote, rejeitarEmLote, toggleSelected, toggleSelectAll }
}
