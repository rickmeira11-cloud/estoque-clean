import { describe, it, expect } from 'vitest'
import { denyCreate, denyDeactivate, denyAdminAccess, safeNotificationPath, type Caller } from '@/lib/user-permissions'

// Estas regras espelham as políticas de RLS do banco para as rotas que usam service_role.
// O RLS em si é testado em supabase/tests/ (precisa de banco).

const BNU = 'church-bnu'
const TBO = 'church-tbo'
const admin: Caller = { id: 'a1', role: 'admin', is_active: true, churchIds: [BNU] }
const superAdmin: Caller = { id: 's1', role: 'super_admin', is_active: true, churchIds: [] }

describe('denyCreate (criar usuário)', () => {
  it('admin cria operador na própria igreja', () => expect(denyCreate(admin, 'operator', BNU)).toBeNull())
  it('admin não cria em igreja sem vínculo', () => expect(denyCreate(admin, 'operator', TBO)).toMatch(/igreja/i))
  it('admin não cria super_admin (auto-promoção)', () => expect(denyCreate(admin, 'super_admin', BNU)).toMatch(/super_admin/))
  it('super_admin cria em qualquer igreja', () => expect(denyCreate(superAdmin, 'admin', TBO)).toBeNull())
  it('recusa papel inventado', () => expect(denyCreate(superAdmin, 'dono', BNU)).toBe('Papel inválido'))
  it('exige igreja', () => expect(denyCreate(admin, 'operator', null)).toBe('Igreja é obrigatória'))
  it('admin inativo não cria', () => expect(denyCreate({ ...admin, is_active: false }, 'operator', BNU)).toBe('Sem permissão'))
  it('operador não cria', () => expect(denyCreate({ ...admin, role: 'operator' }, 'viewer', BNU)).toBe('Sem permissão'))
})

describe('denyDeactivate (desativar usuário)', () => {
  const alvo = { role: 'operator', church_id: BNU, churchIds: [BNU] }
  it('admin desativa usuário da própria igreja', () => expect(denyDeactivate(admin, alvo, 'u9')).toBeNull())
  it('admin não desativa usuário de outra igreja', () =>
    expect(denyDeactivate(admin, { role: 'operator', church_id: TBO, churchIds: [TBO] }, 'u9')).toMatch(/permissão/))
  it('admin não desativa super_admin', () => expect(denyDeactivate(admin, { ...alvo, role: 'super_admin' }, 'u9')).toMatch(/permissão/))
  it('ninguém desativa a si mesmo', () => expect(denyDeactivate(superAdmin, alvo, 's1')).toMatch(/própria conta/))
  it('usuário inexistente', () => expect(denyDeactivate(admin, null, 'u9')).toBe('Usuário não encontrado'))
  it('vínculo secundário também vale', () =>
    expect(denyDeactivate(admin, { role: 'operator', church_id: null, churchIds: [BNU] }, 'u9')).toBeNull())
})

describe('denyAdminAccess (rotas de admin com service_role)', () => {
  const adm = { role: 'admin', is_active: true }
  it('admin ativo com vínculo', () => expect(denyAdminAccess(adm, true, true)).toBeNull())
  it('admin ativo sem vínculo da igreja', () => expect(denyAdminAccess(adm, false, true)).toBe('forbidden'))
  it('admin inativo (sessão ainda viva)', () => expect(denyAdminAccess({ ...adm, is_active: false }, true, true)).toBe('forbidden'))
  it('operador', () => expect(denyAdminAccess({ role: 'operator', is_active: true }, true, true)).toBe('forbidden'))
  it('sem perfil', () => expect(denyAdminAccess(null, true, true)).toBe('forbidden'))
  it('super_admin dispensa vínculo', () => expect(denyAdminAccess({ role: 'super_admin', is_active: true }, false, true)).toBeNull())
  it('super_admin inativo', () => expect(denyAdminAccess({ role: 'super_admin', is_active: false }, false, true)).toBe('forbidden'))
  it('rota que não exige igreja', () => expect(denyAdminAccess(adm, false, false)).toBeNull())
})

describe('safeNotificationPath (link de notificação push)', () => {
  it.each(['/dashboard', '/estoque?x=1', '/relatorios?area=estoque'])('aceita caminho do app: %s', p => expect(safeNotificationPath(p)).toBe(p))
  it.each([
    'https://evil.example/x', '//evil.example', '/\\evil.example', 'javascript:alert(1)',
    'estoque', '', '/a b', '/x"onerror=1', null, undefined, 42,
  ])('rejeita e volta ao painel: %s', p => expect(safeNotificationPath(p)).toBe('/dashboard'))
  it('rejeita link muito longo', () => expect(safeNotificationPath('/' + 'a'.repeat(250))).toBe('/dashboard'))
})
