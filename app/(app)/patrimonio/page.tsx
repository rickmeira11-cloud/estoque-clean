'use client'
import { confirmDialog } from '@/components/ConfirmDialog'
import PageHeader from '@/components/ui/PageHeader'
import Card from '@/components/ui/Card'
import Modal from '@/components/ui/Modal'
import Button from '@/components/ui/Button'
import StatusBadge, { type StatusTone } from '@/components/ui/StatusBadge'
import Table from '@/components/ui/Table'
import Icon from '@/components/ui/Icon'
import SearchInput from '@/components/ui/SearchInput'
import ViewToggle from '@/components/ui/ViewToggle'
import { useEffect, useRef, useState } from 'react'
import { useConfirmClose } from '@/hooks/useConfirmClose'
import { createClient } from '@/lib/supabase/client'
import type { TablesInsert } from '@/lib/supabase/database.types'
import { REGRAS_UPLOAD, contentTypeNfe, mensagemErroUpload } from '@/lib/upload-storage'
import { BUCKET_NFE, abrirAnexo, removerArquivoAnexo } from '@/lib/anexos-evento'
import { useProfile } from '@/hooks/useProfile'
import { mapRowPlanilha, normalizeMinisterio, resolveMinistryId, parseTaxaDepreciacao } from '@/lib/patrimonio-planilha'
import { todayInSaoPaulo, formatDate, daysBetween } from '@/lib/datas'
import { valorAtual, valorAtualUnitario, valorAquisicaoTotal } from '@/lib/patrimonio-calc'

type Patrimonio = {
  id: string
  name: string
  description: string | null
  category: string | null
  serial_number: string | null
  barcode: string | null
  acquisition_date: string | null
  acquisition_value: number | null
  useful_life_years: number
  depreciation_rate: number
  location_id: string | null
  physical_location: string | null
  ministry_id: string | null
  quantity: number
  nfe_key: string | null
  nfe_file_path: string | null
  status: 'ativo' | 'em_manutencao' | 'emprestado' | 'baixado'
  notes: string | null
  is_active: boolean
  ministry?: { name: string } | null
  location?: { name: string } | null
}

type Manutencao = {
  id: string
  date: string
  description: string
  cost: number | null
  performed_by: string | null
  next_maintenance_date: string | null
}

type Movimentacao = {
  id: string
  type: string
  responsible_person: string | null
  expected_return_date: string | null
  actual_return_date: string | null
  notes: string | null
  created_at: string
  from_ministry?: { name: string } | null
  to_ministry?: { name: string } | null
}

const STATUS_CFG: Record<string, { label: string; tone: StatusTone }> = {
  ativo:          { label: 'Ativo',          tone: 'success' },
  em_manutencao:  { label: 'Em manutenção',  tone: 'warning' },
  emprestado:     { label: 'Emprestado',     tone: 'info' },
  baixado:        { label: 'Baixado',        tone: 'danger' },
}

// Formatar valor no padrao brasileiro: R$ 1.000,00
function fmtBRL(v: number | null | undefined): string {
  if (v == null || isNaN(v)) return 'R$ 0,00'
  return v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}

// Depreciação (linear por vida útil) vive em lib/patrimonio-calc.ts — importado acima,
// compartilhado com o relatório para não divergir.

// Só é sucesso se o banco devolver a linha gravada
function writeError(res: { data: unknown; error: { message: string } | null }): string | null {
  if (res.error) return res.error.message
  if (!res.data || (Array.isArray(res.data) && res.data.length === 0)) return 'o banco não confirmou a gravação'
  return null
}

// Tipos fixos do bem (campo category) — gerenciado só manualmente pelo dropdown
const PATRIMONIO_TIPOS = [
  'Áudio', 'Vídeo', 'Iluminação', 'Informática', 'Climatização',
  'Instrumento Musical', 'Mobiliário', 'Eletrodoméstico', 'Estrutura', 'Outros',
]

const blank = {
  name: '', description: '', category: '', serial_number: '', barcode: '',
  acquisition_date: '', acquisition_value: '', useful_life_years: '5', depreciation_rate: '20',
  location_id: '', physical_location: '', ministry_id: '', notes: '', supplier: '', quantity: '1', nfe_key: '', nfe_file_path: '',
}

