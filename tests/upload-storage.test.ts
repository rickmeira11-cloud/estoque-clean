import { describe, it, expect } from 'vitest'
import { mensagemErroUpload, tipoArquivoNfe, REGRAS_UPLOAD } from '../lib/upload-storage'

const b = (...v: number[]) => new Uint8Array([...v, ...new Array(16).fill(0)].slice(0, 16))
const txt = (s: string) => new Uint8Array([...new TextEncoder().encode(s), ...new Array(16).fill(0)].slice(0, 16))
const PDF = txt('%PDF-1.7'), XML = txt('<?xml version="1'), JPG = b(0xff, 0xd8, 0xff, 0xe0), PNG = b(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)
const WEBP = b(0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50)

describe('tipoArquivoNfe', () => {
  it('.xml -> application/xml (inclusive com BOM e espacos)', () => {
    expect(tipoArquivoNfe('nota.xml', XML)).toBe('application/xml')
    expect(tipoArquivoNfe('NOTA.XML', b(0xef, 0xbb, 0xbf, 0x3c, 0x6e))).toBe('application/xml')
    expect(tipoArquivoNfe('n.xml', txt('\n  <nfe/>'))).toBe('application/xml')
  })
  it('.pdf -> application/pdf', () => expect(tipoArquivoNfe('nf.pdf', PDF)).toBe('application/pdf'))
  it('imagens pelo conteudo real, mesmo com extensao trocada', () => {
    expect(tipoArquivoNfe('a.jpg', JPG)).toBe('image/jpeg')
    expect(tipoArquivoNfe('a.jpeg', JPG)).toBe('image/jpeg')
    expect(tipoArquivoNfe('a.png', PNG)).toBe('image/png')
    expect(tipoArquivoNfe('a.webp', WEBP)).toBe('image/webp')
    expect(tipoArquivoNfe('foto.jpg', PNG)).toBe('image/png')
  })
  it('recusa conteudo que nao bate com a extensao', () => {
    expect(tipoArquivoNfe('x.pdf', XML)).toBeNull()
    expect(tipoArquivoNfe('x.xml', PDF)).toBeNull()
    expect(tipoArquivoNfe('x.png', PDF)).toBeNull()
  })
  it('recusa extensoes fora da lista (svg, html, exe, sem extensao)', () => {
    for (const n of ['a.svg', 'a.html', 'a.exe', 'semextensao']) expect(tipoArquivoNfe(n, XML)).toBeNull()
  })
})

describe('mensagemErroUpload', () => {
  it('tamanho', () => {
    expect(mensagemErroUpload({ message: 'The object exceeded the maximum allowed size' }, REGRAS_UPLOAD.nfe)).toBe('O arquivo é grande demais. O tamanho máximo é 10 MB.')
    expect(mensagemErroUpload({ message: 'x', statusCode: '413' }, REGRAS_UPLOAD.logo)).toContain('2 MB')
  })
  it('tipo', () => {
    expect(mensagemErroUpload({ message: 'mime type image/svg+xml is not supported' }, REGRAS_UPLOAD.logo)).toBe('Tipo de arquivo não permitido. Use JPG, PNG, WebP ou GIF.')
    expect(mensagemErroUpload({ message: 'x', statusCode: 415 }, REGRAS_UPLOAD.anexo)).toContain('PDF, JPG, PNG ou WebP')
  })
  it('outros erros mantem a mensagem', () => {
    expect(mensagemErroUpload({ message: 'new row violates row-level security policy' }, REGRAS_UPLOAD.foto)).toBe('Erro no envio do arquivo: new row violates row-level security policy')
  })
})
