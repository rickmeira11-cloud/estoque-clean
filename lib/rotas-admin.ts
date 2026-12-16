// Rotas que só admin/super_admin acessam. /admin/* já era barrado; as demais só tinham o menu escondido.
export function exigeAdmin(pathname: string, area: string | null): boolean {
  if (pathname === '/membros' || pathname.startsWith('/membros/')) return true
  if (pathname === '/ministerios' || pathname.startsWith('/ministerios/')) return true
  if (pathname === '/relatorios' && area === 'igreja') return true
  return false
}
