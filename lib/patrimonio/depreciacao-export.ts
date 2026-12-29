// Relatório de depreciação do patrimônio (Excel e PDF). xlsx e jspdf só são carregados na hora de exportar.
import { fmtBRL } from '@/lib/formato-moeda'
import { formatDate } from '@/lib/datas'
import { valorAtual, valorAquisicaoTotal } from '@/lib/patrimonio-calc'
import { STATUS_CFG, type Patrimonio } from './tipos'

const anosDeUso = (p: Patrimonio) => p.acquisition_date ? ((Date.now() - new Date(p.acquisition_date).getTime()) / (1000 * 60 * 60 * 24 * 365.25)) : 0

export async function exportarDepreciacaoExcel(items: Patrimonio[]) {
  const { utils, writeFile } = await import('xlsx')
  const rows = items.map(p => {
    const qtd = p.quantity || 1
    const vUnit = p.acquisition_value || 0
    const vAquisTotal = vUnit * qtd
    const vAtualTotal = valorAtual(p)
    return {
      'Bem': p.name,
      'Categoria': p.category || '—',
      'Ministério': p.ministry?.name || '—',
      'Qtd': qtd,
      'Status': STATUS_CFG[p.status].label,
      'Data aquisição': p.acquisition_date ? formatDate(p.acquisition_date) : '—',
      'Valor unit.': vUnit ? fmtBRL(vUnit) : '—',
      'Valor aquisição total': vAquisTotal ? fmtBRL(vAquisTotal) : '—',
      'Anos de uso': anosDeUso(p).toFixed(1),
      'Taxa depreciação': p.depreciation_rate + '%',
      'Valor atual': fmtBRL(vAtualTotal),
      'Depreciação acumulada': fmtBRL(vAquisTotal - vAtualTotal),
    }
  })
  const ws = utils.json_to_sheet(rows)
  const wb = utils.book_new()
  utils.book_append_sheet(wb, ws, 'Depreciação')
  ws['!cols'] = Object.keys(rows[0] || {}).map(k => ({ wch: Math.max(k.length, 14) }))
  writeFile(wb, 'patrimonio-depreciacao-' + new Date().toISOString().split('T')[0] + '.xlsx')
}

export async function exportarDepreciacaoPDF(items: Patrimonio[], churchName: string | undefined) {
  const { default: jsPDF } = await import('jspdf')
  const { default: autoTable } = await import('jspdf-autotable')
  const doc = new jsPDF({ orientation: 'landscape', format: 'a4' })
  const church = churchName || 'Poiema'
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
    return [
      p.name, p.category || '—', p.quantity || 1,
      p.acquisition_date ? formatDate(p.acquisition_date) : '—',
      fmtBRL(vAquisTotal), anosDeUso(p).toFixed(1), p.depreciation_rate + '%',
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
