'use client'
import { useMemo, useRef, useState, Suspense } from 'react'
import { useSearchParams } from 'next/navigation'
import dynamic from 'next/dynamic'
import { useProfile } from '@/hooks/useProfile'
import { useSyncTheme } from '@/hooks/useSyncTheme'
import PageHeader from '@/components/ui/PageHeader'
import Button from '@/components/ui/Button'
import Icon from '@/components/ui/Icon'
import { exportBlocksToExcel, exportBlocksToPDF, todayStamp } from '@/lib/report-export'
import type { ReportTab } from '@/lib/relatorios/abas'
import { construirBlocosEstoque } from '@/lib/relatorios/blocos-estoque'
import { exportarAbaExcel, exportarAbaPDF, type ContextoExportacao } from '@/lib/relatorios/exportar-aba'
import { exportarPatrimonioExcel, exportarPatrimonioPDF } from '@/lib/relatorios/patrimonio-export'
import { useEstoqueRelatorio } from '@/hooks/relatorios/useEstoqueRelatorio'
import { useOrdenacao } from '@/hooks/relatorios/useOrdenacao'
import { useFornecedoresReport } from '@/hooks/relatorios/useFornecedoresReport'
import { usePrecosReport } from '@/hooks/relatorios/usePrecosReport'
import { useEventosReport } from '@/hooks/relatorios/useEventosReport'
import { useMinisteriosReport } from '@/hooks/relatorios/useMinisteriosReport'
import { useAuditoriaReport } from '@/hooks/relatorios/useAuditoriaReport'
import { usePatrimonioReport } from '@/hooks/relatorios/usePatrimonioReport'
import { TABS } from '@/components/relatorios/abas/lista'
import FiltrosEstoque from '@/components/relatorios/abas/FiltrosEstoque'
import InventarioTab from '@/components/relatorios/abas/InventarioTab'
import MovimentacoesTab from '@/components/relatorios/abas/MovimentacoesTab'
import CriticosTab from '@/components/relatorios/abas/CriticosTab'
import ConsumoTab from '@/components/relatorios/abas/ConsumoTab'
import DepositosTab from '@/components/relatorios/abas/DepositosTab'
import MinisteriosTab from '@/components/relatorios/abas/MinisteriosTab'
import EventosTab from '@/components/relatorios/abas/EventosTab'
import PrecosTab from '@/components/relatorios/abas/PrecosTab'
import FornecedoresTab from '@/components/relatorios/abas/FornecedoresTab'
import AuditoriaTab from '@/components/relatorios/abas/AuditoriaTab'
import PatrimonioTab from '@/components/relatorios/abas/PatrimonioTab'

const IgrejaReports = dynamic(() => import('@/components/relatorios/IgrejaReports'), { ssr: false })
const SistemaReports = dynamic(() => import('@/components/relatorios/SistemaReports'), { ssr: false })

const COLOR_VARS = ['--brand','--ok','--low','--empty','--brand-light','--ok','--low','--info']

