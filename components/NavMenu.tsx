'use client'
import Link from 'next/link'
import { usePathname, useSearchParams } from 'next/navigation'
import { useEffect, useState } from 'react'
import { useProfile } from '@/hooks/useProfile'
import { CONFIG } from '@/lib/config'
import { papelVePendencias } from '@/lib/pendencias'
import { NAV_EXTRA, NAV_GROUPS, NAV_HOME, type NavItem } from '@/lib/nav'

const OPEN_KEY = 'gestao_nav_open'

function Icon({ d }: { d: string }) {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
      <path d={d} />
    </svg>
  )
}

const rowStyle = (active: boolean, indent = false): React.CSSProperties => ({
  display: 'flex', alignItems: 'center', gap: '12px', width: '100%', position: 'relative',
  padding: indent ? '9px 16px 9px 28px' : '10px 16px',
  textDecoration: 'none', cursor: 'pointer', textAlign: 'left',
  fontSize: '13px', fontWeight: active ? 600 : 400, whiteSpace: 'nowrap',
  color: active ? 'var(--text-1)' : 'var(--text-2)',
  background: active ? 'var(--brand-dim)' : 'transparent',
  border: 'none', borderLeft: active ? '3px solid var(--brand)' : '3px solid transparent',
})

type Props = {
  onNavigate?: () => void
  collapsed?: boolean
  onExpand?: () => void
  pendenciasCount?: number
}

export function NavMenu({ onNavigate, collapsed = false, onExpand, pendenciasCount = 0 }: Props) {
  const pathname = usePathname()
  const area = useSearchParams().get('area') || 'estoque'
  const { profile, isAdmin } = useProfile()
  const [open, setOpen] = useState<Record<string, boolean>>({})

  useEffect(() => {
    try { setOpen(JSON.parse(localStorage.getItem(OPEN_KEY) || '{}')) } catch {}
  }, [])

  const isSuperAdmin = profile?.role === 'super_admin'
  const isMainChurch = profile?.church_id === CONFIG.POIEMA_BNU_ID

  const visible = (item: NavItem) =>
    (!item.access || (item.access === 'admin' ? isAdmin : item.access === 'operator' ? papelVePendencias(profile?.role) : isSuperAdmin)) &&
    (!item.mainChurchOnly || isMainChurch)

  function isActive(item: NavItem) {
    if (item.external) return false
    const [path, query] = item.href.split('?')
    if (query) return pathname === path && query === 'area=' + area
    return pathname === path || pathname.startsWith(path + '/')
  }

  function toggle(id: string, value: boolean) {
    const next = { ...open, [id]: value }
    setOpen(next)
    localStorage.setItem(OPEN_KEY, JSON.stringify(next))
  }

  function renderItem(item: NavItem, indent: boolean) {
    const active = isActive(item)
    const inner = <><span style={{ display: 'flex', color: active ? 'var(--brand-light)' : 'var(--text-3)' }}><Icon d={item.icon} /></span>{!collapsed && item.label}{item.href === '/pendencias' && pendenciasCount > 0 && (
      <span aria-label={`${pendenciasCount} pendências vencidas ou de hoje`} style={collapsed ? { position: 'absolute', top: 6, right: 10, width: 8, height: 8, borderRadius: '50%', background: 'var(--empty)' } : { marginLeft: 'auto', minWidth: 18, height: 18, padding: '0 5px', borderRadius: 99, background: 'var(--empty)', color: '#fff', fontSize: 10, fontWeight: 700, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>{collapsed ? null : (pendenciasCount > 99 ? '99+' : pendenciasCount)}</span>
    )}</>
    if (item.external) {
      return <a key={item.href} href={item.href} target="_blank" rel="noopener noreferrer" onClick={onNavigate} style={rowStyle(false, indent)}>{inner}</a>
    }
    return <Link key={item.href} href={item.href} onClick={onNavigate} title={collapsed ? item.label : undefined} aria-current={active ? 'page' : undefined} style={rowStyle(active, indent)}>{inner}</Link>
  }

  return (
    <nav aria-label="Navegação principal" style={{ padding: '8px 0' }}>
      {renderItem(NAV_HOME, false)}
      {NAV_EXTRA.filter(visible).map(item => renderItem(item, false))}
      {NAV_GROUPS.map(group => {
        const items = group.items.filter(visible)
        if (items.length === 0) return null
        const hasActive = items.some(isActive)
        const isOpen = open[group.id] ?? hasActive
        return (
          <div key={group.id} style={{ borderTop: '1px solid var(--border)' }}>
            <button
              type="button"
              title={collapsed ? group.label : undefined}
              aria-label={group.label}
              aria-expanded={!collapsed && isOpen}
              onClick={() => { if (collapsed) { toggle(group.id, true); onExpand?.() } else toggle(group.id, !isOpen) }}
              style={{ ...rowStyle(collapsed && hasActive), fontWeight: 600 }}
            >
              <span style={{ display: 'flex', color: hasActive ? 'var(--brand-light)' : 'var(--text-3)' }}><Icon d={group.icon} /></span>
              {!collapsed && <>
                <span style={{ flex: 1 }}>{group.label}</span>
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="var(--text-3)" strokeWidth="2" style={{ transform: isOpen ? 'rotate(180deg)' : 'none', transition: 'transform 0.15s' }}><path d="M19 9l-7 7-7-7" /></svg>
              </>}
            </button>
            {!collapsed && isOpen && items.map(item => renderItem(item, true))}
          </div>
        )
      })}
    </nav>
  )
}
