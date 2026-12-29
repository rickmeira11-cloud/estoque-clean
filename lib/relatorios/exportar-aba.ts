// Excel e PDF da aba aberta em Relatórios (área Estoque). A aba Patrimônio tem exportação própria (patrimonio-export.ts).
// As bibliotecas pesadas (xlsx, jspdf) só são carregadas na hora de exportar.
import { formatarCnpj, type GrupoFornecedor } from '@/lib/fornecedores'
import type { ReportTab } from './abas'
import type { Movimento, Produto } from './agregados'
import type { GrupoEvento, GrupoMinisterio } from './saidas'
import type { PrecoRow } from '@/hooks/relatorios/usePrecosReport'
import type { AuditoriaRow } from '@/hooks/relatorios/useAuditoriaReport'

export type ContextoExportacao = {
  tab: ReportTab
  tabLabel: string
  dateFrom: string
  dateTo: string
  churchName: string | undefined
  getQty: (productId: string) => number
  filteredProds: Produto[]
  critical: Produto[]
  filteredMovs: Movimento[]
  locMap: Record<string, { entradas: number; saidas: number; total: number }>
  prodMap: Record<string, number>
  minRows: GrupoMinisterio[]
  eventosRows: GrupoEvento[]
  precosRows: PrecoRow[]
  fornGrupos: GrupoFornecedor[]
  auditRows: AuditoriaRow[]
}

type Linha = Record<string, string | number>

/** Linhas da planilha da aba (nome da folha + colunas). */
export function planilhaDaAba(c: ContextoExportacao): { sheet: string; rows: Linha[] } {
  const { tab, getQty } = c
  if (tab === 'inventario') {
    return { sheet: 'Inventário', rows: c.filteredProds.map(p => ({
      'Produto':p.name, 'Categoria':p.category||'—', 'Quantidade':getQty(p.id),
      'Mínimo':p.min_stock, 'Status':getQty(p.id)===0?'Zerado':getQty(p.id)<=p.min_stock?'Baixo':'OK',
      'Unidade':p.unit||'un', 'Tipo':p.type==='perishable'?'Perecível':'Não perecível',
      'Validade':p.expiration_date?new Date(p.expiration_date).toLocaleDateString('pt-BR'):'—',
      'Último preço': p.last_purchase_value ? 'R$ ' + Number(p.last_purchase_value).toFixed(2) : '—',
      'Valor total': p.last_purchase_value ? 'R$ ' + (getQty(p.id) * Number(p.last_purchase_value)).toFixed(2) : '—',
    })) }
  }
  if (tab === 'criticos') {
    return { sheet: 'Críticos', rows: c.critical.map(p => ({
      'Produto':p.name, 'Categoria':p.category||'—',
      'Quantidade atual':getQty(p.id), 'Mínimo':p.min_stock,
      'Diferença':getQty(p.id)-p.min_stock, 'Status':getQty(p.id)===0?'Zerado':'Baixo',
    })) }
  }
  if (tab === 'depositos') {
    return { sheet: 'Depósitos', rows: Object.entries(c.locMap).map(([loc,d]) => ({
      'Depósito':loc, 'Entradas':d.entradas, 'Saídas':d.saidas, 'Total':d.total,
    })) }
  }
  if (tab === 'consumo') {
    return { sheet: 'Ranking', rows: Object.entries(c.prodMap).sort(([,a],[,b])=>b-a).map(([nome,qtd],i) => ({
      'Posição':i+1, 'Produto':nome, 'Total movimentado':qtd,
    })) }
  }
  if (tab === 'ministerios') {
    return { sheet: 'Ministérios', rows: c.minRows.flatMap(m =>
      Object.entries(m.produtos).map(([prod, qty]) => ({
        'Ministério': m.name,
        'Produto': prod,
        'Total consumido': qty,
      }))
    ) }
  }
  if (tab === 'eventos') {
    return { sheet: 'Eventos', rows: c.eventosRows.flatMap(ev =>
      Object.entries(ev.produtos).map(([prod, qty]) => ({
        'Evento': ev.name,
        'Data': ev.date ? new Date(ev.date + 'T12:00:00').toLocaleDateString('pt-BR') : '—',
        'Produto': prod,
        'Total consumido': qty,
      }))
    ) }
  }
  if (tab === 'precos') {
    return { sheet: 'Preços', rows: c.precosRows.map(r => ({
      'Data': new Date(r.created_at).toLocaleDateString('pt-BR'),
      'Produto': r.product?.name || '—',
      'Fornecedor': r.supplier || '—',
      'Quantidade': r.quantity,
      'Valor unitário': 'R$ ' + Number(r.unit_cost).toFixed(2),
      'Total': 'R$ ' + (r.quantity * Number(r.unit_cost)).toFixed(2),
    })) }
  }
  if (tab === 'fornecedores') {
    return { sheet: 'Fornecedores', rows: c.fornGrupos.map(g => ({
      'Fornecedor': g.nome,
      'CNPJ/CPF': g.cnpj ? formatarCnpj(g.cnpj) : '—',
      'Identificação': g.comCnpj ? 'Com CNPJ (NF-e)' : 'Só nome (histórico manual)',
      'Notas': g.notas,
      'Lançamentos': g.lancamentos,
      'Total gasto': 'R$ ' + g.total.toFixed(2),
    })) }
  }
  if (tab === 'auditoria') {
    return { sheet: 'Auditoria', rows: c.auditRows.map(a => ({
      'Data': new Date(a.created_at).toLocaleString('pt-BR'),
      'Ação': a.action,
      'Entidade': a.entity,
      'Descrição': a.description || '—',
    })) }
  }
  return { sheet: 'Movimentações', rows: c.filteredMovs.map(m => ({
    'Data':new Date(m.created_at).toLocaleString('pt-BR'),
    'Produto':m.product?.name||'—', 'Categoria':m.product?.category||'—',
    'Tipo':m.type==='in'?'Entrada':m.type==='out'?'Saída':'Ajuste',
    'Quantidade':m.quantity, 'Depósito':m.location?.name||'—', 'Observação':m.note||'—',
  })) }
}

