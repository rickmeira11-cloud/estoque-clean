// Fonte única da navegação (barra lateral no desktop e gaveta no mobile).

export type NavItem = {
  href: string
  label: string
  icon: string
  access?: 'admin' | 'operator' | 'super_admin'
  external?: boolean
  mainChurchOnly?: boolean
}

export type NavGroup = { id: string; label: string; icon: string; items: NavItem[] }

const ICON = {
  box:       'M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4',
  arrows:    'M7 16V4m0 0L3 8m4-4l4 4m6 0v12m0 0l4-4m-4 4l-4-4',
  clipboard: 'M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4',
  file:      'M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z',
  building:  'M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4',
  person:    'M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z',
  group:     'M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z',
  people:    'M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2M23 21v-2a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75M9 7a4 4 0 110 8 4 4 0 010-8z',
  calendar:  'M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z',
  tag:       'M7 7h.01M7 3h5c.512 0 1.024.195 1.414.586l7 7a2 2 0 010 2.828l-7 7a2 2 0 01-2.828 0l-7-7A2 2 0 013 12V7a2 2 0 012-2z',
  home:      'M3 9l9-7 9 7v11a2 2 0 01-2 2H5a2 2 0 01-2-2zM9 22V12h6v10',
  repeat:    'M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15',
  users:     'M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z',
  list:      'M4 6h16M4 12h16M4 18h7',
  link:      'M10 13a5 5 0 007.07 0l3-3a5 5 0 00-7.07-7.07l-1.5 1.5M14 11a5 5 0 00-7.07 0l-3 3a5 5 0 007.07 7.07l1.5-1.5',
  alert:     'M12 9v4m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z',
  chart:     'M9 17v-2m3 2v-4m3 4v-6m2 10H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z',
}

export const NAV_HOME: NavItem = {
  href: '/dashboard', label: 'Dashboard',
  icon: 'M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6',
}

// Itens de primeiro nível ao lado do Dashboard, fora dos grupos
export const NAV_EXTRA: NavItem[] = [
  { href: '/pendencias', label: 'Pendências', icon: ICON.alert, access: 'operator' },
  { href: 'https://calendariopoiema.vercel.app/', label: 'Calendário', icon: ICON.calendar, external: true, mainChurchOnly: true },
]

export const NAV_GROUPS: NavGroup[] = [
  { id: 'estoque', label: 'Estoque', icon: ICON.box, items: [
    { href: '/estoque',       label: 'Estoque',           icon: ICON.box },
    { href: '/movimentacoes', label: 'Movimentações',     icon: ICON.arrows },
    { href: '/inventario',    label: 'Inventário Físico', icon: ICON.clipboard },
    { href: '/nfe',           label: 'Importar NF-e',     icon: ICON.file },
  ] },
  { id: 'igreja', label: 'Igreja', icon: ICON.people, items: [
    { href: '/membros',       label: 'Membros',     icon: ICON.person,   access: 'admin' },
    { href: '/ministerios',   label: 'Ministérios', icon: ICON.group,    access: 'admin' },
    { href: '/admin/grupos',  label: '2ou+', icon: ICON.people,   access: 'admin' },
    { href: '/admin/eventos', label: 'Eventos',     icon: ICON.calendar, access: 'admin' },
    { href: '/patrimonio',    label: 'Patrimônio',  icon: ICON.building },
  ] },
  { id: 'cadastros', label: 'Cadastros', icon: ICON.list, items: [
    { href: '/admin/categorias',          label: 'Categorias',          icon: ICON.tag,      access: 'admin' },
    { href: '/admin/depositos',           label: 'Depósitos',           icon: ICON.home,     access: 'admin' },
    { href: '/admin/tipos-evento',        label: 'Tipos de Evento',     icon: ICON.tag,      access: 'admin' },
    { href: '/admin/eventos-recorrentes', label: 'Eventos Recorrentes', icon: ICON.repeat,   access: 'admin' },
    { href: '/admin/igrejas',             label: 'Igrejas',             icon: ICON.building, access: 'admin' },
    { href: '/admin/usuarios',            label: 'Usuários',            icon: ICON.users,    access: 'admin' },
    { href: '/admin/relatorios-publicos', label: 'Links de relatórios', icon: ICON.link, access: 'admin' },
  ] },
  { id: 'relatorios', label: 'Relatórios', icon: ICON.chart, items: [
    { href: '/relatorios?area=estoque', label: 'Estoque', icon: ICON.box },
    { href: '/relatorios?area=igreja',  label: 'Igreja',  icon: ICON.people, access: 'admin' },
    { href: '/relatorios?area=sistema', label: 'Sistema', icon: ICON.chart,  access: 'super_admin' },
  ] },
]
