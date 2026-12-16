// Envio de arquivos ao storage: tipo definido pelo conteudo/extensao (nao pelo navegador) e mensagens de erro em portugues.

export const REGRAS_UPLOAD = {
  logo: { limite: '2 MB', tipos: 'JPG, PNG, WebP ou GIF' },
  foto: { limite: '10 MB', tipos: 'JPG, PNG, WebP ou GIF' },
  nfe: { limite: '10 MB', tipos: 'PDF, XML, JPG, PNG ou WebP' },
  anexo: { limite: '10 MB', tipos: 'PDF, JPG, PNG ou WebP' },
} as const
export type RegraUpload = { limite: string; tipos: string }

type ErroStorage = { message?: string; statusCode?: string | number; status?: string | number; error?: string } | null | undefined

// Traduz a recusa do storage por tamanho (413) ou tipo (415); outros erros mantem a mensagem original.
export function mensagemErroUpload(err: ErroStorage, regra: RegraUpload): string {
  const msg = err?.message || ''
  const codigo = String(err?.statusCode ?? err?.status ?? '')
  if (codigo === '413' || /exceed|too large|payload|maximum allowed size/i.test(msg)) {
    return `O arquivo é grande demais. O tamanho máximo é ${regra.limite}.`
  }
  if (codigo === '415' || /mime|not supported|invalid_mime/i.test(msg)) {
    return `Tipo de arquivo não permitido. Use ${regra.tipos}.`
  }
  return 'Erro no envio do arquivo: ' + (msg || 'erro desconhecido')
}

function comeca(b: Uint8Array, ...bytes: number[]) { return bytes.every((v, i) => b[i] === v) }

// Tipo REAL para o NF-e do patrimonio: extensao + conferencia dos primeiros bytes. null = nao permitido.
// (.xml -> application/xml, .pdf -> application/pdf; imagens pelo conteudo, mesmo que a extensao minta.)
export function tipoArquivoNfe(nome: string, inicio: Uint8Array): string | null {
  const ext = (nome.split('.').pop() || '').toLowerCase()
  const jpeg = comeca(inicio, 0xff, 0xd8, 0xff)
  const png = comeca(inicio, 0x89, 0x50, 0x4e, 0x47)
  const webp = comeca(inicio, 0x52, 0x49, 0x46, 0x46) && inicio[8] === 0x57 && inicio[9] === 0x45 && inicio[10] === 0x42 && inicio[11] === 0x50
  if (ext === 'pdf') return comeca(inicio, 0x25, 0x50, 0x44, 0x46) ? 'application/pdf' : null
  if (ext === 'xml') {
    let i = 0
    if (comeca(inicio, 0xef, 0xbb, 0xbf)) i = 3
    while (i < inicio.length && (inicio[i] === 0x20 || inicio[i] === 0x0a || inicio[i] === 0x0d || inicio[i] === 0x09)) i++
    return inicio[i] === 0x3c ? 'application/xml' : null // comeca com "<"
  }
  if (['jpg', 'jpeg', 'png', 'webp'].includes(ext)) return jpeg ? 'image/jpeg' : png ? 'image/png' : webp ? 'image/webp' : null
  return null
}

export async function contentTypeNfe(file: File): Promise<string | null> {
  const inicio = new Uint8Array(await file.slice(0, 16).arrayBuffer())
  return tipoArquivoNfe(file.name, inicio)
}
