import { describe, it, expect } from 'vitest'
import { mensagemDeErro, nomeDoErro, statusDoErro } from '@/lib/erro'

describe('lib/erro', () => {
  it('le a mensagem de Error, de objeto com message (erro do Supabase) e de string lancada', () => {
    expect(mensagemDeErro(new Error('falhou'))).toBe('falhou')
    expect(mensagemDeErro({ message: 'sem permissao', code: '42501' })).toBe('sem permissao')
    expect(mensagemDeErro('texto lancado')).toBe('texto lancado')
  })
  it('usa o padrao quando nao ha mensagem aproveitavel', () => {
    for (const e of [null, undefined, 42, {}, { message: 7 }, { message: '' }, '']) expect(mensagemDeErro(e, 'erro desconhecido')).toBe('erro desconhecido')
    expect(mensagemDeErro(undefined)).toBe('')
  })
  it('le name e statusCode so quando tem o tipo certo', () => {
    expect(nomeDoErro({ name: 'NotAllowedError' })).toBe('NotAllowedError')
    expect(nomeDoErro({ name: 1 })).toBeUndefined()
    expect(nomeDoErro(null)).toBeUndefined()
    expect(statusDoErro({ statusCode: 410 })).toBe(410)
    expect(statusDoErro({ statusCode: '410' })).toBeUndefined()
    expect(statusDoErro(undefined)).toBeUndefined()
  })
})
