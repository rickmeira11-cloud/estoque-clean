// Anexos de evento: bucket privado. A tabela guarda o CAMINHO do arquivo (file_path), nunca uma URL.
// Download = URL assinada de curta duracao gerada no clique (so usuario logado passa na politica de SELECT do storage).
export const BUCKET_ANEXOS = 'event-attachments'
export const ANEXO_URL_SEGUNDOS = 60

type Erro = { message: string } | null
type Bucket = {
  createSignedUrl(path: string, seconds: number): PromiseLike<{ data: { signedUrl: string } | null; error: Erro }>
  remove(paths: string[]): PromiseLike<{ data: unknown[] | null; error: Erro }>
}
export type StorageClient = { storage: { from(bucket: string): Bucket } }

export function caminhoAnexo(churchId: string, eventId: string, fileName: string, agora = Date.now()) {
  return `${churchId}/${eventId}/${agora}_${fileName}`
}

export async function urlAssinadaAnexo(sb: StorageClient, path: string): Promise<{ url: string } | { erro: string }> {
  const { data, error } = await sb.storage.from(BUCKET_ANEXOS).createSignedUrl(path, ANEXO_URL_SEGUNDOS)
  if (error || !data?.signedUrl) return { erro: error?.message || 'Não foi possível gerar o link do arquivo' }
  return { url: data.signedUrl }
}

// Apaga o arquivo no storage. O storage devolve lista vazia (sem erro) quando a politica nega ou o arquivo nao existe:
// vazio so e aceito se o arquivo realmente nao existe mais (nao consegue assinar); se ainda existe, foi negado.
export async function removerArquivoAnexo(sb: StorageClient, path: string): Promise<{ ok: true } | { ok: false; erro: string }> {
  const { data, error } = await sb.storage.from(BUCKET_ANEXOS).remove([path])
  if (error) return { ok: false, erro: error.message }
  if ((data?.length ?? 0) >= 1) return { ok: true }
  const ainda = await sb.storage.from(BUCKET_ANEXOS).createSignedUrl(path, 5)
  if (ainda.data?.signedUrl) return { ok: false, erro: 'o arquivo não pôde ser removido do armazenamento (sem permissão)' }
  return { ok: true }
}

// Abre o anexo numa nova aba. A aba e aberta de forma sincrona (evita bloqueio de pop-up) e recebe a URL assinada depois.
export async function abrirAnexo(sb: StorageClient, path: string): Promise<string | null> {
  const aba = typeof window !== 'undefined' ? window.open('', '_blank') : null
  if (aba) aba.opener = null
  const r = await urlAssinadaAnexo(sb, path)
  if ('erro' in r) { aba?.close(); return r.erro }
  if (aba) aba.location.href = r.url; else window.location.href = r.url
  return null
}
