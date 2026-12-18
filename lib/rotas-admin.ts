// Rotas que só admin/super_admin acessam. /admin/* já era barrado; as demais só tinham o menu escondido.
export function exigeAdmin(pathname: string, area: string | null): boolean {
  if (pathname === '/membros' || pathname.startsWith('/membros/')) return true
  if (pathname === '/ministerios' || pathname.startsWith('/ministerios/')) return true
  if (pathname === '/relatorios' && area === 'igreja') return true
  return false
}

// Rotas que admin, super_admin e operator acessam (viewer não). Hoje só a central de pendências:
// a função do banco já devolve vazio ao viewer, e aqui ele nem chega à tela.
export function exigeOperador(pathname: string): boolean {
  return pathname === '/pendencias' || pathname.startsWith('/pendencias/')
}

export function papelOpera(role: string): boolean {
  return role === 'admin' || role === 'super_admin' || role === 'operator'
}
