'use client'
import { useState } from 'react'
import PageHeader from '@/components/ui/PageHeader'
import Button from '@/components/ui/Button'
import StatusBadge from '@/components/ui/StatusBadge'
import Icon from '@/components/ui/Icon'
import SearchInput from '@/components/ui/SearchInput'
import ViewToggle from '@/components/ui/ViewToggle'
import { useProfile } from '@/hooks/useProfile'
import { usePatrimonioBase } from '@/hooks/patrimonio/usePatrimonioBase'
import { useFormBem } from '@/hooks/patrimonio/useFormBem'
import { useImportacao } from '@/hooks/patrimonio/useImportacao'
import { usePropostas } from '@/hooks/patrimonio/usePropostas'
import { exportarDepreciacaoExcel, exportarDepreciacaoPDF } from '@/lib/patrimonio/depreciacao-export'
import type { Patrimonio } from '@/lib/patrimonio/tipos'
import AlertasPatrimonio from '@/components/patrimonio/AlertasPatrimonio'
import ResumoPatrimonio from '@/components/patrimonio/ResumoPatrimonio'
import ListaBens from '@/components/patrimonio/ListaBens'
import ImportacaoModal from '@/components/patrimonio/ImportacaoModal'
import FormBemModal from '@/components/patrimonio/FormBemModal'
import PropostasModal from '@/components/patrimonio/PropostasModal'
import FichaBem from '@/components/patrimonio/FichaBem'

// Patrimônio. A leitura, os formulários e as gravações ficam em hooks/patrimonio e lib/patrimonio;
// a exibição, em components/patrimonio. Aqui só se junta tudo.
export default function PatrimonioPage() {
  const { profile, isAdmin } = useProfile()
  const { items, locations, ministries, loading, emprestimos, manutAvisos, pendingChanges, recarregar } = usePatrimonioBase(profile?.church_id)
  const [search, setSearch] = useState('')
  const [filterStatus, setFilterStatus] = useState('all')
  const [viewMode, setViewMode] = useState<'cards' | 'lista'>(() => {
    if (typeof window === 'undefined') return 'lista'
    try { return localStorage.getItem('patrimonio_view') === 'cards' ? 'cards' : 'lista' } catch { return 'lista' }
  })
  const [detail, setDetail] = useState<Patrimonio | null>(null)
  const [actionError, setActionError] = useState('')

  const form = useFormBem({ profile, items, recarregar, reabrirFicha: setDetail })
  const importacao = useImportacao({ profile, items, ministries, recarregar, setActionError })
  const propostas = usePropostas({ profile, pendingChanges, recarregar, setActionError })

  function changeView(v: 'cards' | 'lista') {
    setViewMode(v)
    try { localStorage.setItem('patrimonio_view', v) } catch {}
  }

  const filtered = items.filter(p => {
    if (filterStatus !== 'all' && p.status !== filterStatus) return false
    if (search && !p.name.toLowerCase().includes(search.toLowerCase())) return false
    return true
  })

  if (loading) return <div className="ui-empty">Carregando...</div>

  return (
    <div className="ui-page-wide">
      {detail ? (
        <>
        {form.success && <div className="ui-alert ui-alert-success" role="status"><Icon name="success" />{form.success}</div>}
        <FichaBem item={detail} onBack={() => { setDetail(null); recarregar() }} onEdit={form.editarDaFicha} isAdmin={isAdmin} profile={profile!}/>
        </>
      ) : (
      <>
      {/* Header */}
      <PageHeader title="Patrimônio" description="Gestão de bens imobilizados" action={
        <div className="ui-head-actions">
          {pendingChanges.length > 0 && (
            <Button icon="notice" onClick={() => propostas.setShowPending(true)}>Mudanças pendentes <StatusBadge tone="warning">{pendingChanges.length}</StatusBadge></Button>
          )}
          {isAdmin && (
            <Button icon="sync" onClick={propostas.verificarPlanilha} disabled={propostas.syncing}>{propostas.syncing ? 'Verificando...' : 'Verificar planilha agora'}</Button>
          )}
          {isAdmin && (
            <label className="ui-btn ui-btn-secondary ui-btn-md">
              <Icon name="upload" />Importar planilha
              <input type="file" accept=".csv" onChange={importacao.handleImportFile} style={{ display: 'none' }}/>
            </label>
          )}
          {items.length > 0 && (
            <>
              <Button icon="file" onClick={() => exportarDepreciacaoExcel(items)}>Excel</Button>
              <Button icon="file" onClick={() => exportarDepreciacaoPDF(items, profile?.church?.name)}>PDF</Button>
            </>
          )}
          {isAdmin && <Button variant="primary" icon="add" onClick={form.openNew}>Novo bem</Button>}
        </div>
      } />

      {form.success && <div className="ui-alert ui-alert-success" role="status"><Icon name="success" />{form.success}</div>}

      {importacao.importMsg && <div className="ui-alert ui-alert-info" role="status"><Icon name="info" />Importação: {importacao.importMsg}</div>}

      {actionError && <div className="ui-alert ui-alert-danger" role="alert"><Icon name="error" />{actionError}</div>}

      {propostas.syncMsg && <div className="ui-alert ui-alert-info" role="status"><Icon name="info" />{propostas.syncMsg}</div>}

      <AlertasPatrimonio emprestimos={emprestimos} manutAvisos={manutAvisos} />

      <ResumoPatrimonio items={items} />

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

      <ListaBens filtrados={filtered} total={items.length} modo={viewMode} onAbrir={setDetail} />

      {importacao.importPreview && (
        <ImportacaoModal previa={importacao.importPreview} importing={importacao.importing}
          onAlternar={importacao.alternarLinha} onCancelar={() => importacao.setImportPreview(null)} onConfirmar={importacao.confirmImport} />
      )}
      </>
      )}

      {form.showModal && <FormBemModal f={form} locations={locations} ministries={ministries} />}

      {propostas.showPending && (
        <PropostasModal p={propostas} pendingChanges={pendingChanges} ministries={ministries} isAdmin={isAdmin} actionError={actionError} />
      )}
    </div>
  )
}
