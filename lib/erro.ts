// Leitura segura de erros capturados (catch ... unknown). Aceita Error, objetos com message
// (ex.: erros do Supabase, que nao sao instancias de Error) e strings lancadas.
function campo(e: unknown, chave: string): unknown {
  return typeof e === 'object' && e !== null ? (e as Record<string, unknown>)[chave] : undefined
}

export function mensagemDeErro(e: unknown, padrao = ''): string {
  if (typeof e === 'string' && e) return e
  const m = campo(e, 'message')
  return typeof m === 'string' && m ? m : padrao
}

export function nomeDoErro(e: unknown): string | undefined {
  const n = campo(e, 'name')
  return typeof n === 'string' ? n : undefined
}

export function statusDoErro(e: unknown): number | undefined {
  const s = campo(e, 'statusCode')
  return typeof s === 'number' ? s : undefined
}
