'use client'
import { BlockExport } from '../BlockExport'
import Button from '@/components/ui/Button'
import { exportBlocksToExcel, exportBlocksToPDF, todayStamp, type ReportBlock } from '@/lib/report-export'

type EventRow = { id: string; name: string; event_date: string | null; event_time: string | null; event_type_id: string | null }
type Attachment = { id: string; event_id: string; file_path: string; file_name: string }

export const MONTHS = ['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro']

export const miniTable: React.CSSProperties = { width: '100%', borderCollapse: 'collapse' }
export const nameFoneTable: React.CSSProperties = { ...miniTable, tableLayout: 'fixed' }
export const thStyle: React.CSSProperties = { padding: 'var(--space-2) var(--space-3)', textAlign: 'left', fontSize: 'var(--fs-caption)', color: 'var(--text-3)', fontWeight: 'var(--fw-bold)', textTransform: 'uppercase', letterSpacing: '0.05em', borderBottom: '1px solid var(--border)' }
export const tdStyle: React.CSSProperties = { padding: 'var(--space-2) var(--space-3)', fontSize: 'var(--fs-body)', color: 'var(--text-1)', borderBottom: '1px solid var(--border)' }

export function Notice({ children }: { children: React.ReactNode }) {
  return <div className="ui-alert ui-alert-info" style={{ marginBottom: 0 }}>{children}</div>
}

export function NameListTable({ header, names }: { header: string; names: string[] }) {
  return (
    <table style={miniTable}>
      <thead><tr><th style={thStyle}>{header}</th></tr></thead>
      <tbody>
        {[...names].sort((a, b) => a.localeCompare(b)).map((name, i) => <tr key={i}><td style={tdStyle}>{name}</td></tr>)}
      </tbody>
    </table>
  )
}

export function PanelHead({ title, count, getBlock, churchName, period, extra }: {
  title: string; count?: number
  getBlock: () => ReportBlock; churchName: string; period?: string
  extra?: React.ReactNode
}) {
  return (
    <div className="ui-panel-head">
      <span className="ui-panel-title">{title}{count !== undefined ? ` (${count})` : ''}</span>
      <div className="ui-toolbar">
        {extra}
        <BlockExport getBlock={getBlock} churchName={churchName} period={period}/>
      </div>
    </div>
  )
}

export function ExportAllButton({ label, getBlocks, filename, churchName, period }: {
  label: string; getBlocks: () => ReportBlock[]; filename: string; churchName: string; period?: string
}) {
  async function onExcel() { await exportBlocksToExcel(getBlocks(), `${filename}-${todayStamp()}.xlsx`) }
  async function onPDF() { await exportBlocksToPDF(getBlocks(), { filename: `${filename}-${todayStamp()}.pdf`, reportTitle: label, churchName, period }) }
  return (
    <div className="ui-toolbar">
      <Button size="sm" icon="excel" onClick={onExcel}>Exportar Excel</Button>
      <Button size="sm" icon="pdf" onClick={onPDF}>Exportar PDF</Button>
    </div>
  )
}
