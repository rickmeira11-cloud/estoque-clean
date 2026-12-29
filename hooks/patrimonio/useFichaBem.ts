import { useEffect, useState } from 'react'
import { confirmDialog } from '@/components/ConfirmDialog'
import { createClient } from '@/lib/supabase/client'
import { todayInSaoPaulo } from '@/lib/datas'
import { erroDeGravacao } from '@/lib/patrimonio/gravacao'
import { mudarStatus as gravarStatus, registrarAuditoria, registrarMovimentacao } from '@/lib/patrimonio/gravar-ficha'
import { gerarTermoPDF } from '@/lib/patrimonio/termo'
import type { Manutencao, Movimentacao, Patrimonio } from '@/lib/patrimonio/tipos'

type Perfil = { id: string; church_id: string; church?: { name?: string } | null }

export const FORM_MANUTENCAO_VAZIO = { date: '', description: '', cost: '', performed_by: '', next_maintenance_date: '' }
export const FORM_EMPRESTIMO_VAZIO = { responsible_person: '', expected_return_date: '', notes: '' }

// Ficha do bem: históricos, manutenção, empréstimo/devolução, exclusão e termo de responsabilidade.
export function useFichaBem({ item, profile, onBack }: { item: Patrimonio; profile: Perfil; onBack: () => void }) {
  const [manutencoes, setManutencoes] = useState<Manutencao[]>([])
  const [movimentacoes, setMovimentacoes] = useState<Movimentacao[]>([])
  const [showManut, setShowManut] = useState(false)
  const [showEmprestimo, setShowEmprestimo] = useState(false)
  const [mForm, setMForm] = useState(FORM_MANUTENCAO_VAZIO)
  const [eForm, setEForm] = useState(FORM_EMPRESTIMO_VAZIO)
  const descartarManut = () => { setShowManut(false); setMForm(FORM_MANUTENCAO_VAZIO) }
  const descartarEmprestimo = () => { setShowEmprestimo(false); setEForm(FORM_EMPRESTIMO_VAZIO) }
  const mDirty = JSON.stringify(mForm) !== JSON.stringify(FORM_MANUTENCAO_VAZIO)
  const eDirty = JSON.stringify(eForm) !== JSON.stringify(FORM_EMPRESTIMO_VAZIO)
  const [saving, setSaving] = useState(false)
  const [erro, setErro] = useState('')
  const [status, setStatus] = useState(item.status) // status local: reflete mudanças na hora (o item é prop do pai)

  useEffect(() => { load(); setStatus(item.status); setErro('') }, [item.id])

  // Excluir = inativar (nunca delete físico) + registrar no audit_log
  async function excluirBem() {
    if (!(await confirmDialog({ title: 'Excluir do patrimônio', message: 'Excluir "' + item.name + '" do patrimônio?', confirmLabel: 'Excluir' }))) return
    const sb = createClient()
    setErro('')
    const falha = erroDeGravacao(await sb.from('patrimonio').update({ is_active: false }).eq('id', item.id).select('id'))
    if (falha) { setErro('Não foi possível excluir: ' + falha + '.'); return }
    await registrarAuditoria(sb, profile, 'deactivate_patrimonio', 'Inativou ' + item.name + ' do patrimônio')
    onBack()
  }

  async function mudarStatus(novo: Patrimonio['status']): Promise<string | null> {
    const falha = await gravarStatus(createClient(), item.id, novo)
    if (!falha) setStatus(novo)
    return falha
  }

  async function load() {
    const sb = createClient()
    const [{ data: manut }, { data: movs }] = await Promise.all([
      sb.from('patrimonio_manutencoes').select('*').eq('patrimonio_id', item.id).order('date', { ascending: false }),
      sb.from('patrimonio_movimentacoes').select('*,from_ministry:ministries!patrimonio_movimentacoes_from_ministry_id_fkey(name),to_ministry:ministries!patrimonio_movimentacoes_to_ministry_id_fkey(name)').eq('patrimonio_id', item.id).order('created_at', { ascending: false }),
    ])
    if (manut) setManutencoes(manut as Manutencao[])
    if (movs) setMovimentacoes(movs as Movimentacao[])
  }

  async function saveManutencao() {
    if (!mForm.date || !mForm.description) return
    setSaving(true)
    const sb = createClient()
    setErro('')
    const falha = erroDeGravacao(await sb.from('patrimonio_manutencoes').insert({
      patrimonio_id: item.id, church_id: profile.church_id,
      date: mForm.date, description: mForm.description,
      cost: mForm.cost ? parseFloat(mForm.cost) : null,
      performed_by: mForm.performed_by || null,
      next_maintenance_date: mForm.next_maintenance_date || null,
      created_by: profile.id,
    }).select('id'))
    if (falha) { setErro('Não foi possível registrar a manutenção: ' + falha + '.'); setSaving(false); return }
    // Só entra em manutenção se estiver ativo (não interromper empréstimo/baixa)
    if (status === 'ativo') {
      const falhaStatus = await mudarStatus('em_manutencao')
      if (falhaStatus) setErro('A manutenção foi registrada, mas o status do bem não mudou: ' + falhaStatus + '.')
    }
    await registrarAuditoria(sb, profile, 'manutencao_patrimonio', 'Registrou manutenção em ' + item.name)
    setShowManut(false); setMForm(FORM_MANUTENCAO_VAZIO)
    await load(); setSaving(false)
  }

  async function saveEmprestimo() {
    if (!eForm.responsible_person) return
    setSaving(true); setErro('')
    const sb = createClient()
    const falha = await registrarMov({
      type: 'emprestimo',
      responsible_person: eForm.responsible_person,
      expected_return_date: eForm.expected_return_date || null,
      notes: eForm.notes || null,
    }, 'emprestado')
    if (falha) { setErro('Não foi possível registrar o empréstimo: ' + falha + '.'); setSaving(false); return }
    await registrarAuditoria(sb, profile, 'emprestimo_patrimonio', 'Emprestou ' + item.name + ' para ' + eForm.responsible_person)
    setShowEmprestimo(false); setEForm(FORM_EMPRESTIMO_VAZIO)
    await load(); setSaving(false)
  }

  // Empréstimo e devolução: grava a movimentação e o status (desfaz a movimentação se o status falhar)
  async function registrarMov(mov: Parameters<typeof registrarMovimentacao>[3], novo: Patrimonio['status']) {
    const falha = await registrarMovimentacao(createClient(), item.id, profile, mov, novo)
    if (!falha) setStatus(novo)
    return falha
  }

  async function devolverEmprestimo() {
    setSaving(true); setErro('')
    const sb = createClient()
    const falha = await registrarMov({ type: 'devolucao', actual_return_date: todayInSaoPaulo() }, 'ativo')
    if (falha) setErro('Não foi possível registrar a devolução: ' + falha + '.')
    else await registrarAuditoria(sb, profile, 'devolucao_patrimonio', 'Registrou devolução de ' + item.name)
    await load(); setSaving(false)
  }

  async function concluirManutencao() {
    setSaving(true); setErro('')
    const sb = createClient()
    const falha = await mudarStatus('ativo')
    if (falha) setErro('Não foi possível concluir a manutenção: ' + falha + '.')
    else await registrarAuditoria(sb, profile, 'conclusao_manutencao_patrimonio', 'Concluiu manutenção de ' + item.name)
    await load(); setSaving(false)
  }

  const gerarTermo = () => gerarTermoPDF(item, profile?.church?.name, movimentacoes)

  return {
    manutencoes, movimentacoes, status, saving, erro,
    showManut, setShowManut, mForm, setMForm, mDirty, descartarManut, saveManutencao,
    showEmprestimo, setShowEmprestimo, eForm, setEForm, eDirty, descartarEmprestimo, saveEmprestimo,
    excluirBem, devolverEmprestimo, concluirManutencao, gerarTermo,
  }
}