export default function PatrimonioPage() {
  const { profile, isAdmin } = useProfile()
  const [items,      setItems]      = useState<Patrimonio[]>([])
  const [locations,  setLocations]  = useState<{ id: string; name: string }[]>([])
  const [ministries, setMinistries] = useState<{ id: string; name: string }[]>([])
  const [loading,    setLoading]    = useState(true)
  const [showModal,  setShowModal]  = useState(false)
  const [editItem,   setEditItem]   = useState<Patrimonio | null>(null)
  const [form,       setForm]       = useState(blank)
  const [saving,     setSaving]     = useState(false)
  const [uploading,  setUploading]  = useState(false)
  const nfeParaRemover = useRef<string[]>([]) // caminhos de NF-e a apagar do storage ao salvar
  const [formError,  setFormError]  = useState<string | null>(null)
  const [success,    setSuccess]    = useState('')
  const [search,     setSearch]     = useState('')
  const [filterStatus, setFilterStatus] = useState('all')
  const [viewMode, setViewMode] = useState<'cards' | 'lista'>(() => {
    if (typeof window === 'undefined') return 'lista'
    try { return localStorage.getItem('patrimonio_view') === 'cards' ? 'cards' : 'lista' } catch { return 'lista' }
  })
  const [detail,     setDetail]     = useState<Patrimonio | null>(null)
  const [returnToDetailId, setReturnToDetailId] = useState<string | null>(null)
  const [emprestimos, setEmprestimos] = useState<any[]>([])
  const [manutAvisos, setManutAvisos] = useState<any[]>([])
  const [importPreview, setImportPreview] = useState<any[] | null>(null)
  const [importing, setImporting] = useState(false)
  const [importMsg, setImportMsg] = useState('')
  const [pendingChanges, setPendingChanges] = useState<any[]>([])
  const [showPending, setShowPending] = useState(false)
  const [syncing, setSyncing] = useState(false)
  const [syncMsg, setSyncMsg] = useState('')
  const [actionError, setActionError] = useState('')
  const [resolvingId, setResolvingId] = useState<string | null>(null)
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  const [bulkProgress, setBulkProgress] = useState<{ done: number; total: number } | null>(null)

  useEffect(() => { if (profile?.church_id) loadBase() }, [profile?.church_id])

  async function loadBase() {
    setLoading(true)
    const sb = createClient()
    const [{ data: pats }, { data: locs }, { data: mins }] = await Promise.all([
      sb.from('patrimonio')
        .select('*,ministry:ministries(name),location:locations(name)')
        .eq('church_id', profile!.church_id)
        .eq('is_active', true)
        .order('name'),
      sb.from('locations').select('id,name').eq('church_id', profile!.church_id).eq('is_active', true).order('name'),
      sb.from('ministries').select('id,name').eq('church_id', profile!.church_id).order('name'),
    ])
    if (pats) setItems(pats as Patrimonio[])
    if (locs) setLocations(locs)
    if (mins) setMinistries(mins)

    // Empréstimo em aberto: a movimentação mais recente do bem é um empréstimo
    // (os de ciclos anteriores já foram seguidos de uma devolução)
    const { data: emps } = await sb
      .from('patrimonio_movimentacoes')
      .select('id,patrimonio_id,type,responsible_person,expected_return_date,created_at,patrimonio:patrimonio(name,status)')
      .eq('church_id', profile!.church_id)
      .in('type', ['emprestimo', 'devolucao'])
      .order('created_at', { ascending: false })
    if (emps) {
      const ultimaPorBem = new Map<string, any>()
      for (const e of emps as any[]) if (!ultimaPorBem.has(e.patrimonio_id)) ultimaPorBem.set(e.patrimonio_id, e)
      setEmprestimos(Array.from(ultimaPorBem.values())
        .filter(e => e.type === 'emprestimo' && e.patrimonio?.status === 'emprestado')
        .sort((a, b) => (a.expected_return_date || '9999').localeCompare(b.expected_return_date || '9999')))
    }

    // Carregar propostas de alteração pendentes (sync planilha)
    const { data: pend } = await sb
      .from('patrimonio_pending_changes')
      .select('*')
      .eq('church_id', profile!.church_id)
      .eq('status', 'pendente')
      .order('created_at', { ascending: false })
    setPendingChanges(pend || [])

    // Carregar manutenções (mais recente por bem) para o alerta de next_maintenance_date
    const { data: manuts } = await sb
      .from('patrimonio_manutencoes')
      .select('patrimonio_id,date,next_maintenance_date,patrimonio:patrimonio(name,is_active)')
      .eq('church_id', profile!.church_id)
      .order('date', { ascending: false })
    const recentePorBem = new Map<string, any>()
    for (const m of (manuts || [])) {
      if (!recentePorBem.has(m.patrimonio_id)) recentePorBem.set(m.patrimonio_id, m) // desc → 1ª é a mais recente
    }
    setManutAvisos(Array.from(recentePorBem.values()).filter((m: any) => m.next_maintenance_date && m.patrimonio?.is_active))

    setLoading(false)
    return (pats as Patrimonio[]) || []
  }

  const formSnap = useRef(JSON.stringify(blank))
  const closeForm = useConfirmClose({
    dirty: showModal && JSON.stringify(form) !== formSnap.current, busy: saving, active: showModal,
    onClose: () => { setShowModal(false); setEditItem(null); if (returnToDetailId) { const r = items.find(x => x.id === returnToDetailId); if (r) setDetail(r); setReturnToDetailId(null) } },
  })

  function openNew() {
    nfeParaRemover.current = []
    formSnap.current = JSON.stringify(blank)
    setEditItem(null); setForm(blank); setFormError(null); setShowModal(true)
  }

  function openEdit(p: Patrimonio) {
    nfeParaRemover.current = []
    setEditItem(p)
    const initial = {
      name: p.name, description: p.description || '', category: p.category || '',
      serial_number: p.serial_number || '', barcode: p.barcode || '',
      acquisition_date: p.acquisition_date || '', acquisition_value: p.acquisition_value ? String(p.acquisition_value) : '',
      useful_life_years: String(p.useful_life_years), depreciation_rate: String(p.depreciation_rate),
      location_id: p.location_id || '', physical_location: p.physical_location || '',
      ministry_id: p.ministry_id || '', notes: p.notes || '', supplier: (p as any).supplier || '', quantity: String(p.quantity || 1), nfe_key: (p as any).nfe_key || '', nfe_file_path: (p as any).nfe_file_path || '',
    }
    formSnap.current = JSON.stringify(initial)
    setForm(initial)
    setFormError(null); setShowModal(true)
  }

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

  async function handleSave() {
    if (!form.name.trim()) { setFormError('Nome é obrigatório'); return }
    setSaving(true); setFormError(null)
    const sb = createClient()
    // arquivos de NF-e substituidos/removidos: storage primeiro; se falhar, nada e salvo
    for (const caminho of [...new Set(nfeParaRemover.current)].filter(c => c !== form.nfe_file_path)) {
      const del = await removerArquivoAnexo(sb, caminho, BUCKET_NFE)
      if ('erro' in del) { setFormError('Não foi possível remover o arquivo anterior da nota fiscal: ' + del.erro); setSaving(false); return }
    }
    nfeParaRemover.current = []
    const payload = {
      church_id:         profile!.church_id,
      name:              form.name.trim(),
      description:       form.description || null,
      category:          form.category || null,
      serial_number:     form.serial_number || null,
      barcode:           form.barcode || null,
      acquisition_date:  form.acquisition_date || null,
      acquisition_value: form.acquisition_value ? parseFloat(form.acquisition_value) : null,
      useful_life_years: parseInt(form.useful_life_years) || 5,
      depreciation_rate: parseTaxaDepreciacao(form.depreciation_rate),
      location_id:       form.location_id || null,
      physical_location: form.physical_location || null,
      ministry_id:       form.ministry_id || null,
      notes:             form.notes || null,
      supplier:          form.supplier || null,
      quantity:          parseInt(form.quantity) || 1,
      nfe_key:           form.nfe_key || null,
      nfe_file_path:     form.nfe_file_path || null,
    }

    if (editItem) {
      const { error } = await sb.from('patrimonio').update(payload).eq('id', editItem.id)
      if (error) { setFormError(error.message); setSaving(false); return }
      setSuccess('Bem atualizado!')
      try { await sb.from('audit_log').insert({ church_id: profile!.church_id, user_id: profile!.id, action: 'update_patrimonio', entity: 'patrimonio', description: 'Editou ' + payload.name }) } catch (_) {}
    } else {
      const { error } = await sb.from('patrimonio').insert(payload)
      if (error) { setFormError(error.message); setSaving(false); return }
      setSuccess('Bem cadastrado!')
      try { await sb.from('audit_log').insert({ church_id: profile!.church_id, user_id: profile!.id, action: 'create_patrimonio', entity: 'patrimonio', description: 'Cadastrou ' + payload.name }) } catch (_) {}
    }

    setShowModal(false); setForm(blank); setEditItem(null)
    setTimeout(() => setSuccess(''), 3000)
    const items2 = await loadBase()
    if (returnToDetailId) {
      const reopened = (items2 || []).find((x: Patrimonio) => x.id === returnToDetailId)
      if (reopened) setDetail(reopened)
      setReturnToDetailId(null)
    }
    setSaving(false)
  }

  async function handleImportFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    setImportMsg('')
    const Papa = (await import('papaparse')).default
    const text = await file.text()
    const parsed = Papa.parse(text, { header: true, skipEmptyLines: true })

    // Mapear colunas da planilha (mesmo parser usado pelo sync — lib/patrimonio-planilha)
    const rows = (parsed.data as any[])
      .map(mapRowPlanilha)
      .filter(r => r.external_id && r.name) // ignorar linhas sem ID ou nome

    // Mapa de items existentes por external_id
    const byExternalId = new Map(items.filter(i => (i as any).external_id).map(i => [(i as any).external_id, i]))
    // Mapa por Nome+Modelo (normalizado) para detectar possiveis duplicatas
    const normalize = (s: string) => (s || '').toLowerCase().replace(/\s+/g, ' ').trim()
    const byNomeModelo = new Map<string, any>()
    items.forEach(i => {
      const key = normalize(i.name) + '|' + normalize(i.description || '')
      byNomeModelo.set(key, i)
    })

    const preview = rows.map(r => {
      // 1. Se external_id ja existe -> atualizar
      if (byExternalId.has(r.external_id)) {
        return { ...r, action: 'atualizar', warning: false, selected: true }
      }
      // 2. Se nao existe por ID mas existe Nome+Modelo igual -> possivel duplicata
      const keyNM = normalize(r.name) + '|' + normalize(r.description || '')
      if (byNomeModelo.has(keyNM)) {
        return { ...r, action: 'criar', warning: true, selected: false } // desmarcado por padrao
      }
      // 3. Novo item limpo
      return { ...r, action: 'criar', warning: false, selected: true }
    })

    setImportPreview(preview)
    e.target.value = ''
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

    for (const row of importPreview.filter((r: any) => r.selected)) {
      const ministry_id = await resolveMinistryId(sb, profile!.church_id, row.ministerio || '', minCache)
      const payload = {
        church_id:         profile!.church_id,
        external_id:       row.external_id,
        name:              row.name,
        quantity:          row.quantity,
        description:       row.description || null,
        serial_number:     row.serial_number || null,
        barcode:           row.barcode || null,
        acquisition_date:  row.acquisition_date,
        acquisition_value: row.acquisition_value,
        useful_life_years: row.useful_life_years,
        depreciation_rate: row.depreciation_rate,
        nfe_key:           row.nfe_key || null,
        supplier:          row.supplier || null,
        ministry_id:       ministry_id,
      }

      if (row.action === 'atualizar') {
        const existing = items.find(i => (i as any).external_id === row.external_id)
        const falha = existing
          ? writeError(await sb.from('patrimonio').update(payload).eq('id', existing.id).select('id'))
          : 'bem não encontrado'
        if (falha) falhas.push(row.name + ' (' + falha + ')')
        else atualizados++
      } else {
        const falha = writeError(await sb.from('patrimonio').insert(payload).select('id'))
        if (falha) falhas.push(row.name + ' (' + falha + ')')
        else criados++
      }
    }

    setImportMsg(criados + ' criado(s), ' + atualizados + ' atualizado(s)')
    if (falhas.length) setActionError(falhas.length + ' linha(s) não foram gravadas: ' + falhas.slice(0, 5).join('; ') + (falhas.length > 5 ? '; ...' : ''))
    setImportPreview(null)
    setImporting(false)
    await loadBase()
    setTimeout(() => setImportMsg(''), 5000)
  }

  async function exportDepreciacao() {
    const { utils, writeFile } = await import('xlsx')
    const rows = items.map(p => {
      const qtd = p.quantity || 1
      const vUnit = p.acquisition_value || 0
      const vAquisTotal = vUnit * qtd
      const vAtualTotal = valorAtual(p)
      const anos = p.acquisition_date ? ((Date.now() - new Date(p.acquisition_date).getTime()) / (1000*60*60*24*365.25)) : 0
      return {
        'Bem': p.name,
        'Categoria': p.category || '—',
        'Ministério': p.ministry?.name || '—',
        'Qtd': qtd,
        'Status': STATUS_CFG[p.status].label,
        'Data aquisição': p.acquisition_date ? formatDate(p.acquisition_date) : '—',
        'Valor unit.': vUnit ? fmtBRL(vUnit) : '—',
        'Valor aquisição total': vAquisTotal ? fmtBRL(vAquisTotal) : '—',
        'Anos de uso': anos.toFixed(1),
        'Taxa depreciação': p.depreciation_rate + '%',
        'Valor atual': fmtBRL(vAtualTotal),
        'Depreciação acumulada': fmtBRL(vAquisTotal - vAtualTotal),
      }
    })
    const ws = utils.json_to_sheet(rows)
    const wb = utils.book_new()
    utils.book_append_sheet(wb, ws, 'Depreciação')
    ws['!cols'] = Object.keys(rows[0]||{}).map(k => ({ wch: Math.max(k.length, 14) }))
    writeFile(wb, 'patrimonio-depreciacao-' + new Date().toISOString().split('T')[0] + '.xlsx')
  }

  async function exportDepreciacaoPDF() {
    const { default: jsPDF } = await import('jspdf')
    const { default: autoTable } = await import('jspdf-autotable')
    const doc = new jsPDF({ orientation: 'landscape', format: 'a4' })
    const church = profile?.church?.name || 'Poiema'
    const today = new Date().toLocaleDateString('pt-BR', { day: '2-digit', month: 'long', year: 'numeric' })

    doc.setFillColor(17,17,19); doc.rect(0,0,297,30,'F')
    doc.setTextColor(250,250,250); doc.setFontSize(16); doc.setFont('helvetica','bold')
    doc.text('Relatório de Depreciação — Patrimônio', 14, 12)
    doc.setFontSize(10); doc.setFont('helvetica','normal'); doc.setTextColor(161,161,170)
    doc.text(church + ' · Gerado em ' + today, 14, 20)

    const totalAq = items.reduce((s,p) => s + valorAquisicaoTotal(p), 0)
    const totalAt = items.reduce((s,p) => s + valorAtual(p), 0)
    doc.text('Valor total de aquisição: ' + fmtBRL(totalAq) + '  ·  Valor atual: ' + fmtBRL(totalAt) + '  ·  Depreciação: ' + fmtBRL(totalAq-totalAt), 14, 26)

    const head = [['Bem','Categoria','Qtd','Aquisição','Valor aquis.','Anos','Taxa','Valor atual','Depreciado']]
    const body = items.map(p => {
      const vAquisTotal = valorAquisicaoTotal(p)
      const vAtualTotal = valorAtual(p)
      const anos = p.acquisition_date ? ((Date.now() - new Date(p.acquisition_date).getTime()) / (1000*60*60*24*365.25)) : 0
      return [
        p.name, p.category || '—', p.quantity || 1,
        p.acquisition_date ? formatDate(p.acquisition_date) : '—',
        fmtBRL(vAquisTotal), anos.toFixed(1), p.depreciation_rate + '%',
        fmtBRL(vAtualTotal), fmtBRL(vAquisTotal - vAtualTotal),
      ]
    })

    autoTable(doc, {
      head, body, startY: 34,
      styles: { fontSize: 8, cellPadding: 3 },
      headStyles: { fillColor: [99,102,241], textColor: [255,255,255], fontStyle: 'bold' },
      alternateRowStyles: { fillColor: [248,248,250] },
    })

    doc.save('patrimonio-depreciacao-' + new Date().toISOString().split('T')[0] + '.pdf')
  }

  // ── Sync com a planilha (propostas de alteração) ──
  async function verificarPlanilha() {
    setSyncing(true); setSyncMsg('')
    try {
      const res = await fetch('/api/patrimonio/sync-planilha', { method: 'POST' })
      const json = await res.json()
      if (!json.ok) {
        setSyncMsg('Erro: ' + (json.error || 'falha na verificação'))
      } else {
        setSyncMsg(json.novas + ' nova(s), ' + json.atualizadas + ' atualizada(s) · ' + json.total_pendentes + ' pendente(s)')
        await loadBase()
        if (json.total_pendentes > 0) setShowPending(true)
      }
    } catch (e: any) {
      setSyncMsg('Erro: ' + e.message)
    }
    setSyncing(false)
    setTimeout(() => setSyncMsg(''), 6000)
  }

  // Aplica a proposta no Gestoque (insert/update em patrimonio). Não mexe no status.
  // Retorna null só quando o banco confirmou; senão, o motivo.
  async function aplicarNoGestoque(prop: any, sb: any): Promise<string | null> {
    const pd = prop.proposed_data || {}
    if (prop.change_type === 'criar') {
      const extId = pd.external_id || prop.external_id
      const dados = {
        name:              pd.name,
        quantity:          pd.quantity ?? 1,
        description:       pd.description ?? null,
        serial_number:     pd.serial_number ?? null,
        barcode:           pd.barcode ?? null,
        acquisition_date:  pd.acquisition_date ?? null,
        acquisition_value: pd.acquisition_value ?? null,
        useful_life_years: pd.useful_life_years ?? 5,
        depreciation_rate: pd.depreciation_rate ?? 20,
        nfe_key:           pd.nfe_key ?? null,
        supplier:          pd.supplier ?? null,
        ministry_id:       pd.ministry_id ?? null,
      }
      // Idempotência: se já existe um bem ativo com esse external_id, atualiza em vez de duplicar.
      let existingId: string | null = null
      if (extId) {
        const { data: ex, error } = await sb.from('patrimonio')
          .select('id')
          .eq('church_id', profile!.church_id)
          .eq('external_id', extId)
          .eq('is_active', true)
          .maybeSingle()
        if (error) return error.message
        existingId = ex?.id || null
      }
      return writeError(existingId
        ? await sb.from('patrimonio').update(dados).eq('id', existingId).select('id')
        : await sb.from('patrimonio').insert({ church_id: profile!.church_id, external_id: extId, ...dados }).select('id'))
    }
    if (prop.change_type === 'atualizar') {
      if (!prop.patrimonio_id) return 'proposta sem bem vinculado'
      const upd: any = {}
      for (const f of (prop.diff_fields || [])) upd[f] = pd[f] ?? null
      return writeError(await sb.from('patrimonio').update(upd).eq('id', prop.patrimonio_id).select('id'))
    }
    return null // 'sumiu_planilha': nada em patrimonio — só resolve o status depois
  }

  const nomeProposta = (p: any) => p.proposed_data?.name || p.current_data?.name || p.external_id

  async function resolverPropostas(ids: string[], status: 'aprovado' | 'rejeitado', sb: any): Promise<string | null> {
    const { data, error } = await sb.from('patrimonio_pending_changes')
      .update({ status, resolved_at: new Date().toISOString(), resolved_by: profile!.id })
      .in('id', ids)
      .select('id')
    if (error) return error.message
    return (data?.length ?? 0) < ids.length ? 'o banco não confirmou a gravação' : null
  }

  async function aprovarProposta(prop: any) {
    setResolvingId(prop.id); setActionError('')
    const sb = createClient()
    const falha = await aplicarNoGestoque(prop, sb)
    if (falha) {
      setActionError('Não foi possível aprovar "' + nomeProposta(prop) + '": ' + falha + '. A mudança continua na fila.')
    } else {
      const falhaStatus = await resolverPropostas([prop.id], 'aprovado', sb)
      if (falhaStatus) setActionError('"' + nomeProposta(prop) + '" foi gravado, mas a proposta não saiu da fila: ' + falhaStatus + '.')
    }
    setResolvingId(null)
    await loadBase()
  }

  async function rejeitarProposta(prop: any) {
    setResolvingId(prop.id); setActionError('')
    const falha = await resolverPropostas([prop.id], 'rejeitado', createClient())
    if (falha) setActionError('Não foi possível rejeitar "' + nomeProposta(prop) + '": ' + falha + '. A mudança continua na fila.')
    setResolvingId(null)
    await loadBase()
  }

  // ── Ações em massa ──
  async function aprovarEmLote(props: any[]) {
    if (props.length === 0) return
    const sb = createClient()
    setBulkProgress({ done: 0, total: props.length })
    const ids: string[] = []
    const falhas: string[] = []
    setActionError('')
    for (let i = 0; i < props.length; i++) {
      const falha = await aplicarNoGestoque(props[i], sb)
      if (falha) falhas.push(nomeProposta(props[i]) + ' (' + falha + ')')
      else ids.push(props[i].id)
      setBulkProgress({ done: i + 1, total: props.length })
    }
    // Marca de uma vez só as que o banco confirmou
    const falhaStatus = ids.length ? await resolverPropostas(ids, 'aprovado', sb) : null
    const avisos: string[] = []
    if (falhas.length) avisos.push(falhas.length + ' mudança(s) não foram gravadas e continuam na fila: ' + falhas.slice(0, 5).join('; ') + (falhas.length > 5 ? '; ...' : ''))
    if (falhaStatus) avisos.push('Bens gravados, mas as propostas não saíram da fila: ' + falhaStatus)
    setActionError(avisos.join('. '))
    setBulkProgress(null)
    setSelectedIds(new Set())
    await loadBase()
  }

  async function rejeitarEmLote(props: any[]) {
    if (props.length === 0) return
    setActionError('')
    setBulkProgress({ done: props.length, total: props.length })
    const falha = await resolverPropostas(props.map(p => p.id), 'rejeitado', createClient())
    if (falha) setActionError('Não foi possível rejeitar todas as mudanças: ' + falha + '. As que continuam na fila não foram rejeitadas.')
    setBulkProgress(null)
    setSelectedIds(new Set())
    await loadBase()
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

  const CAMPO_LABEL: Record<string, string> = {
    name: 'Nome', quantity: 'Quantidade', description: 'Descrição', serial_number: 'Nº de série',
    barcode: 'Cód. de barras', acquisition_date: 'Data de aquisição', acquisition_value: 'Valor',
    useful_life_years: 'Vida útil', depreciation_rate: 'Depreciação anual', nfe_key: 'Nº da NF',
    supplier: 'Fornecedor', ministry_id: 'Ministério',
  }

  function displayCampo(f: string, v: any): string {
    if (v === null || v === undefined || v === '') return '—'
    if (f === 'acquisition_value') return fmtBRL(Number(v))
    if (f === 'acquisition_date') return new Date(v + 'T12:00:00').toLocaleDateString('pt-BR')
    if (f === 'depreciation_rate') return v + '%'
    if (f === 'ministry_id') { const m = ministries.find(x => x.id === v); return m ? m.name : String(v) }
    return String(v)
  }

  function changeView(v: 'cards' | 'lista') {
    setViewMode(v)
    try { localStorage.setItem('patrimonio_view', v) } catch {}
  }

  const filtered = items.filter(p => {
    if (filterStatus !== 'all' && p.status !== filterStatus) return false
    if (search && !p.name.toLowerCase().includes(search.toLowerCase())) return false
    return true
  })

  const totalAquisicao = items.reduce((s, p) => s + valorAquisicaoTotal(p), 0)
  const totalAtual = items.reduce((s, p) => s + valorAtual(p), 0)

  if (loading) return <div className="ui-empty">Carregando...</div>

  return (
    <div className="ui-page-wide">
      {detail ? (
        <PatrimonioDetalhe item={detail} ministries={ministries} onBack={() => { setDetail(null); loadBase() }} onEdit={(p) => { setReturnToDetailId(p.id); openEdit(p) }} isAdmin={isAdmin} profile={profile}/>
      ) : (
      <>
      {/* Header */}
      <PageHeader title="Patrimônio" description="Gestão de bens imobilizados" action={
        <div className="ui-head-actions">
          {pendingChanges.length > 0 && (
            <Button icon="notice" onClick={() => setShowPending(true)}>Mudanças pendentes <StatusBadge tone="warning">{pendingChanges.length}</StatusBadge></Button>
          )}
          {isAdmin && (
            <Button icon="sync" onClick={verificarPlanilha} disabled={syncing}>{syncing ? 'Verificando...' : 'Verificar planilha agora'}</Button>
          )}
          {isAdmin && (
            <label className="ui-btn ui-btn-secondary ui-btn-md">
              <Icon name="upload" />Importar planilha
              <input type="file" accept=".csv" onChange={handleImportFile} style={{ display: 'none' }}/>
            </label>
          )}
          {items.length > 0 && (
            <>
              <Button icon="file" onClick={exportDepreciacao}>Excel</Button>
              <Button icon="file" onClick={exportDepreciacaoPDF}>PDF</Button>
            </>
          )}
          {isAdmin && <Button variant="primary" icon="add" onClick={openNew}>Novo bem</Button>}
        </div>
      } />

      {success && <div className="ui-alert ui-alert-success" role="status"><Icon name="success" />{success}</div>}

      {importMsg && <div className="ui-alert ui-alert-info" role="status"><Icon name="info" />Importação: {importMsg}</div>}

      {actionError && <div className="ui-alert ui-alert-danger" role="alert"><Icon name="error" />{actionError}</div>}

      {syncMsg && <div className="ui-alert ui-alert-info" role="status"><Icon name="info" />{syncMsg}</div>}

      {/* Alertas de emprestimos pendentes */}
      {emprestimos.length > 0 && (() => {
        const hoje = todayInSaoPaulo()
        const vencidos = emprestimos.filter(e => e.expected_return_date && e.expected_return_date < hoje)
        const proximos = emprestimos.filter(e => {
          if (!e.expected_return_date) return false
          const diff = daysBetween(hoje, e.expected_return_date)
          return diff >= 0 && diff <= 7
        })
        if (vencidos.length === 0 && proximos.length === 0 && emprestimos.length === 0) return null
        return (
          <>
            {vencidos.length > 0 && (
              <div className="ui-alert ui-alert-danger ui-alert-list">
                <strong>{vencidos.length} empréstimo(s) com devolução vencida</strong>
                {vencidos.map(e => (
                  <div key={e.id}>
                    <b>{e.patrimonio?.name}</b> — {e.responsible_person} · venceu em {new Date(e.expected_return_date + 'T12:00:00').toLocaleDateString('pt-BR')}
                  </div>
                ))}
              </div>
            )}
            {proximos.length > 0 && (
              <div className="ui-alert ui-alert-warning ui-alert-list">
                <strong>{proximos.length} devolução(ões) nos próximos 7 dias</strong>
                {proximos.map(e => (
                  <div key={e.id}>
                    <b>{e.patrimonio?.name}</b> — {e.responsible_person} · devolver até {new Date(e.expected_return_date + 'T12:00:00').toLocaleDateString('pt-BR')}
                  </div>
                ))}
              </div>
            )}
          </>
        )
      })()}

      {/* Alertas de manutenção a vencer/vencida (next_maintenance_date da manutenção mais recente) */}
      {manutAvisos.length > 0 && (() => {
        const hoje = todayInSaoPaulo()
        const dias = (d: string) => daysBetween(hoje, d)
        const vencidas = manutAvisos.filter(m => m.next_maintenance_date < hoje)
        const proximas = manutAvisos.filter(m => {
          const diff = dias(m.next_maintenance_date)
          return diff >= 0 && diff <= 30
        })
        if (vencidas.length === 0 && proximas.length === 0) return null
        return (
          <>
            {vencidas.length > 0 && (
              <div className="ui-alert ui-alert-danger ui-alert-list">
                <strong>{vencidas.length} manutenção(ões) vencida(s)</strong>
                {vencidas.map(m => (
                  <div key={m.patrimonio_id}>
                    <b>{m.patrimonio?.name}</b> · prevista {new Date(m.next_maintenance_date + 'T12:00:00').toLocaleDateString('pt-BR')} ({Math.abs(dias(m.next_maintenance_date))} dias atrás)
                  </div>
                ))}
              </div>
            )}
            {proximas.length > 0 && (
              <div className="ui-alert ui-alert-warning ui-alert-list">
                <strong>{proximas.length} manutenção(ões) nos próximos 30 dias</strong>
                {proximas.map(m => (
                  <div key={m.patrimonio_id}>
                    <b>{m.patrimonio?.name}</b> · até {new Date(m.next_maintenance_date + 'T12:00:00').toLocaleDateString('pt-BR')} {dias(m.next_maintenance_date) === 0 ? '(hoje)' : `(em ${dias(m.next_maintenance_date)} dias)`}
                  </div>
                ))}
              </div>
            )}
          </>
        )
      })()}

      {/* Cards resumo */}
      <div className="ui-form-grid ui-mb">
        <Card>
          <div className="ui-stat-label">Total de bens</div>
          <div className="ui-stat-value">{items.length}</div>
        </Card>
        <Card>
          <div className="ui-stat-label">Valor de aquisição</div>
          <div className="ui-stat-value" style={{ color: 'var(--ok)' }}>{fmtBRL(totalAquisicao)}</div>
        </Card>
        <Card>
          <div className="ui-stat-label">Valor atual (depreciado)</div>
          <div className="ui-stat-value" style={{ color: 'var(--low)' }}>{fmtBRL(totalAtual)}</div>
        </Card>
      </div>

      {/* Filtros */}
      <div className="ui-filters">
        <SearchInput value={search} onChange={setSearch} placeholder="Buscar bem..." />
        <select value={filterStatus} onChange={e => setFilterStatus(e.target.value)} aria-label="Status">
          <option value="all">Todos os status</option>
          <option value="ativo">Ativo</option>
          <option value="em_manutencao">Em manutenção</option>
          <option value="emprestado">Emprestado</option>
          <option value="baixado">Baixado</option>
        </select>
        <div style={{ display: 'flex' }}><ViewToggle value={viewMode === 'cards' ? 'cards' : 'list'} onChange={v => changeView(v === 'cards' ? 'cards' : 'lista')} /></div>
      </div>

      {/* Lista */}
      {filtered.length === 0 ? (
        <Card className="ui-empty">{items.length === 0 ? 'Nenhum bem cadastrado ainda.' : 'Nenhum bem encontrado com os filtros.'}</Card>
      ) : viewMode === 'lista' ? (
        <Table<Patrimonio>
          rows={filtered}
          rowKey={p => p.id}
          onRowClick={p => setDetail(p)}
          columns={[
            { header: 'Nome', kind: 'primary', sortValue: p => p.name, cell: p => <>{p.name}{p.quantity > 1 && <span className="ui-hint"> ×{p.quantity}</span>}</> },
            { header: 'Categoria', sortValue: p => p.category || '', cell: p => p.category || '—' },
            { header: 'Ministério', sortValue: p => p.ministry?.name || '', cell: p => p.ministry?.name || '—' },
            { header: 'Status', cell: p => <StatusBadge tone={STATUS_CFG[p.status].tone}>{STATUS_CFG[p.status].label}</StatusBadge> },
            { header: 'Valor atual', align: 'right', sortValue: p => p.acquisition_value ? valorAtual(p) : 0, cell: p => <span style={{ fontFamily: 'var(--font-mono)' }}>{p.acquisition_value ? fmtBRL(valorAtual(p)) : '—'}</span> },
            { header: 'Ações', kind: 'actions', cell: p => <Button size="sm" onClick={() => setDetail(p)}>Ver</Button> },
          ]}
        />
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: 'var(--space-3)' }}>
          {filtered.map(p => {
            const st = STATUS_CFG[p.status]
            return (
              <Card key={p.id} onClick={() => setDetail(p)} style={{ cursor: 'pointer' }}>
                <div className="ui-panel-head" style={{ alignItems: 'flex-start' }}>
                  <div style={{ fontSize: 'var(--fs-body)', fontWeight: 600, minWidth: 0 }}>{p.name}{p.quantity > 1 && <span className="ui-hint"> ×{p.quantity}</span>}</div>
                  <StatusBadge tone={st.tone}>{st.label}</StatusBadge>
                </div>
                <div className="ui-meta">
                  {p.category && <span><Icon name="folder" size={14} />{p.category}</span>}
                  {p.ministry?.name && <span><Icon name="members" size={14} />{p.ministry.name}</span>}
                  {p.physical_location && <span><Icon name="location" size={14} />{p.physical_location}</span>}
                </div>
                {p.acquisition_value && (
                  <div className="ui-panel-head" style={{ marginBottom: 0, marginTop: 'var(--space-3)', paddingTop: 'var(--space-3)', borderTop: '1px solid var(--border)' }}>
                    <span className="ui-stat-label">Valor atual</span>
                    <span style={{ fontWeight: 600, fontFamily: 'var(--font-mono)' }}>{fmtBRL(valorAtual(p))}</span>
                  </div>
                )}
              </Card>
            )
          })}
        </div>
      )}

      {/* Modal de preview da importacao */}
      {importPreview && (
        <div className="ui-overlay">
          <Card className="ui-modal" style={{ maxWidth: '900px' }}>
            <div className="ui-modal-head" style={{ flexWrap: 'wrap' }}>
              <h3 className="ui-section-title" style={{ margin: 0, flex: 1 }}>Prévia da importação</h3>
              <StatusBadge tone="success">{importPreview.filter(r => r.action === 'criar' && r.selected).length} novos</StatusBadge>
              <StatusBadge tone="warning">{importPreview.filter(r => r.action === 'atualizar' && r.selected).length} atualizações</StatusBadge>
              {importPreview.some(r => r.warning) && <StatusBadge tone="warning">{importPreview.filter(r => r.warning).length} possíveis duplicatas</StatusBadge>}
            </div>
            <div className="ui-modal-body" style={{ overflowX: 'auto' }}>
              <table className="ui-plain-table">
                <thead>
                  <tr>
                    {['', 'ID', 'Nome', 'Modelo', 'Qtd', 'Valor', 'Ação'].map(h => <th key={h}>{h}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {importPreview.map((r, i) => (
                    <tr key={i} style={{ background: r.warning ? 'var(--low-dim)' : 'transparent' }}>
                      <td>
                        <input type="checkbox" checked={r.selected} style={{ width: 'auto' }} onChange={() => {
                          setImportPreview(prev => prev!.map((x, xi) => xi === i ? { ...x, selected: !x.selected } : x))
                        }}/>
                      </td>
                      <td style={{ fontFamily: 'var(--font-mono)', color: 'var(--text-3)' }}>{r.external_id}</td>
                      <td>
                        {r.name}
                        {r.warning && <span className="ui-hint" style={{ color: 'var(--low)' }}> já existe similar</span>}
                      </td>
                      <td style={{ color: 'var(--text-3)' }}>{r.description || '—'}</td>
                      <td style={{ fontFamily: 'var(--font-mono)' }}>{r.quantity}</td>
                      <td style={{ fontFamily: 'var(--font-mono)' }}>{r.acquisition_value ? fmtBRL(r.acquisition_value) : '—'}</td>
                      <td><StatusBadge tone={r.action === 'criar' ? 'success' : 'warning'}>{r.action === 'criar' ? 'Novo' : 'Atualizar'}</StatusBadge></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="ui-modal-foot ui-actions">
              <Button onClick={() => setImportPreview(null)}>Cancelar</Button>
              <Button variant="primary" onClick={confirmImport} disabled={importing}>
                {importing ? 'Importando...' : 'Confirmar ' + importPreview.filter(r => r.selected).length + ' selecionado(s)'}
              </Button>
            </div>
          </Card>
        </div>
      )}

      </>
      )}

      {/* Modal de cadastro/edição — overlay flutuante, aparece sobre a lista ou a ficha */}
      {showModal && (
        <div className="ui-overlay">
        <Card className="ui-modal" style={{ maxWidth: '760px' }}>
          <div className="ui-modal-head"><h3 className="ui-section-title" style={{ margin: 0 }}>{editItem ? 'Editar bem' : 'Novo bem'}</h3></div>
          <div className="ui-modal-body">
          {/* Campos essenciais */}
          <div className="ui-form-grid">
            <div style={{ gridColumn: '1 / -1' }}>
              <label className="ui-label">Nome *</label>
              <input value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} placeholder="Ex: Projetor Epson, Mesa de Som..."/>
            </div>
            <div>
              <label className="ui-label">Categoria (tipo do bem)</label>
              <select value={form.category} onChange={e => setForm(f => ({ ...f, category: e.target.value }))}>
                <option value="">Selecione...</option>
                {PATRIMONIO_TIPOS.map(t => <option key={t} value={t}>{t}</option>)}
              </select>
            </div>
            <div><label className="ui-label">Quantidade</label><input type="number" min="1" value={form.quantity} onChange={e => setForm(f => ({ ...f, quantity: e.target.value }))}/></div>
            <div>
              <label className="ui-label">Localização</label>
              <select value={form.location_id} onChange={e => setForm(f => ({ ...f, location_id: e.target.value }))}>
                <option value="">Selecione...</option>
                {locations.map(l => <option key={l.id} value={l.id}>{l.name}</option>)}
              </select>
            </div>
            <div>
              <label className="ui-label">Ministério responsável</label>
              <select value={form.ministry_id} onChange={e => setForm(f => ({ ...f, ministry_id: e.target.value }))}>
                <option value="">Selecione...</option>
                {ministries.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
              </select>
            </div>
          </div>
          {/* Campos avançados — colapsável */}
          <details open={!editItem || !!(form.serial_number || form.barcode || form.acquisition_date || form.acquisition_value || form.physical_location || form.supplier || form.nfe_key || form.nfe_file_path || form.notes)}>
            <summary className="ui-btn ui-btn-secondary ui-btn-sm" style={{ listStyle: 'none' }}>
              <span className="ui-chevron" style={{ display: 'inline-flex' }}><Icon name="chevron" size={14} /></span>Mais detalhes
            </summary>
            <div className="ui-form-grid" style={{ marginTop: 'var(--space-3)' }}>
              <div><label className="ui-label">Nº de série</label><input value={form.serial_number} onChange={e => setForm(f => ({ ...f, serial_number: e.target.value }))}/></div>
              <div><label className="ui-label">Código de barras</label><input value={form.barcode} onChange={e => setForm(f => ({ ...f, barcode: e.target.value }))}/></div>
              <div><label className="ui-label">Data de aquisição</label><input type="date" value={form.acquisition_date} onChange={e => setForm(f => ({ ...f, acquisition_date: e.target.value }))}/></div>
              <div><label className="ui-label">Valor de aquisição (R$)</label><input type="number" step="0.01" value={form.acquisition_value} onChange={e => setForm(f => ({ ...f, acquisition_value: e.target.value }))}/></div>
              <div><label className="ui-label">Vida útil (anos)</label><input type="number" value={form.useful_life_years} onChange={e => setForm(f => ({ ...f, useful_life_years: e.target.value }))}/></div>
              <div><label className="ui-label">Depreciação anual (%)</label><input type="number" step="0.1" value={form.depreciation_rate} onChange={e => setForm(f => ({ ...f, depreciation_rate: e.target.value }))}/></div>
              <div><label className="ui-label">Localização física</label><input value={form.physical_location} onChange={e => setForm(f => ({ ...f, physical_location: e.target.value }))} placeholder="Ex: Sala de som, Auditório..."/></div>
              <div><label className="ui-label">Fornecedor</label><input value={form.supplier} onChange={e => setForm(f => ({ ...f, supplier: e.target.value }))} placeholder="Onde foi adquirido"/></div>
              <div><label className="ui-label">Chave da NF-e</label><input value={form.nfe_key} onChange={e => setForm(f => ({ ...f, nfe_key: e.target.value.replace(/\D/g, '').slice(0,44) }))} placeholder="44 dígitos" style={{ fontFamily:'var(--font-mono)', fontSize:'12px' }}/></div>
              <div style={{ gridColumn: '1 / -1' }}>
                <label className="ui-label">Foto / arquivo da nota fiscal</label>
                <div style={{ display:'flex', gap:'8px', alignItems:'center', flexWrap:'wrap' }}>
                  <input type="file" accept="image/*,.pdf,.xml" onChange={handleUploadNfe} style={{ fontSize:'12px' }}/>
                  {uploading && <span style={{ fontSize:'12px', color:'var(--text-3)' }}>Enviando...</span>}
                  {form.nfe_file_path && (
                    <>
                      <a href="#" onClick={e => { e.preventDefault(); abrirAnexo(createClient(), form.nfe_file_path, BUCKET_NFE).then(err => err && setFormError(err)) }} className="ui-btn ui-btn-secondary ui-btn-sm"><Icon name="file" size={14} />Ver arquivo</a>
                      <Button size="sm" variant="danger" icon="delete" onClick={() => { nfeParaRemover.current.push(form.nfe_file_path); setForm(f => ({ ...f, nfe_file_path: '' })) }}>Remover arquivo</Button>
                    </>
                  )}
                </div>
              </div>
              <div style={{ gridColumn: '1 / -1' }}><label className="ui-label">Observações</label><input value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))}/></div>
            </div>
          </details>
          </div>
          <div className="ui-modal-foot">
            {formError && <div className="ui-alert ui-alert-danger" role="alert"><Icon name="error" />{formError}</div>}
            <div className="ui-actions">
              <Button onClick={closeForm} disabled={saving}>Cancelar</Button>
              <Button variant="primary" onClick={handleSave} disabled={saving}>{saving ? 'Salvando...' : editItem ? 'Atualizar' : 'Cadastrar'}</Button>
            </div>
          </div>
        </Card>
        </div>
      )}

      {/* Modal de propostas de alteração da planilha — overlay, aparece sobre lista ou ficha */}
      {showPending && (
        <div className="ui-overlay">
          <Card className="ui-modal" style={{ maxWidth: '760px' }}>
            <div className="ui-modal-head">
              <h3 className="ui-section-title" style={{ margin: 0, flex: 1 }}>Mudanças pendentes da planilha ({pendingChanges.length})</h3>
              <Button size="sm" icon="close" onClick={() => setShowPending(false)}>Fechar</Button>
            </div>
            <div className="ui-modal-body">
            {actionError && <div className="ui-alert ui-alert-danger" role="alert"><Icon name="error" />{actionError}</div>}
            {pendingChanges.length === 0 ? (
              <div className="ui-empty">Nenhuma mudança pendente.</div>
            ) : (
              <>
              {/* Barra de ações em massa */}
              {isAdmin && (
                <div className="ui-head-actions" style={{ alignItems: 'center', marginBottom: 'var(--space-3)', paddingBottom: 'var(--space-3)', borderBottom: '1px solid var(--border)' }}>
                  <label className="ui-check">
                    <input type="checkbox" checked={selectedIds.size === pendingChanges.length && pendingChanges.length > 0} onChange={toggleSelectAll} disabled={!!bulkProgress}/>
                    Selecionar todas
                  </label>
                  {selectedIds.size > 0 && <span style={{ fontSize: '12px', color: 'var(--text-3)' }}>{selectedIds.size} selecionada(s)</span>}
                  <div style={{ flex: 1 }}/>
                  {bulkProgress ? (
                    <span style={{ fontSize: '13px', color: 'var(--low)', fontWeight: '600' }}>Aplicando {bulkProgress.done}/{bulkProgress.total}...</span>
                  ) : (
                    <div className="ui-head-actions">
                      <Button size="sm" variant="primary" onClick={async () => { if (await confirmDialog({ title: 'Aprovar propostas', message: 'Aprovar as ' + selectedIds.size + ' propostas selecionadas?', confirmLabel: 'Aprovar', danger: false })) aprovarEmLote(pendingChanges.filter(p => selectedIds.has(p.id))) }} disabled={selectedIds.size === 0}>Aprovar selecionadas</Button>
                      <Button size="sm" onClick={async () => { if (await confirmDialog({ title: 'Rejeitar propostas', message: 'Rejeitar as ' + selectedIds.size + ' propostas selecionadas?', confirmLabel: 'Rejeitar' })) rejeitarEmLote(pendingChanges.filter(p => selectedIds.has(p.id))) }} disabled={selectedIds.size === 0}>Rejeitar selecionadas</Button>
                      <Button size="sm" icon="success" onClick={async () => { if (await confirmDialog({ title: 'Aprovar propostas', message: 'Aprovar TODAS as ' + pendingChanges.length + ' propostas pendentes?', confirmLabel: 'Aprovar', danger: false })) aprovarEmLote(pendingChanges) }}>Aprovar todas</Button>
                      <Button size="sm" variant="danger" onClick={async () => { if (await confirmDialog({ title: 'Rejeitar propostas', message: 'Rejeitar TODAS as ' + pendingChanges.length + ' propostas pendentes?', confirmLabel: 'Rejeitar' })) rejeitarEmLote(pendingChanges) }}>Rejeitar todas</Button>
                    </div>
                  )}
                </div>
              )}
              <div className="ui-stack">
                {pendingChanges.map((prop) => {
                  const pd = prop.proposed_data || {}
                  const cd = prop.current_data || {}
                  const cfg: { label: string; tone: StatusTone } = prop.change_type === 'criar'
                    ? { label: 'Novo item', tone: 'success' }
                    : prop.change_type === 'atualizar'
                    ? { label: 'Atualização', tone: 'warning' }
                    : { label: 'Sumiu da planilha', tone: 'danger' }
                  return (
                    <Card key={prop.id} style={{ flexShrink: 0, borderColor: selectedIds.has(prop.id) ? 'var(--brand)' : 'var(--border)' }}>
                      <div style={{ display: 'flex', gap: '10px', alignItems: 'flex-start', marginBottom: '10px' }}>
                        {isAdmin && (
                          <input type="checkbox" checked={selectedIds.has(prop.id)} onChange={() => toggleSelected(prop.id)} disabled={!!bulkProgress} style={{ marginTop: '3px', width: 'auto' }}/>
                        )}
                        <div style={{ minWidth: 0 }}>
                          <StatusBadge tone={cfg.tone}>{cfg.label}</StatusBadge>
                          <div style={{ fontSize: '14px', fontWeight: '600', color: 'var(--text-1)', marginTop: '6px' }}>{pd.name || cd.name || '—'}</div>
                          <div style={{ fontSize: '11px', color: 'var(--text-3)', fontFamily: 'var(--font-mono)' }}>ID {prop.external_id}</div>
                        </div>
                      </div>

                      {prop.change_type === 'criar' && (
                        <div style={{ fontSize: '12px', color: 'var(--text-2)', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '6px' }}>
                          <div><span style={{ color: 'var(--text-3)' }}>Qtd:</span> {pd.quantity ?? 1}</div>
                          <div><span style={{ color: 'var(--text-3)' }}>Valor:</span> {displayCampo('acquisition_value', pd.acquisition_value)}</div>
                          <div><span style={{ color: 'var(--text-3)' }}>Ministério:</span> {displayCampo('ministry_id', pd.ministry_id)}</div>
                          {pd.description && <div style={{ gridColumn: '1 / -1' }}><span style={{ color: 'var(--text-3)' }}>Descrição:</span> {pd.description}</div>}
                        </div>
                      )}

                      {prop.change_type === 'atualizar' && (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                          {(prop.diff_fields || []).map((f: string) => (
                            <div key={f} style={{ fontSize: '12px' }}>
                              <span style={{ color: 'var(--text-3)' }}>{CAMPO_LABEL[f] || f}:</span>{' '}
                              <span style={{ color: 'var(--empty)', textDecoration: 'line-through' }}>{displayCampo(f, cd[f])}</span>
                              {' → '}
                              <span style={{ color: 'var(--ok)', fontWeight: '600' }}>{displayCampo(f, pd[f])}</span>
                            </div>
                          ))}
                        </div>
                      )}

                      {prop.change_type === 'sumiu_planilha' && (
                        <div style={{ fontSize: '12px', color: 'var(--text-2)' }}>
                          Este item existe no sistema mas <strong>sumiu da planilha</strong>. Aprovar apenas marca como revisado — nada é apagado ou inativado.
                        </div>
                      )}

                      {isAdmin && (
                        <div className="ui-actions" style={{ marginTop: 'var(--space-3)' }}>
                          <Button size="sm" onClick={() => rejeitarProposta(prop)} disabled={resolvingId === prop.id || !!bulkProgress}>Rejeitar</Button>
                          <Button size="sm" variant="primary" onClick={() => aprovarProposta(prop)} disabled={resolvingId === prop.id || !!bulkProgress}>{resolvingId === prop.id ? '...' : 'Aprovar'}</Button>
                        </div>
                      )}
                    </Card>
                  )
                })}
              </div>
              </>
            )}
            </div>
          </Card>
        </div>
      )}
    </div>
  )
}

