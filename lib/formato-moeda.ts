// Valor no padrão brasileiro: R$ 1.000,00 (vazio ou inválido vira R$ 0,00)
export function fmtBRL(v: number | null | undefined): string {
  if (v == null || isNaN(v)) return 'R$ 0,00'
  return v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}
