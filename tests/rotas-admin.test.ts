import { describe, it, expect } from 'vitest'
import { exigeAdmin } from '@/lib/rotas-admin'

describe('exigeAdmin', () => {
  it('membros, ministérios e relatório da igreja exigem admin', () => {
    expect(exigeAdmin('/membros', null)).toBe(true)
    expect(exigeAdmin('/ministerios', null)).toBe(true)
    expect(exigeAdmin('/relatorios', 'igreja')).toBe(true)
  })
  it('relatório de estoque, dashboard e estoque ficam livres', () => {
    expect(exigeAdmin('/relatorios', 'estoque')).toBe(false)
    expect(exigeAdmin('/relatorios', null)).toBe(false)
    expect(exigeAdmin('/dashboard', null)).toBe(false)
    expect(exigeAdmin('/estoque', null)).toBe(false)
    expect(exigeAdmin('/membros-x', null)).toBe(false)
  })
})

import { exigeOperador, papelOpera } from '@/lib/rotas-admin'

describe('exigeOperador / papelOpera (central de pendências)', () => {
  it('só /pendencias exige operador', () => {
    expect(exigeOperador('/pendencias')).toBe(true)
    expect(exigeOperador('/pendencias/x')).toBe(true)
    expect(exigeOperador('/pendencias-x')).toBe(false)
    expect(exigeOperador('/dashboard')).toBe(false)
  })
  it('admin, super_admin e operator operam; viewer e desconhecido não', () => {
    expect(papelOpera('admin')).toBe(true)
    expect(papelOpera('super_admin')).toBe(true)
    expect(papelOpera('operator')).toBe(true)
    expect(papelOpera('viewer')).toBe(false)
    expect(papelOpera('')).toBe(false)
  })
})
