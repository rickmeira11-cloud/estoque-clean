// Chave de acesso da NF-e: exatamente 44 digitos. O valor vai para a URL da SEFAZ, entao nada alem de digitos passa.
export function chaveNfeValida(v: unknown): v is string {
  return typeof v === 'string' && /^\d{44}$/.test(v)
}
