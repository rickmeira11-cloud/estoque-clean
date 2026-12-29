// Exportação (Excel e PDF) da aba Patrimônio dos Relatórios. Bibliotecas pesadas só carregam ao exportar.
import { fmtBRL } from './formato'
import type { ResumoPatrimonio } from './patrimonio'

export async function exportarPatrimonioExcel(r: ResumoPatrimonio) {
  const { resumo, porCategoria, porMinisterio, porStatus, pendencias } = r
  const { utils, writeFile } = await import('xlsx')
  const wb = utils.book_new()
  const addSheet = (name: string, rows: Record<string, string | number>[]) => {
    const ws = utils.json_to_sheet(rows.length ? rows : [{}])
    ws['!cols'] = Object.keys(rows[0] || {}).map(k => ({ wch: Math.max(k.length, 14) }))
    utils.book_append_sheet(wb, ws, name)
  }
  addSheet('Resumo', [
    { Indicador: 'Total de bens', Valor: resumo.total },
    { Indicador: 'Valor de aquisição', Valor: fmtBRL(resumo.aquisicao) },
    { Indicador: 'Valor atual', Valor: fmtBRL(resumo.atual) },
    { Indicador: 'Depreciação acumulada', Valor: fmtBRL(resumo.aquisicao - resumo.atual) },
  ])
  addSheet('Por categoria', porCategoria.map(c => ({ Categoria: c.categoria, 'Qtd bens': c.qtd, 'Valor aquisição': fmtBRL(c.aquisicao), 'Valor atual': fmtBRL(c.atual) })))
  addSheet('Por ministério', porMinisterio.map(m => ({ Ministério: m.ministerio, 'Qtd bens': m.qtd, 'Valor atual': fmtBRL(m.atual) })))
  addSheet('Por status', porStatus.map(s => ({ Status: s.label, Qtd: s.qtd, 'Valor atual': fmtBRL(s.atual) })))
  addSheet('Pendências', [
    { Pendência: 'Sem nota fiscal', Qtd: pendencias.nf.length },
    { Pendência: 'Sem ministério', Qtd: pendencias.ministerio.length },
    { Pendência: 'Sem valor de aquisição', Qtd: pendencias.valor.length },
    { Pendência: 'Sem localização física', Qtd: pendencias.local.length },
  ])
  writeFile(wb, 'patrimonio-' + new Date().toISOString().split('T')[0] + '.xlsx')
}

export async function exportarPatrimonioPDF(r: ResumoPatrimonio, churchName: string | undefined) {
  const { resumo, porCategoria, porMinisterio, porStatus, pendencias } = r
  const { default: jsPDF } = await import('jspdf')
  const { default: autoTable } = await import('jspdf-autotable')
  const doc = new jsPDF({ orientation: 'landscape', format: 'a4' })
  const church = churchName || 'Poiema'
  const today = new Date().toLocaleDateString('pt-BR', { day: '2-digit', month: 'long', year: 'numeric' })
  doc.setFillColor(17, 17, 19); doc.rect(0, 0, 297, 30, 'F')
  doc.setTextColor(250, 250, 250); doc.setFontSize(16); doc.setFont('helvetica', 'bold')
  doc.text('Poiema · Relatório de Patrimônio', 14, 12)
  doc.setFontSize(10); doc.setFont('helvetica', 'normal'); doc.setTextColor(161, 161, 170)
  doc.text(church + ' · Gerado em ' + today, 14, 20)
  doc.text('Bens: ' + resumo.total + '  ·  Aquisição: ' + fmtBRL(resumo.aquisicao) + '  ·  Atual: ' + fmtBRL(resumo.atual) + '  ·  Depreciação: ' + fmtBRL(resumo.aquisicao - resumo.atual), 14, 26)
  let y = 36
  const section = (title: string, head: string[], body: (string | number)[][]) => {
    doc.setFontSize(11); doc.setTextColor(30, 30, 34); doc.setFont('helvetica', 'bold')
    doc.text(title, 14, y)
    autoTable(doc, {
      head: [head], body, startY: y + 2,
      styles: { fontSize: 8, cellPadding: 3 },
      headStyles: { fillColor: [99, 102, 241], textColor: [255, 255, 255], fontStyle: 'bold' },
      alternateRowStyles: { fillColor: [248, 248, 250] },
    })
    y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 10
  }
  section('Bens por categoria', ['Categoria', 'Qtd', 'Valor aquisição', 'Valor atual'], porCategoria.map(c => [c.categoria, c.qtd, fmtBRL(c.aquisicao), fmtBRL(c.atual)]))
  section('Bens por ministério', ['Ministério', 'Qtd', 'Valor atual'], porMinisterio.map(m => [m.ministerio, m.qtd, fmtBRL(m.atual)]))
  section('Bens por status', ['Status', 'Qtd', 'Valor atual'], porStatus.map(s => [s.label, s.qtd, fmtBRL(s.atual)]))
  section('Pendências de gestão', ['Pendência', 'Qtd'], [
    ['Sem nota fiscal', pendencias.nf.length],
    ['Sem ministério', pendencias.ministerio.length],
    ['Sem valor de aquisição', pendencias.valor.length],
    ['Sem localização física', pendencias.local.length],
  ])
  doc.save('patrimonio-' + new Date().toISOString().split('T')[0] + '.pdf')
}
