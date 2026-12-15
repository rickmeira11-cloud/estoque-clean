// Regras de quem pode criar ou desativar usuários pela API (que usa service_role
// e portanto não passa pelo RLS). Espelham as políticas do banco.

export type Caller = { id: string; role: string; is_active: boolean; churchIds: string[] } // churchIds: vínculos ativos

const ROLES = ['super_admin', 'admin', 'operator', 'viewer']

// Retorna o motivo da recusa, ou null se permitido
export function denyCreate(caller: Caller, role: string, churchId: string | null | undefined): string | null {
  if (!caller.is_active || !['super_admin', 'admin'].includes(caller.role)) return 'Sem permissão'
  if (!ROLES.includes(role)) return 'Papel inválido'
  if (!churchId) return 'Igreja é obrigatória'
  if (caller.role === 'super_admin') return null
  if (role === 'super_admin') return 'Somente super_admin pode criar um super_admin'
  if (!caller.churchIds.includes(churchId)) return 'Sem permissão para esta igreja'
  return null
}

export function denyDeactivate(caller: Caller, target: { role: string; church_id: string | null; churchIds: string[] } | null, targetId: string): string | null {
  if (!caller.is_active || !['super_admin', 'admin'].includes(caller.role)) return 'Sem permissão'
  if (!target) return 'Usuário não encontrado'
  if (targetId === caller.id) return 'Não é possível desativar a própria conta'
  if (caller.role === 'super_admin') return null
  if (target.role === 'super_admin') return 'Sem permissão sobre este usuário'
  const linked = [target.church_id, ...target.churchIds].some(c => !!c && caller.churchIds.includes(c))
  return linked ? null : 'Sem permissão sobre este usuário'
}

// Motivo da recusa de uma rota de admin, ou null. linked: vínculo ativo do usuário com a igreja exigida.
export function denyAdminAccess(profile: { role: string; is_active: boolean } | null, linked: boolean, churchRequired: boolean): string | null {
  if (!profile?.is_active || !['admin', 'super_admin'].includes(profile.role)) return 'forbidden'
  if (churchRequired && profile.role !== 'super_admin' && !linked) return 'forbidden'
  return null
}

// Link de notificação: só caminho do próprio app. Qualquer outra coisa vira o painel.
export function safeNotificationPath(url: unknown): string {
  if (typeof url !== 'string' || url.length > 200) return '/dashboard'
  return /^\/(?![/\\])[A-Za-z0-9\-._~\/?=&%#]*$/.test(url) ? url : '/dashboard'
}