/** Cabeçalho e linhas da tabela do PDF da aba. */
export function tabelaPdfDaAba(c: ContextoExportacao): { head: string[][]; body: (string | number)[][] } {
  const { tab, getQty } = c
  if (tab === 'inventario') {
    return { head: [['Produto','Categoria','Qtd','Mínimo','Status','Unidade']],
      body: c.filteredProds.map(p=>[p.name,p.category||'—',getQty(p.id),p.min_stock,getQty(p.id)===0?'Zerado':getQty(p.id)<=p.min_stock?'Baixo':'OK',p.unit||'un']) }
  }
  if (tab === 'criticos') {
    return { head: [['Produto','Categoria','Qtd atual','Mínimo','Diferença','Status']],
      body: c.critical.map(p=>[p.name,p.category||'—',getQty(p.id),p.min_stock,getQty(p.id)-p.min_stock,getQty(p.id)===0?'Zerado':'Baixo']) }
  }
  if (tab === 'depositos') {
    return { head: [['Depósito','Entradas','Saídas','Total']],
      body: Object.entries(c.locMap).sort(([,a],[,b])=>b.total-a.total).map(([loc,d])=>[loc,d.entradas,d.saidas,d.total]) }
  }
  if (tab === 'consumo') {
    return { head: [['#','Produto','Total movimentado']],
      body: Object.entries(c.prodMap).sort(([,a],[,b])=>b-a).map(([nome,qtd],i)=>[i+1,nome,qtd]) }
  }
  if (tab === 'ministerios') {
    return { head: [['Ministério','Produto','Total consumido']],
      body: c.minRows.flatMap(m => Object.entries(m.produtos).map(([prod, qty]) => [m.name, prod, qty])) }
  }
  if (tab === 'eventos') {
    return { head: [['Evento','Data','Produto','Total consumido']],
      body: c.eventosRows.flatMap(ev =>
        Object.entries(ev.produtos).map(([prod, qty]) => [ev.name, ev.date ? new Date(ev.date + 'T12:00:00').toLocaleDateString('pt-BR') : '—', prod, qty])
      ) }
  }
  if (tab === 'precos') {
    return { head: [['Data','Produto','Fornecedor','Qtd','Valor unit.','Total']],
      body: c.precosRows.map(r => [
        new Date(r.created_at).toLocaleDateString('pt-BR'), r.product?.name || '—', r.supplier || '—',
        r.quantity, 'R$ ' + Number(r.unit_cost).toFixed(2), 'R$ ' + (r.quantity * Number(r.unit_cost)).toFixed(2),
      ]) }
  }
  if (tab === 'fornecedores') {
    return { head: [['Fornecedor','CNPJ/CPF','Identificação','Notas','Lançamentos','Total gasto']],
      body: c.fornGrupos.map(g => [g.nome, g.cnpj ? formatarCnpj(g.cnpj) : '—', g.comCnpj ? 'Com CNPJ (NF-e)' : 'Só nome (manual)', g.notas, g.lancamentos, 'R$ ' + g.total.toFixed(2)]) }
  }
  if (tab === 'auditoria') {
    return { head: [['Data','Ação','Entidade','Descrição']],
      body: c.auditRows.map(a => [new Date(a.created_at).toLocaleString('pt-BR'), a.action, a.entity, a.description || '—']) }
  }
  return { head: [['Data','Produto','Tipo','Qtd','Depósito','Obs.']],
    body: c.filteredMovs.map(m=>[new Date(m.created_at).toLocaleString('pt-BR'),m.product?.name||'—',m.type==='in'?'Entrada':m.type==='out'?'Saída':'Ajuste',m.quantity,m.location?.name||'—',m.note||'—']) }
}

