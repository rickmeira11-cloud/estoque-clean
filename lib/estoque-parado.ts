// Aviso de estoque sem movimentação. Só aparece depois de DIAS_PARADO dias.
export const DIAS_PARADO = 30

// Dias corridos entre duas datas (pelo dia local, ignora hora)
export function diasDesde(iso: string, agora: Date = new Date()): number {
  const a = new Date(iso), b = agora
  const da = Date.UTC(a.getFullYear(), a.getMonth(), a.getDate())
  const db = Date.UTC(b.getFullYear(), b.getMonth(), b.getDate())
  return Math.max(0, Math.round((db - da) / 86400000))
}

export function avisoEstoqueParado(ultimaIso: string | null, agora: Date = new Date()): string | null {
  if (!ultimaIso) return 'Nenhuma movimentação de estoque registrada ainda.'
  const d = diasDesde(ultimaIso, agora)
  if (d < DIAS_PARADO) return null
  return `Última movimentação de estoque há ${d} dias (${new Date(ultimaIso).toLocaleDateString('pt-BR')}). O estoque pode estar desatualizado.`
}