// Relatórios. Cada aba tem o seu hook (estado + leitura, em hooks/relatorios) e o seu componente (exibição, em
// components/relatorios/abas); o estado fica aqui na página para sobreviver à troca de aba. A exportação está em lib/relatorios.
function RelatoriosPage() {
  const { profile, isAdmin } = useProfile()
  const theme = useSyncTheme()
  // A área vem da URL (?area=), para o menu lateral apontar direto para cada uma
  const area = useSearchParams().get('area')
  const isSuperAdmin = profile?.role === 'super_admin'
  // Área sem permissão (ex.: URL digitada) cai em Estoque
  const view: 'estoque' | 'igreja' | 'sistema' =
    area === 'sistema' && isSuperAdmin ? 'sistema' : area === 'igreja' && isAdmin ? 'igreja' : 'estoque'
  const COLORS = useMemo(() => {
    if (typeof document === 'undefined') return COLOR_VARS.map(() => '')
    const s = getComputedStyle(document.documentElement)
    return COLOR_VARS.map(v => s.getPropertyValue(v).trim())
  }, [theme])
  const [tab, setTab] = useState<ReportTab>('inventario')
  const [exportingAll, setExportingAll] = useState(false)
  const consumoChartRef = useRef<HTMLDivElement>(null)
  const depositosChartRef = useRef<HTMLDivElement>(null)

  const churchId = profile?.church_id
  const estoque = useEstoqueRelatorio(churchId, tab)
  const ordenacao = useOrdenacao()
  const eventos = useEventosReport(churchId, tab === 'eventos')
  const precos = usePrecosReport(churchId, tab === 'precos')
  const fornecedores = useFornecedoresReport(churchId, tab === 'fornecedores', estoque.dateFrom, estoque.dateTo)
  const ministerios = useMinisteriosReport(churchId, tab === 'ministerios')
  const auditoria = useAuditoriaReport(churchId, tab === 'auditoria')
  const patrimonio = usePatrimonioReport(churchId, tab === 'patrimonio')

  const count = tab==='fornecedores'?fornecedores.grupos.length:tab==='patrimonio'?patrimonio.items.length:tab==='inventario'?estoque.filteredProds.length:tab==='criticos'?estoque.critical.length:tab==='depositos'?Object.keys(estoque.locMap).length:estoque.filteredMovs.length

  // ── exportações ────────────────────────────────────────────────
  const contextoAba = (): ContextoExportacao => ({
    tab, tabLabel: TABS.find(t=>t.id===tab)?.label||'', dateFrom: estoque.dateFrom, dateTo: estoque.dateTo, churchName: profile?.church?.name,
    getQty: estoque.getQty, filteredProds: estoque.filteredProds, critical: estoque.critical, filteredMovs: estoque.filteredMovs,
    locMap: estoque.locMap, prodMap: estoque.prodMap,
    minRows: ministerios.rows, eventosRows: eventos.rows, precosRows: precos.rows, fornGrupos: fornecedores.grupos, auditRows: auditoria.rows,
  })
  async function exportExcel() {
    if (tab === 'patrimonio') await exportarPatrimonioExcel(patrimonio.agregados)
    else await exportarAbaExcel(contextoAba())
  }
  async function exportPDF() {
    if (tab === 'patrimonio') await exportarPatrimonioPDF(patrimonio.agregados, profile?.church?.name)
    else await exportarAbaPDF(contextoAba())
  }

  // ── Exportar relatório completo da aba Estoque (todos os blocos, um arquivo só) ──
  const blocosCompletos = () => construirBlocosEstoque({
    churchId: profile!.church_id, tab, dateFrom: estoque.dateFrom, dateTo: estoque.dateTo,
    minPeriod: ministerios.period, eventosPeriod: eventos.period, auditDateFrom: auditoria.dateFrom, auditDateTo: auditoria.dateTo,
    patrManutRanking: patrimonio.ranking, estoque, consumoChart: consumoChartRef.current, depositosChart: depositosChartRef.current,
  })
  async function exportEstoqueCompletoExcel() {
    setExportingAll(true)
    try {
      const blocks = await blocosCompletos()
      await exportBlocksToExcel(blocks, `relatorio-estoque-completo-${todayStamp()}.xlsx`)
    } catch (e) { alert(e instanceof Error && e.message ? e.message : 'Falha ao gerar o relatório completo.') } finally { setExportingAll(false) }
  }
  async function exportEstoqueCompletoPDF() {
    setExportingAll(true)
    try {
      const blocks = await blocosCompletos()
      await exportBlocksToPDF(blocks, { filename: `relatorio-estoque-completo-${todayStamp()}.pdf`, reportTitle: 'Relatório completo — Estoque', churchName: profile?.church?.name || 'Poiema', period: `${estoque.dateFrom} a ${estoque.dateTo}` })
    } catch (e) { alert(e instanceof Error && e.message ? e.message : 'Falha ao gerar o relatório completo.') } finally { setExportingAll(false) }
  }

  return (
    <div className="ui-page ui-page-wide">
      <PageHeader
        title="Relatórios"
        description={view === 'estoque' ? 'Analise e exporte dados do estoque' : view === 'igreja' ? 'Relatórios da igreja: membros, ministérios, 2ou+ e eventos' : 'Uso do próprio sistema — visível apenas para super_admin'}
        action={view === 'estoque' && (
          <div className="ui-head-actions">
            <Button icon="excel" onClick={exportEstoqueCompletoExcel} disabled={exportingAll}>{exportingAll ? 'Gerando...' : 'Exportar relatório completo (Excel)'}</Button>
            <Button icon="pdf" onClick={exportEstoqueCompletoPDF} disabled={exportingAll}>{exportingAll ? 'Gerando...' : 'Exportar relatório completo (PDF)'}</Button>
          </div>
        )} />

      {!profile && (area === 'igreja' || area === 'sistema') ? (
        <div className="ui-empty">Carregando...</div>
      ) : view === 'sistema' && isSuperAdmin ? (
        <SistemaReports />
      ) : view === 'igreja' && isAdmin ? (
        <IgrejaReports />
      ) : (
      <>
      {/* Tabs */}
      <div className="ui-tabs report-tabs" role="tablist">
        {TABS.map(t => (
          <button key={t.id} type="button" role="tab" aria-selected={tab===t.id} className="ui-tab" onClick={() => setTab(t.id)}>
            <Icon name={t.icon} size={14}/>
            {t.label}
          </button>
        ))}
      </div>

      <FiltrosEstoque tab={tab} count={count} categories={estoque.categories} locations={estoque.locations}
        dateFrom={estoque.dateFrom} setDateFrom={estoque.setDateFrom} dateTo={estoque.dateTo} setDateTo={estoque.setDateTo}
        filterCat={estoque.filterCat} setFilterCat={estoque.setFilterCat} filterLoc={estoque.filterLoc} setFilterLoc={estoque.setFilterLoc} />

      {/* Botões exportar */}
      <div className="ui-head-actions ui-mb">
        <Button icon="excel" onClick={exportExcel} disabled={count===0}>Exportar Excel</Button>
        <Button icon="pdf" onClick={exportPDF} disabled={count===0}>Exportar PDF</Button>
      </div>

      {estoque.loading ? (
        <div style={{ display:'flex', flexDirection:'column', gap:'10px' }}>
          {[1,2,3].map(i=><div key={i} className="skeleton" style={{ height:'48px', borderRadius:'8px' }}/>)}
        </div>
      ) : (
        <>
          {tab==='inventario' && <InventarioTab produtos={estoque.filteredProds} getQty={estoque.getQty} ordenacao={ordenacao} />}
          {tab==='movimentacoes' && <MovimentacoesTab movs={estoque.filteredMovs} yoy={estoque.yoyCompare} dateFrom={estoque.dateFrom} dateTo={estoque.dateTo} ordenacao={ordenacao} />}
          {tab==='criticos' && <CriticosTab critical={estoque.critical} getQty={estoque.getQty} ordenacao={ordenacao} />}
          {tab==='consumo' && <ConsumoTab lineData={estoque.lineData} rankingData={estoque.rankingData} prodMap={estoque.prodMap} colors={COLORS} chartRef={consumoChartRef} />}
          {tab==='depositos' && <DepositosTab locData={estoque.locData} locMap={estoque.locMap} chartRef={depositosChartRef} />}
          {tab==='ministerios' && <MinisteriosTab rows={ministerios.rows} loading={ministerios.loading} period={ministerios.period} setPeriod={ministerios.setPeriod} />}
          {tab==='eventos' && <EventosTab rows={eventos.rows} loading={eventos.loading} period={eventos.period} setPeriod={eventos.setPeriod} />}
          {tab==='precos' && <PrecosTab rows={precos.rows} totalEntradas={precos.totalEntradas} loading={precos.loading} produto={precos.produto} setProduto={precos.setProduto} />}
          {tab==='fornecedores' && <FornecedoresTab erro={fornecedores.erro} loading={fornecedores.loading} grupos={fornecedores.grupos} comCnpj={fornecedores.comCnpj} semCnpj={fornecedores.semCnpj} total={fornecedores.total} />}
          {tab==='auditoria' && <AuditoriaTab rows={auditoria.rows} loading={auditoria.loading} page={auditoria.page} setPage={auditoria.setPage} dateFrom={auditoria.dateFrom} setDateFrom={auditoria.setDateFrom} dateTo={auditoria.dateTo} setDateTo={auditoria.setDateTo} tamanhoPagina={auditoria.tamanhoPagina} />}
          {tab==='patrimonio' && <PatrimonioTab {...patrimonio} />}
        </>
      )}
      </>
      )}
    </div>
  )
}

export default function Page() {
  return <Suspense fallback={null}><RelatoriosPage /></Suspense>
}
