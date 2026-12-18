// Texto de validade da mensagem de alerta (WhatsApp). So a mensagem: a regra de quem entra no alerta
// (validade ate hoje + 7 dias, vencidos incluidos) continua na rota.

// Dias entre duas datas "YYYY-MM-DD", contando so o dia (sem hora, sem fuso)
export function diasEntre(hojeIso: string, validadeIso: string): number {
  const [hy, hm, hd] = hojeIso.slice(0, 10).split('-').map(Number)
  const [vy, vm, vd] = validadeIso.slice(0, 10).split('-').map(Number)
  return Math.round((Date.UTC(vy, vm - 1, vd) - Date.UTC(hy, hm - 1, hd)) / 86400000)
}

// Dia de hoje em Sao Paulo, "YYYY-MM-DD"
export function hojeSaoPaulo(agora: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(agora)
}

export function textoValidade(validadeIso: string, hojeIso: string): { icon: string; txt: string } {
  const diff = diasEntre(hojeIso, validadeIso)
  if (diff < 0) return { icon: '🔴', txt: 'VENCIDO' }
  if (diff === 0) return { icon: '🟠', txt: 'vence hoje' }
  return { icon: '🟠', txt: 'vence em ' + diff + ' dia(s)' }
}
