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
