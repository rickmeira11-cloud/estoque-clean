import { useRef, useState } from 'react'
import { useConfirmClose } from '@/hooks/useConfirmClose'
import { createClient } from '@/lib/supabase/client'
import { REGRAS_UPLOAD, contentTypeNfe, mensagemErroUpload } from '@/lib/upload-storage'
import { BUCKET_NFE, removerArquivoAnexo } from '@/lib/anexos-evento'
import { FORM_VAZIO, formDoBem, payloadDoForm, type FormBem } from '@/lib/patrimonio/form'
import { erroDeGravacao } from '@/lib/patrimonio/gravacao'
import { registrarAuditoria } from '@/lib/patrimonio/gravar-ficha'
import type { Patrimonio } from '@/lib/patrimonio/tipos'

type Perfil = { id: string; church_id: string }
type Opcoes = {
  profile: Perfil | null | undefined
  items: Patrimonio[]
  recarregar: () => Promise<Patrimonio[]>
  /** Reabre a ficha do bem (quando o formulário foi aberto a partir dela) */
  reabrirFicha: (p: Patrimonio) => void
}

// Modal de cadastro/edição de bem: campos, envio da nota fiscal, gravação e confirmação ao fechar.
export function useFormBem({ profile, items, recarregar, reabrirFicha }: Opcoes) {
  const [showModal, setShowModal] = useState(false)
  const [editItem, setEditItem] = useState<Patrimonio | null>(null)
  const [form, setForm] = useState<FormBem>(FORM_VAZIO)
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState(false)
  const nfeParaRemover = useRef<string[]>([]) // caminhos de NF-e a apagar do storage ao salvar
  const [formError, setFormError] = useState<string | null>(null)
  const [success, setSuccess] = useState('')
  const [returnToDetailId, setReturnToDetailId] = useState<string | null>(null)

  const formSnap = useRef(JSON.stringify(FORM_VAZIO))
  const closeForm = useConfirmClose({
    dirty: showModal && JSON.stringify(form) !== formSnap.current, busy: saving, active: showModal,
    onClose: () => { setShowModal(false); setEditItem(null); if (returnToDetailId) { const r = items.find(x => x.id === returnToDetailId); if (r) reabrirFicha(r); setReturnToDetailId(null) } },
  })

  function openNew() {
    nfeParaRemover.current = []
    formSnap.current = JSON.stringify(FORM_VAZIO)
    setEditItem(null); setForm(FORM_VAZIO); setFormError(null); setShowModal(true)
  }

  function openEdit(p: Patrimonio) {
    nfeParaRemover.current = []
    setEditItem(p)
    const initial = formDoBem(p)
    formSnap.current = JSON.stringify(initial)
    setForm(initial)
    setFormError(null); setShowModal(true)
  }

  // Editar a partir da ficha: ao fechar ou salvar, volta para ela
  function editarDaFicha(p: Patrimonio) { setReturnToDetailId(p.id); openEdit(p) }

  async function handleUploadNfe(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    setUploading(true)
    const sb = createClient()
    const ext = (file.name.split('.').pop() || '').toLowerCase()
    // tipo definido pela extensao + conteudo, nao pelo navegador
    const contentType = await contentTypeNfe(file)
    if (!contentType) { setFormError('Tipo de arquivo não permitido. Use ' + REGRAS_UPLOAD.nfe.tipos + '.'); setUploading(false); e.target.value = ''; return }
    const fileName = profile!.church_id + '/' + Date.now() + '.' + ext
    const { error } = await sb.storage.from('patrimonio-nfe').upload(fileName, file, { upsert: true, contentType })
    if (error) { setFormError(mensagemErroUpload(error, REGRAS_UPLOAD.nfe)); setUploading(false); return }
    if (form.nfe_file_path) nfeParaRemover.current.push(form.nfe_file_path) // substituido: o antigo sai do storage ao salvar
    setForm(f => ({ ...f, nfe_file_path: fileName }))
    setUploading(false)
  }

  function removerArquivoNota() {
    nfeParaRemover.current.push(form.nfe_file_path)
    setForm(f => ({ ...f, nfe_file_path: '' }))
  }

  async function handleSave() {
    if (!form.name.trim()) { setFormError('Nome é obrigatório'); return }
    setSaving(true); setFormError(null)
    const sb = createClient()
    // arquivos de NF-e substituidos/removidos: so saem do storage depois que o banco confirma a gravacao
    const obsoletos = [...new Set(nfeParaRemover.current)].filter(c => c !== form.nfe_file_path)
    const payload = payloadDoForm(form, profile!.church_id)

    let aviso = ''
    if (editItem) {
      const falha = erroDeGravacao(await sb.from('patrimonio').update(payload).eq('id', editItem.id).select('id'))
      if (falha) { setFormError(falha); setSaving(false); return }
      aviso = 'Bem atualizado!'
      await registrarAuditoria(sb, profile!, 'update_patrimonio', 'Editou ' + payload.name)
    } else {
      const falha = erroDeGravacao(await sb.from('patrimonio').insert(payload).select('id'))
      if (falha) { setFormError(falha); setSaving(false); return }
      aviso = 'Bem cadastrado!'
      await registrarAuditoria(sb, profile!, 'create_patrimonio', 'Cadastrou ' + payload.name)
    }

    // limpeza do storage: se falhar, o bem ja esta salvo; avisa em vez de desfazer
    nfeParaRemover.current = []
    for (const caminho of obsoletos) {
      const del = await removerArquivoAnexo(sb, caminho, BUCKET_NFE)
      if ('erro' in del) { aviso += ' Porém não foi possível remover o arquivo anterior da nota fiscal.'; break }
    }
    setSuccess(aviso)
    setShowModal(false); setForm(FORM_VAZIO); setEditItem(null)
    setTimeout(() => setSuccess(''), 3000)
    const items2 = await recarregar()
    if (returnToDetailId) {
      const reopened = (items2 || []).find((x: Patrimonio) => x.id === returnToDetailId)
      if (reopened) reabrirFicha(reopened)
      setReturnToDetailId(null)
    }
    setSaving(false)
  }

  return { showModal, editItem, form, setForm, saving, uploading, formError, setFormError, success, closeForm, openNew, editarDaFicha, handleUploadNfe, removerArquivoNota, handleSave }
}
