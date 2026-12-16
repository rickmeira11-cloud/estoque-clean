// Anexos de evento: bucket privado. A tabela guarda o CAMINHO do arquivo (file_path), nunca uma URL.
// Download = URL assinada de curta duracao gerada no clique (so usuario logado passa na politica de SELECT do storage).
export const BUCKET_ANEXOS = 'event-attachments'
export const BUCKET_NFE = 'patrimonio-nfe'
export const ANEXO_URL_SEGUNDOS = 60

type Erro = { message: string } | null
type Bucket = {
  createSignedUrl(path: string, seconds: number): PromiseLike<{ data: { signedUrl: string } | null; error: Erro }>
  remove(paths: string[]): PromiseLike<{ data: unknown[] | null; error: Erro }>
  list(folder: string, options?: { limit?: number }): PromiseLike<{ data: { name: string; id: string | null }[] | null; error: Erro }>
}
export type StorageClient = { storage: { from(bucket: string): Bucket } }

export function caminhoAnexo(churchId: string, eventId: string, fileName: string, agora = Date.now()) {
  return `${churchId}/${eventId}/${agora}_${fileName}`
}

export async function urlAssinadaAnexo(sb: StorageClient, path: string, bucket = BUCKET_ANEXOS): Promise<{ url: string } | { erro: string }> {
  const { data, error } = await sb.storage.from(bucket).createSignedUrl(path, ANEXO_URL_SEGUNDOS)
  if (error || !data?.signedUrl) return { erro: error?.message || 'Não foi possível gerar o link do arquivo' }
  return { url: data.signedUrl }
}

// Apaga o arquivo no storage. O storage devolve lista vazia (sem erro) quando a politica nega ou o arquivo nao existe:
// vazio so e aceito se o arquivo realmente nao existe mais (nao consegue assinar); se ainda existe, foi negado.
export async function removerArquivoAnexo(sb: StorageClient, path: string, bucket = BUCKET_ANEXOS): Promise<{ ok: true } | { ok: false; erro: string }> {
  const { data, error } = await sb.storage.from(bucket).remove([path])
  if (error) return { ok: false, erro: error.message }
  if ((data?.length ?? 0) >= 1) return { ok: true }
  const ainda = await sb.storage.from(bucket).createSignedUrl(path, 5)
  if (ainda.data?.signedUrl) return { ok: false, erro: 'o arquivo não pôde ser removido do armazenamento (sem permissão)' }
  return { ok: true }
}

// Apaga TODOS os arquivos de um evento ({igreja}/{evento}/) ANTES de o evento (ou os anexos) sair do banco.
// Regra: storage primeiro, linha depois. Se algo falhar, quem chama NAO apaga o evento e mostra o erro.
export async function removerArquivosDoEvento(sb: StorageClient, churchId: string, eventId: string): Promise<{ ok: true; removidos: number } | { ok: false; erro: string }> {
  const pasta = `${churchId}/${eventId}`
  const bucket = sb.storage.from(BUCKET_ANEXOS)
  const { data, error } = await bucket.list(pasta, { limit: 1000 })
  if (error) return { ok: false, erro: error.message }
  const caminhos = (data || []).filter(f => f.id).map(f => `${pasta}/${f.name}`) // subpastas vem com id nulo
  if (!caminhos.length) return { ok: true, removidos: 0 }
  const r = await bucket.remove(caminhos)
  if (r.error) return { ok: false, erro: r.error.message }
  const feitos = r.data?.length ?? 0
  if (feitos < caminhos.length) return { ok: false, erro: `só ${feitos} de ${caminhos.length} arquivos foram removidos do armazenamento` }
  return { ok: true, removidos: feitos }
}

// Abre o anexo numa nova aba. A aba e aberta de forma sincrona (evita bloqueio de pop-up) e recebe a URL assinada depois.
export async function abrirAnexo(sb: StorageClient, path: string, bucket = BUCKET_ANEXOS): Promise<string | null> {
  const aba = typeof window !== 'undefined' ? window.open('', '_blank') : null
  if (aba) aba.opener = null
  const r = await urlAssinadaAnexo(sb, path, bucket)
  if ('erro' in r) { aba?.close(); return r.erro }
  if (aba) aba.location.href = r.url; else window.location.href = r.url
  return null
}
