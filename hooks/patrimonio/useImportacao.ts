import { useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { normalizeMinisterio, resolveMinistryId } from '@/lib/patrimonio-planilha'
import { erroDeGravacao } from '@/lib/patrimonio/gravacao'
import { montarPrevia, payloadImportacao, type LinhaPrevia } from '@/lib/patrimonio/importacao'
import type { Opcao, Patrimonio } from '@/lib/patrimonio/tipos'

type Opcoes = {
  profile: { id: string; church_id: string } | null | undefined
  items: Patrimonio[]
  ministries: Opcao[]
  recarregar: () => Promise<Patrimonio[]>
  setActionError: (msg: string) => void
}

// Importação de planilha CSV: lê o arquivo, mostra a prévia e grava só as linhas marcadas.
export function useImportacao({ profile, items, ministries, recarregar, setActionError }: Opcoes) {
  const [importPreview, setImportPreview] = useState<LinhaPrevia[] | null>(null)
  const [importing, setImporting] = useState(false)
  const [importMsg, setImportMsg] = useState('')

  async function handleImportFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    setImportMsg('')
    const Papa = (await import('papaparse')).default
    const text = await file.text()
    const parsed = Papa.parse(text, { header: true, skipEmptyLines: true })
    setImportPreview(montarPrevia(parsed.data as Record<string, unknown>[], items))
    e.target.value = ''
  }

  function alternarLinha(i: number) {
    setImportPreview(prev => prev!.map((x, xi) => xi === i ? { ...x, selected: !x.selected } : x))
  }

  async function confirmImport() {
    if (!importPreview) return
    setImporting(true)
    const sb = createClient()
    let criados = 0, atualizados = 0
    const falhas: string[] = []
    setActionError('')

    // Cache de ministérios existentes (normalizado -> id) — mesma lógica do sync (resolveMinistryId)
    const minCache = new Map<string, string>(ministries.map(m => [normalizeMinisterio(m.name), m.id]))

    for (const row of importPreview.filter(r => r.selected)) {
      const ministry_id = await resolveMinistryId(sb, profile!.church_id, row.ministerio || '', minCache)
      const payload = payloadImportacao(row, profile!.church_id, ministry_id)

      if (row.action === 'atualizar') {
        const existing = items.find(i => i.external_id === row.external_id)
        const falha = existing
          ? erroDeGravacao(await sb.from('patrimonio').update(payload).eq('id', existing.id).select('id'))
          : 'bem não encontrado'
        if (falha) falhas.push(row.name + ' (' + falha + ')')
        else atualizados++
      } else {
        const falha = erroDeGravacao(await sb.from('patrimonio').insert(payload).select('id'))
        if (falha) falhas.push(row.name + ' (' + falha + ')')
        else criados++
      }
    }

    setImportMsg(criados + ' criado(s), ' + atualizados + ' atualizado(s)')
    if (falhas.length) setActionError(falhas.length + ' linha(s) não foram gravadas: ' + falhas.slice(0, 5).join('; ') + (falhas.length > 5 ? '; ...' : ''))
    setImportPreview(null)
    setImporting(false)
    await recarregar()
    setTimeout(() => setImportMsg(''), 5000)
  }

  return { importPreview, setImportPreview, importing, importMsg, handleImportFile, alternarLinha, confirmImport }
}
