import type { jsPDF } from 'jspdf'

// O jspdf-autotable grava lastAutoTable no documento, mas nao declara isso nos tipos.
// Erra alto se for chamado antes de qualquer tabela, em vez de devolver uma posicao inventada.
export function finalYDaTabela(doc: jsPDF): number {
  const tabela = (doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable
  if (!tabela) throw new Error('nenhuma tabela foi desenhada neste documento')
  return tabela.finalY
}