// ─── Componente de detalhe (ficha do bem) ───────────────────────
function PatrimonioDetalhe({ item, ministries, onBack, onEdit, isAdmin, profile }: {
  item: Patrimonio; ministries: { id: string; name: string }[]; onBack: () => void; onEdit: (p: Patrimonio) => void; isAdmin: boolean; profile: any
}) {
  const [manutencoes, setManutencoes] = useState<Manutencao[]>([])
  const [movimentacoes, setMovimentacoes] = useState<Movimentacao[]>([])
  const [showManut, setShowManut] = useState(false)
  const [showEmprestimo, setShowEmprestimo] = useState(false)
  const [mForm, setMForm] = useState({ date: '', description: '', cost: '', performed_by: '', next_maintenance_date: '' })
  const [eForm, setEForm] = useState({ responsible_person: '', expected_return_date: '', notes: '' })
  const descartarManut = () => { setShowManut(false); setMForm({ date: '', description: '', cost: '', performed_by: '', next_maintenance_date: '' }) }
  const descartarEmprestimo = () => { setShowEmprestimo(false); setEForm({ responsible_person: '', expected_return_date: '', notes: '' }) }
  const mDirty = JSON.stringify(mForm) !== JSON.stringify({ date: '', description: '', cost: '', performed_by: '', next_maintenance_date: '' })
  const eDirty = JSON.stringify(eForm) !== JSON.stringify({ responsible_person: '', expected_return_date: '', notes: '' })
  const [saving, setSaving] = useState(false)
  const [erro, setErro] = useState('')
  const [status, setStatus] = useState(item.status) // status local: reflete mudanças na hora (o item é prop do pai)

  // Excluir = inativar (nunca delete físico) + registrar no audit_log
  async function excluirBem() {
    if (!(await confirmDialog({ title: 'Excluir do patrimônio', message: 'Excluir "' + item.name + '" do patrimônio?', confirmLabel: 'Excluir' }))) return
    const sb = createClient()
    setErro('')
    const falha = writeError(await sb.from('patrimonio').update({ is_active: false }).eq('id', item.id).select('id'))
    if (falha) { setErro('Não foi possível excluir: ' + falha + '.'); return }
    try { await sb.from('audit_log').insert({ church_id: profile.church_id, user_id: profile.id, action: 'deactivate_patrimonio', entity: 'patrimonio', description: 'Inativou ' + item.name + ' do patrimônio' }) } catch (_) {}
    onBack()
  }

  useEffect(() => { load(); setStatus(item.status); setErro('') }, [item.id])

  async function mudarStatus(novo: Patrimonio['status']): Promise<string | null> {
    const falha = writeError(await createClient().from('patrimonio').update({ status: novo }).eq('id', item.id).select('id'))
    if (!falha) setStatus(novo)
    return falha
  }

  // Empréstimo e devolução são duas gravações: se o status falhar, desfaz a movimentação
  async function registrarMovimentacao(mov: Omit<TablesInsert<'patrimonio_movimentacoes'>, 'patrimonio_id' | 'church_id' | 'created_by'>, novo: Patrimonio['status']): Promise<string | null> {
    const sb = createClient()
    const res = await sb.from('patrimonio_movimentacoes')
      .insert({ patrimonio_id: item.id, church_id: profile.church_id, created_by: profile.id, ...mov })
      .select('id')
    const falha = writeError(res)
    if (falha) return falha
    const falhaStatus = await mudarStatus(novo)
    if (!falhaStatus) return null
    const desfeito = writeError(await sb.from('patrimonio_movimentacoes').delete().eq('id', (res.data as any)[0].id).select('id'))
    return desfeito ? falhaStatus + ' (a movimentação ficou no histórico; o status não mudou)' : falhaStatus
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
    const falha = writeError(await sb.from('patrimonio_manutencoes').insert({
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
    try { await sb.from('audit_log').insert({ church_id: profile.church_id, user_id: profile.id, action: 'manutencao_patrimonio', entity: 'patrimonio', description: 'Registrou manutenção em ' + item.name }) } catch (_) {}
    setShowManut(false); setMForm({ date: '', description: '', cost: '', performed_by: '', next_maintenance_date: '' })
    await load(); setSaving(false)
  }

  async function saveEmprestimo() {
    if (!eForm.responsible_person) return
    setSaving(true); setErro('')
    const sb = createClient()
    const falha = await registrarMovimentacao({
      type: 'emprestimo',
      responsible_person: eForm.responsible_person,
      expected_return_date: eForm.expected_return_date || null,
      notes: eForm.notes || null,
    }, 'emprestado')
    if (falha) { setErro('Não foi possível registrar o empréstimo: ' + falha + '.'); setSaving(false); return }
    try { await sb.from('audit_log').insert({ church_id: profile.church_id, user_id: profile.id, action: 'emprestimo_patrimonio', entity: 'patrimonio', description: 'Emprestou ' + item.name + ' para ' + eForm.responsible_person }) } catch (_) {}
    setShowEmprestimo(false); setEForm({ responsible_person: '', expected_return_date: '', notes: '' })
    await load(); setSaving(false)
  }

  async function devolverEmprestimo() {
    setSaving(true); setErro('')
    const sb = createClient()
    const falha = await registrarMovimentacao({ type: 'devolucao', actual_return_date: todayInSaoPaulo() }, 'ativo')
    if (falha) setErro('Não foi possível registrar a devolução: ' + falha + '.')
    else {
      try { await sb.from('audit_log').insert({ church_id: profile.church_id, user_id: profile.id, action: 'devolucao_patrimonio', entity: 'patrimonio', description: 'Registrou devolução de ' + item.name }) } catch (_) {}
    }
    await load(); setSaving(false)
  }

  async function concluirManutencao() {
    setSaving(true); setErro('')
    const sb = createClient()
    const falha = await mudarStatus('ativo')
    if (falha) setErro('Não foi possível concluir a manutenção: ' + falha + '.')
    else {
      try { await sb.from('audit_log').insert({ church_id: profile.church_id, user_id: profile.id, action: 'conclusao_manutencao_patrimonio', entity: 'patrimonio', description: 'Concluiu manutenção de ' + item.name }) } catch (_) {}
    }
    await load(); setSaving(false)
  }

  async function gerarTermo() {
    // Buscar o emprestimo ativo mais recente
    const empAtivo = movimentacoes.find(mv => mv.type === 'emprestimo')
    const { default: jsPDF } = await import('jspdf')
    const doc = new jsPDF({ format: 'a4' })
    const church = profile?.church?.name || 'Poiema'
    const hoje = new Date().toLocaleDateString('pt-BR', { day: '2-digit', month: 'long', year: 'numeric' })

    // Cabecalho
    doc.setFontSize(16); doc.setFont('helvetica','bold')
    doc.text('TERMO DE RESPONSABILIDADE', 105, 25, { align: 'center' })
    doc.setFontSize(11); doc.setFont('helvetica','normal')
    doc.text(church, 105, 33, { align: 'center' })
    doc.setDrawColor(200,200,200); doc.line(20, 38, 190, 38)

    // Corpo
    let y = 50
    doc.setFontSize(11)
    const responsavel = empAtivo?.responsible_person || '_______________________________'
    const devolucao = empAtivo?.expected_return_date ? new Date(empAtivo.expected_return_date + 'T12:00:00').toLocaleDateString('pt-BR') : '____/____/______'

    const texto = [
      'Eu, ' + responsavel + ', declaro ter recebido o(s)',
      'bem(ns) abaixo descrito(s), de propriedade de ' + church + ',',
      'comprometendo-me a zelar pela sua conservacao e a devolve-lo(s) na',
      'data acordada, em perfeitas condicoes de uso.',
    ]
    texto.forEach(linha => { doc.text(linha, 20, y); y += 7 })

    y += 8
    // Dados do bem
    doc.setFont('helvetica','bold'); doc.text('DADOS DO BEM', 20, y); y += 8
    doc.setFont('helvetica','normal')
    const dados = [
      ['Bem:', item.name],
      ['Categoria:', item.category || '-'],
      ['Quantidade:', String(item.quantity || 1)],
      ['Numero de serie:', item.serial_number || '-'],
      ['Valor de referencia:', item.acquisition_value ? fmtBRL(item.acquisition_value * (item.quantity||1)) : '-'],
      ['Data de emprestimo:', hoje],
      ['Devolucao prevista:', devolucao],
    ]
    dados.forEach(([label, val]) => {
      doc.setFont('helvetica','bold'); doc.text(label, 20, y)
      doc.setFont('helvetica','normal'); doc.text(String(val), 70, y)
      y += 7
    })

    // Assinaturas
    y += 25
    doc.line(25, y, 95, y)
    doc.line(115, y, 185, y)
    y += 6
    doc.setFontSize(9)
    doc.text('Responsavel pelo emprestimo', 30, y)
    doc.text('Responsavel pelo patrimonio', 120, y)

    y += 20
    doc.setFontSize(10)
    doc.text('Local e data: _________________________, ' + hoje, 20, y)

    doc.save('termo-responsabilidade-' + item.name.replace(/[^a-zA-Z0-9]/g,'-') + '.pdf')
  }

  const anos = item.acquisition_date ? ((Date.now() - new Date(item.acquisition_date).getTime()) / (1000 * 60 * 60 * 24 * 365.25)) : 0
  const qtd = item.quantity || 1
  const vUnitarioAtual = valorAtualUnitario(item)
  const vAtual = vUnitarioAtual * qtd
  const vAquisicaoTotal = (item.acquisition_value || 0) * qtd
  const depreciado = vAquisicaoTotal - vAtual

  return (
    <div>
      <div className="ui-mb"><Button size="sm" icon="back" onClick={onBack}>Voltar</Button></div>

      <header className="ui-page-head">
        <div>
          <h1 className="ui-title">{item.name}</h1>
          <div className="ui-meta" style={{ marginTop: 'var(--space-2)' }}>
            {item.category && <span><Icon name="folder" size={14} />{item.category}</span>}
            {item.ministry?.name && <span><Icon name="members" size={14} />{item.ministry.name}</span>}
            {item.physical_location && <span><Icon name="location" size={14} />{item.physical_location}</span>}
            <StatusBadge tone={STATUS_CFG[status].tone}>{STATUS_CFG[status].label}</StatusBadge>
          </div>
        </div>
        <div className="ui-head-actions">
          {isAdmin && <Button icon="edit" onClick={() => onEdit(item)}>Editar</Button>}
          {isAdmin && <Button variant="danger" icon="delete" onClick={excluirBem}>Excluir</Button>}
          <Button icon="maintenance" onClick={() => setShowManut(true)}>Manutenção</Button>
          {status === 'emprestado' ? (<>
            <Button icon="file" onClick={gerarTermo}>Termo</Button>
            <Button variant="primary" icon="stockIn" onClick={devolverEmprestimo} disabled={saving}>Registrar devolução</Button>
          </>) : status === 'em_manutencao' ? (
            <Button variant="primary" icon="success" onClick={concluirManutencao} disabled={saving}>Concluir manutenção</Button>
          ) : (
            <Button variant="primary" icon="stockOut" onClick={() => setShowEmprestimo(true)}>Emprestar</Button>
          )}
        </div>
      </header>

      {erro && <div className="ui-alert ui-alert-danger" role="alert"><Icon name="error" />{erro}</div>}

      {/* Cards de valor */}
      {item.acquisition_value && (
        <div className="ui-form-grid ui-mb">
          <Card>
            <div className="ui-stat-label">Valor de aquisição</div>
            <div className="ui-stat-value" style={{ color: 'var(--ok)' }}>{fmtBRL(vAquisicaoTotal)}</div>
            <div className="ui-hint">
              {qtd > 1 ? `${fmtBRL(item.acquisition_value)} × ${qtd} un` : ''}
              {item.acquisition_date && (qtd > 1 ? ' · ' : '') + formatDate(item.acquisition_date)}
            </div>
          </Card>
          <Card>
            <div className="ui-stat-label">Valor atual</div>
            <div className="ui-stat-value" style={{ color: 'var(--low)' }}>{fmtBRL(vAtual)}</div>
            <div className="ui-hint">{qtd > 1 ? `${fmtBRL(vUnitarioAtual)}/un · ` : ''}{item.useful_life_years || 5} anos de vida útil · {anos.toFixed(1)} decorridos</div>
          </Card>
          <Card>
            <div className="ui-stat-label">Depreciação acumulada</div>
            <div className="ui-stat-value" style={{ color: 'var(--empty)' }}>{fmtBRL(depreciado)}</div>
          </Card>
        </div>
      )}

      {/* Informações adicionais */}
      {((item as any).supplier || (item as any).nfe_key || (item as any).nfe_file_path || item.serial_number) && (
        <Card className="ui-mb">
          <h3 className="ui-sub-title ui-mb">Informações de aquisição</h3>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '12px', fontSize: '13px' }}>
            {(item as any).supplier && (
              <div>
                <div className="ui-stat-label">Fornecedor</div>
                <div style={{ color: 'var(--text-1)' }}>{(item as any).supplier}</div>
              </div>
            )}
            {item.serial_number && (
              <div>
                <div className="ui-stat-label">Nº de série</div>
                <div style={{ color: 'var(--text-1)', fontFamily: 'var(--font-mono)' }}>{item.serial_number}</div>
              </div>
            )}
            {(item as any).nfe_key && (
              <div style={{ gridColumn: '1 / -1' }}>
                <div className="ui-stat-label">Chave da NF-e</div>
                <div style={{ color: 'var(--text-1)', fontFamily: 'var(--font-mono)', fontSize: '11px', wordBreak: 'break-all' }}>{(item as any).nfe_key}</div>
              </div>
            )}
            {(item as any).nfe_file_path && (
              <div>
                <div className="ui-stat-label">Nota fiscal</div>
                <a href="#" onClick={e => { e.preventDefault(); abrirAnexo(createClient(), (item as any).nfe_file_path, BUCKET_NFE).then(err => err && alert(err)) }} className="ui-btn ui-btn-secondary ui-btn-sm">
                  <Icon name="file" size={14} />Ver arquivo da nota
                </a>
              </div>
            )}
          </div>
        </Card>
      )}

      {/* Form manutenção */}
      {showManut && (
        <Modal title="Registrar manutenção" busy={saving} dirty={mDirty} onClose={descartarManut}
          footer={close => <>
            <Button onClick={close} disabled={saving}>Cancelar</Button>
            <Button variant="primary" onClick={saveManutencao} disabled={saving}>Salvar</Button>
          </>}>
          <div className="ui-form-grid">
            <div><label className="ui-label">Data *</label><input type="date" value={mForm.date} onChange={e => setMForm(f => ({ ...f, date: e.target.value }))}/></div>
            <div><label className="ui-label">Custo (R$)</label><input type="number" step="0.01" value={mForm.cost} onChange={e => setMForm(f => ({ ...f, cost: e.target.value }))}/></div>
            <div><label className="ui-label">Realizada por</label><input value={mForm.performed_by} onChange={e => setMForm(f => ({ ...f, performed_by: e.target.value }))}/></div>
            <div><label className="ui-label">Próxima manutenção</label><input type="date" value={mForm.next_maintenance_date} onChange={e => setMForm(f => ({ ...f, next_maintenance_date: e.target.value }))}/></div>
            <div style={{ gridColumn: '1 / -1' }}><label className="ui-label">Descrição *</label><input value={mForm.description} onChange={e => setMForm(f => ({ ...f, description: e.target.value }))}/></div>
          </div>
        </Modal>
      )}

      {/* Form empréstimo */}
      {showEmprestimo && (
        <Modal title="Registrar empréstimo" busy={saving} dirty={eDirty} onClose={descartarEmprestimo}
          footer={close => <>
            <Button onClick={close} disabled={saving}>Cancelar</Button>
            <Button variant="primary" onClick={saveEmprestimo} disabled={saving}>Registrar</Button>
          </>}>
          <div className="ui-form-grid">
            <div><label className="ui-label">Responsável *</label><input value={eForm.responsible_person} onChange={e => setEForm(f => ({ ...f, responsible_person: e.target.value }))} placeholder="Nome de quem está levando"/></div>
            <div><label className="ui-label">Devolução prevista</label><input type="date" value={eForm.expected_return_date} onChange={e => setEForm(f => ({ ...f, expected_return_date: e.target.value }))}/></div>
            <div style={{ gridColumn: '1 / -1' }}><label className="ui-label">Observação</label><input value={eForm.notes} onChange={e => setEForm(f => ({ ...f, notes: e.target.value }))}/></div>
          </div>
        </Modal>
      )}

      {/* Histórico de manutenções */}
      <div className="ui-mb">
        <h3 className="ui-section-title">Histórico de manutenções</h3>
        {manutencoes.length === 0 ? (
          <Card className="ui-empty">Nenhuma manutenção registrada</Card>
        ) : (
          <div className="ui-stack">
            {manutencoes.map(m => (
              <Card key={m.id} className="ui-panel-head" style={{ marginBottom: 0, flexWrap: 'wrap' }}>
                <div>
                  <div style={{ fontSize: 'var(--fs-body)', fontWeight: 500 }}>{m.description}</div>
                  <div className="ui-hint">
                    {new Date(m.date + 'T12:00:00').toLocaleDateString('pt-BR')}
                    {m.performed_by && ` · ${m.performed_by}`}
                    {m.next_maintenance_date && ` · próxima: ${new Date(m.next_maintenance_date + 'T12:00:00').toLocaleDateString('pt-BR')}`}
                  </div>
                </div>
                {m.cost != null && <span style={{ fontWeight: 600, fontFamily: 'var(--font-mono)' }}>{fmtBRL(m.cost)}</span>}
              </Card>
            ))}
          </div>
        )}
      </div>

      {/* Histórico de movimentações */}
      <div>
        <h3 className="ui-section-title">Histórico de movimentações</h3>
        {movimentacoes.length === 0 ? (
          <Card className="ui-empty">Nenhuma movimentação registrada</Card>
        ) : (
          <div className="ui-stack">
            {movimentacoes.map(mv => (
              <Card key={mv.id}>
                <div className="ui-panel-head" style={{ marginBottom: 0, flexWrap: 'wrap' }}>
                  <div className="ui-meta" style={{ color: 'var(--text-1)', fontWeight: 500 }}>
                    <span>
                      {(mv.type === 'emprestimo' || mv.type === 'devolucao') && <Icon name={mv.type === 'emprestimo' ? 'stockOut' : 'stockIn'} size={14} />}
                      {mv.type === 'emprestimo' ? 'Empréstimo' : mv.type === 'devolucao' ? 'Devolução' : mv.type}
                      {mv.responsible_person && ` — ${mv.responsible_person}`}
                    </span>
                  </div>
                  <span className="ui-hint">{new Date(mv.created_at).toLocaleDateString('pt-BR')}</span>
                </div>
                {mv.expected_return_date && <div className="ui-hint" style={{ color: 'var(--low)' }}>Devolução prevista: {new Date(mv.expected_return_date + 'T12:00:00').toLocaleDateString('pt-BR')}</div>}
                {mv.notes && <div className="ui-hint">{mv.notes}</div>}
              </Card>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
