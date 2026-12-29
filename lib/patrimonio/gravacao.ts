// Só é sucesso se o banco devolver a linha gravada
export function erroDeGravacao(res: { data: unknown; error: { message: string } | null }): string | null {
  if (res.error) return res.error.message
  if (!res.data || (Array.isArray(res.data) && res.data.length === 0)) return 'o banco não confirmou a gravação'
  return null
}
