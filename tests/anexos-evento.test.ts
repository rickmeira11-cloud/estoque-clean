import { describe, it, expect } from 'vitest'
import { caminhoAnexo, removerArquivoAnexo, removerArquivosDoEvento, urlAssinadaAnexo, type StorageClient } from '../lib/anexos-evento'

function fake(opts: { removed?: unknown[] | null; removeErr?: string; existe?: boolean; signErr?: string; arquivos?: { name: string; id: string | null }[]; listErr?: string }): StorageClient {
  return { storage: { from: () => ({
    list: async () => opts.listErr ? { data: null, error: { message: opts.listErr } } : { data: opts.arquivos ?? [], error: null },
    remove: async () => ({ data: opts.removed ?? [], error: opts.removeErr ? { message: opts.removeErr } : null }),
    createSignedUrl: async () => opts.signErr || opts.existe === false
      ? { data: null, error: { message: opts.signErr || 'Object not found' } }
      : { data: { signedUrl: 'https://x/assinada' }, error: null },
  }) } }
}

describe('anexos de evento', () => {
  it('monta o caminho {igreja}/{evento}/{ts}_{nome}', () => {
    expect(caminhoAnexo('c', 'e', 'ata.pdf', 5)).toBe('c/e/5_ata.pdf')
  })
  it('url assinada: devolve a url ou o erro', async () => {
    expect(await urlAssinadaAnexo(fake({ existe: true }), 'p')).toEqual({ url: 'https://x/assinada' })
    expect(await urlAssinadaAnexo(fake({ signErr: 'sem permissao' }), 'p')).toEqual({ erro: 'sem permissao' })
  })
  it('remocao: ok quando o storage removeu', async () => {
    expect(await removerArquivoAnexo(fake({ removed: [{}] }), 'p')).toEqual({ ok: true })
  })
  it('remocao: erro do storage impede (linha nao deve ser apagada)', async () => {
    expect(await removerArquivoAnexo(fake({ removeErr: 'falhou' }), 'p')).toEqual({ ok: false, erro: 'falhou' })
  })
  it('remocao: lista vazia + arquivo ainda existe = negado', async () => {
    const r = await removerArquivoAnexo(fake({ removed: [], existe: true }), 'p')
    expect(r.ok).toBe(false)
  })
  it('evento sem arquivos: nada a remover', async () => {
    expect(await removerArquivosDoEvento(fake({ arquivos: [] }), 'c', 'e')).toEqual({ ok: true, removidos: 0 })
  })
  it('evento: remove todos os arquivos da pasta (ignora subpasta)', async () => {
    const r = await removerArquivosDoEvento(fake({ arquivos: [{ name: 'a.pdf', id: '1' }, { name: 'sub', id: null }, { name: 'b.png', id: '2' }], removed: [{}, {}] }), 'c', 'e')
    expect(r).toEqual({ ok: true, removidos: 2 })
  })
  it('evento: falha ao listar ou remover = erro (evento nao deve ser apagado)', async () => {
    expect((await removerArquivosDoEvento(fake({ listErr: 'x' }), 'c', 'e')).ok).toBe(false)
    expect((await removerArquivosDoEvento(fake({ arquivos: [{ name: 'a', id: '1' }], removeErr: 'y' }), 'c', 'e')).ok).toBe(false)
  })
  it('evento: remocao parcial (politica negou) = erro', async () => {
    const r = await removerArquivosDoEvento(fake({ arquivos: [{ name: 'a', id: '1' }, { name: 'b', id: '2' }], removed: [{}] }), 'c', 'e')
    expect(r.ok).toBe(false)
  })
  it('remocao: lista vazia + arquivo ja nao existe = ok (nao trava a linha)', async () => {
    expect(await removerArquivoAnexo(fake({ removed: [], existe: false }), 'p')).toEqual({ ok: true })
  })
})