export async function exportarAbaExcel(c: ContextoExportacao) {
  const { utils, writeFile } = await import('xlsx')
  const { sheet, rows } = planilhaDaAba(c)
  const ws = utils.json_to_sheet(rows)
  const wb = utils.book_new()
  utils.book_append_sheet(wb, ws, sheet)
  ws['!cols'] = Object.keys(rows[0]||{}).map(k=>({wch:Math.max(k.length,14)}))
  writeFile(wb, `${sheet.toLowerCase()}-${c.dateFrom}-${c.dateTo}.xlsx`)
}

export async function exportarAbaPDF(c: ContextoExportacao) {
  const { default: jsPDF } = await import('jspdf')
  const { default: autoTable } = await import('jspdf-autotable')
  const doc = new jsPDF({ orientation:'landscape', format:'a4' })
  const church = c.churchName || 'Poiema'
  const today  = new Date().toLocaleDateString('pt-BR',{day:'2-digit',month:'long',year:'numeric'})

  doc.setFillColor(17,17,19); doc.rect(0,0,297,30,'F')
  doc.setTextColor(250,250,250); doc.setFontSize(16); doc.setFont('helvetica','bold')
  doc.text('Gestão Poiema', 14, 12)
  doc.setFontSize(10); doc.setFont('helvetica','normal'); doc.setTextColor(161,161,170)
  doc.text(`${c.tabLabel} · ${church} · ${c.dateFrom} a ${c.dateTo}`, 14, 20)
  doc.text(`Gerado em ${today}`, 14, 26)

  const { head, body } = tabelaPdfDaAba(c)
  autoTable(doc, {
    head, body, startY: 34,
    styles: { fontSize:9, cellPadding:4 },
    headStyles: { fillColor:[99,102,241], textColor:[255,255,255], fontStyle:'bold' },
    alternateRowStyles: { fillColor:[248,248,250] },
  })

  const pages = doc.getNumberOfPages()
  for (let i=1; i<=pages; i++) {
    doc.setPage(i); doc.setFontSize(8); doc.setTextColor(161,161,170)
    doc.text(`Página ${i} de ${pages}`, 14, doc.internal.pageSize.height-8)
    doc.text(church, doc.internal.pageSize.width-14, doc.internal.pageSize.height-8, {align:'right'})
  }
  doc.save(`${c.tabLabel.toLowerCase()}-${c.dateFrom}-${c.dateTo}.pdf`)
}
