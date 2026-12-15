'use client'
import Button from '@/components/ui/Button'
import { exportBlocksToExcel, exportBlocksToPDF, todayStamp, type ReportBlock } from '@/lib/report-export'

export function BlockExport({ getBlock, churchName, period }: { getBlock: () => ReportBlock; churchName: string; period?: string }) {
  async function onExcel() {
    const block = getBlock()
    await exportBlocksToExcel([block], `${slug(block.title)}-${todayStamp()}.xlsx`)
  }
  async function onPDF() {
    const block = getBlock()
    await exportBlocksToPDF([block], { filename: `${slug(block.title)}-${todayStamp()}.pdf`, reportTitle: block.title, churchName, period })
  }
  return (
    <div className="ui-toolbar">
      <Button size="sm" icon="excel" className="ui-icon-btn" onClick={onExcel} title="Exportar Excel" aria-label="Exportar Excel" />
      <Button size="sm" icon="pdf" className="ui-icon-btn" onClick={onPDF} title="Exportar PDF" aria-label="Exportar PDF" />
    </div>
  )
}

function slug(s: string): string {
  return s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
}

