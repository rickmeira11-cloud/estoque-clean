'use client'
import Link from 'next/link'
import Image from 'next/image'
import { usePathname } from 'next/navigation'
import { useState, useRef, useEffect, Suspense } from 'react'
import { NavMenu } from '@/components/NavMenu'
import { createClient } from '@/lib/supabase/client'
import { useProfile } from '@/hooks/useProfile'
import { useStockAlerts } from '@/hooks/useStockAlerts'
import { usePushNotifications } from '@/hooks/usePushNotifications'
import { usePendenciasCount } from '@/hooks/usePendenciasCount'

const COLLAPSED_KEY = 'gestao_nav_collapsed'

export function TopNav() {
  const pathname = usePathname()
  const { profile, theme, setTheme } = useProfile()
  const { alerts, expiryAlerts, count, hasAlerts } = useStockAlerts()
  const { subscribed, requestPermission } = usePushNotifications()
  const pendenciasCount = usePendenciasCount(profile)
  const [menuOpen,     setMenuOpen]     = useState(false)
  const [userOpen,     setUserOpen]     = useState(false)
  const [alertOpen,    setAlertOpen]    = useState(false)
  const [collapsed,    setCollapsed]    = useState(false)
  const menuRef          = useRef<HTMLDivElement>(null)
  const userRef          = useRef<HTMLDivElement>(null)
  const alertRef         = useRef<HTMLDivElement>(null)
  const mobileAlertRef   = useRef<HTMLDivElement>(null)

  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (menuRef.current         && !menuRef.current.contains(e.target as Node))         setMenuOpen(false)
      if (userRef.current         && !userRef.current.contains(e.target as Node))         setUserOpen(false)
      // Fecha alertas se o clique foi fora de ambos os sinos (desktop e mobile)
      if (
        alertRef.current         && !alertRef.current.contains(e.target as Node) &&
        mobileAlertRef.current   && !mobileAlertRef.current.contains(e.target as Node)
      ) setAlertOpen(false)
    }
    document.addEventListener('mousedown', handleClick)
    return () => document.removeEventListener('mousedown', handleClick)
  }, [])

  useEffect(() => { setMenuOpen(false); setAlertOpen(false) }, [pathname])

  useEffect(() => { setCollapsed(localStorage.getItem(COLLAPSED_KEY) === '1') }, [])
  // O CSS usa o atributo para ajustar a largura da barra e a margem do conteúdo
  useEffect(() => { document.documentElement.dataset.nav = collapsed ? 'collapsed' : 'expanded' }, [collapsed])

  function changeCollapsed(value: boolean) {
    setCollapsed(value)
    localStorage.setItem(COLLAPSED_KEY, value ? '1' : '0')
  }

  const churchName = profile?.church?.name || ''
  const churchLogo = profile?.church?.logo_url || null

  async function logout() {
    await createClient().auth.signOut()
    localStorage.removeItem('gestoque_active_church')
    window.location.href = '/login'
  }

  return (
    <>
    <header style={{position:'fixed',top:0,left:0,right:0,zIndex:50,height:'var(--topbar-h)',background:'var(--bg-nav)',backdropFilter:'blur(20px)',borderBottom:'1px solid var(--border)'}}>
      <div style={{display:'flex',alignItems:'center',height:'100%',padding:'0 20px',gap:'8px'}}>

        {/* Hamburguer mobile — antes do logo */}
        <button onClick={() => setMenuOpen(o => !o)} className="mobile-menu-btn" style={{width:'34px',height:'34px',borderRadius:'var(--radius-sm)',background:'transparent',border:'none',cursor:'pointer',display:'flex',flexDirection:'column',alignItems:'center',justifyContent:'center',gap:'4px',flexShrink:0,marginRight:'4px'}}>
          <span style={{width:'16px',height:'2px',background:'var(--text-2)',borderRadius:'2px',transition:'all 0.2s',transform:menuOpen?'rotate(45deg) translate(0px,6px)':'none'}}/>
          <span style={{width:'16px',height:'2px',background:'var(--text-2)',borderRadius:'2px',transition:'all 0.2s',opacity:menuOpen?0:1}}/>
          <span style={{width:'16px',height:'2px',background:'var(--text-2)',borderRadius:'2px',transition:'all 0.2s',transform:menuOpen?'rotate(-45deg) translate(0px,-6px)':'none'}}/>
        </button>

        {/* Logo */}
        <Link href="/dashboard" style={{display:'flex',alignItems:'center',gap:'10px',textDecoration:'none',marginRight:'12px',flexShrink:0}}>
          <div style={{width:'30px',height:'30px',borderRadius:'8px',flexShrink:0,background:'#111827',border:'1px solid var(--border-md)',display:'flex',alignItems:'center',justifyContent:'center',padding:churchLogo?'0':'5px',overflow:'hidden'}}>
            {churchLogo
              ? <img src={churchLogo} alt={churchName || 'Igreja'} style={{width:'100%',height:'100%',objectFit:'cover'}}/>
              : <Image src="/logo.png" alt="Poiema" width={20} height={20} style={{objectFit:'contain',filter:'brightness(0) invert(1) opacity(0.85)'}}/>}
          </div>
          <div>
            <div style={{display:'flex',alignItems:'center',gap:'6px'}}>
              <span style={{fontSize:'13px',fontWeight:'600',color:'var(--brand-light)',lineHeight:1,letterSpacing:'-0.01em'}}>{churchName}</span>
            </div>
            <div style={{fontSize:'10px',color:'var(--text-3)',marginTop:'3px'}}>Gestão</div>
          </div>
        </Link>

        <div className="desktop-nav" style={{flex:1}}/>

        {/* Toggle tema desktop */}
        <button onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')} className="desktop-nav" title={theme === 'dark' ? 'Mudar para modo claro' : 'Mudar para modo escuro'} style={{width:'34px',height:'34px',borderRadius:'var(--radius-sm)',background:'transparent',border:'1px solid var(--border-md)',cursor:'pointer',display:'flex',alignItems:'center',justifyContent:'center',transition:'all 0.15s',color:'var(--text-3)',flexShrink:0}}>
          {theme === 'dark'
            ? <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="5"/><path d="M12 1v2M12 21v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M1 12h2M21 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42"/></svg>
            : <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round"><path d="M21 12.79A9 9 0 1111.21 3 7 7 0 0021 12.79z"/></svg>
          }
        </button>

        {/* Alertas desktop */}
        <div ref={alertRef} style={{position:'relative'}} className="desktop-nav">
          <button onClick={() => setAlertOpen(o => !o)} style={{position:'relative',width:'34px',height:'34px',borderRadius:'var(--radius-sm)',background:alertOpen?'var(--bg-3)':'transparent',border:'1px solid var(--border-md)',cursor:'pointer',display:'flex',alignItems:'center',justifyContent:'center',transition:'all 0.15s'}}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke={hasAlerts ? 'var(--low)' : 'var(--text-3)'} strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round"><path d="M18 8A6 6 0 006 8c0 7-3 9-3 9h18s-3-2-3-9M13.73 21a2 2 0 01-3.46 0"/></svg>
            {hasAlerts && <span style={{position:'absolute',top:'-4px',right:'-4px',width:'16px',height:'16px',borderRadius:'50%',background:'var(--empty)',fontSize:'9px',fontWeight:'700',color:'#fff',display:'flex',alignItems:'center',justifyContent:'center',border:'2px solid var(--bg)'}}>{count > 9 ? '9+' : count}</span>}
          </button>
          {alertOpen && (
            <div className="slide-down" style={{position:'absolute',top:'calc(100% + 8px)',right:0,background:'var(--bg-2)',border:'1px solid var(--border-md)',borderRadius:'var(--radius)',minWidth:'300px',maxWidth:'340px',overflow:'hidden',zIndex:100}}>
              <div style={{padding:'10px 14px',borderBottom:'1px solid var(--border)',fontSize:'12px',fontWeight:'600',color:'var(--text-1)'}}>Alertas</div>
              {alerts.length === 0 && expiryAlerts.length === 0 ? (
                <div style={{padding:'20px',textAlign:'center',fontSize:'13px',color:'var(--text-3)'}}>Tudo em ordem ✓</div>
              ) : (
                <>
                  {alerts.map(a => (
                    <div key={a.id} style={{padding:'10px 14px',borderBottom:'1px solid var(--border)',display:'flex',justifyContent:'space-between',alignItems:'center'}}>
                      <div><div style={{fontSize:'13px',fontWeight:'500',color:'var(--text-1)'}}>{a.name}</div><div style={{fontSize:'11px',color:'var(--text-3)'}}>{a.category||'—'} · {a.quantity} (mín {a.min_stock})</div></div>
                      <span style={{fontSize:'11px',padding:'2px 8px',borderRadius:'99px',background:'var(--empty-dim)',color:'var(--empty)',fontWeight:'500',flexShrink:0,marginLeft:'8px'}}>{a.quantity===0?'Zerado':'Baixo'}</span>
                    </div>
                  ))}
                  {expiryAlerts.map(a => (
                    <div key={a.id+'-exp'} style={{padding:'10px 14px',borderBottom:'1px solid var(--border)',display:'flex',justifyContent:'space-between',alignItems:'center'}}>
                      <div><div style={{fontSize:'13px',fontWeight:'500',color:'var(--text-1)'}}>{a.name}</div><div style={{fontSize:'11px',color:'var(--text-3)'}}>{a.category||'—'} · vence em {a.daysUntilExpiry}d</div></div>
                      <span style={{fontSize:'11px',padding:'2px 8px',borderRadius:'99px',background:'var(--low-dim)',color:'var(--low)',fontWeight:'500',flexShrink:0,marginLeft:'8px'}}>{(a.daysUntilExpiry||0)<0?'Vencido':'Expirando'}</span>
                    </div>
                  ))}
                  <Link href="/relatorios" style={{display:'block',padding:'10px 14px',fontSize:'12px',color:'var(--brand-light)',textDecoration:'none',textAlign:'center'}} onClick={() => setAlertOpen(false)}>Ver relatório completo →</Link>
                </>
              )}
            </div>
          )}
        </div>

        {/* User dropdown desktop */}
        <div ref={userRef} style={{position:'relative'}} className="desktop-nav">
          <button onClick={() => setUserOpen(o => !o)} style={{display:'flex',alignItems:'center',gap:'8px',padding:'5px 10px 5px 6px',borderRadius:'99px',background:userOpen?'var(--bg-3)':'transparent',border:'1px solid var(--border-md)',cursor:'pointer',transition:'all 0.15s'}}>
            <div style={{width:'24px',height:'24px',borderRadius:'50%',background:'var(--brand-dim)',display:'flex',alignItems:'center',justifyContent:'center',fontSize:'10px',fontWeight:'600',color:'var(--brand-light)',flexShrink:0}}>
              {(profile?.name||profile?.email||'?').charAt(0).toUpperCase()}
            </div>
            <span style={{fontSize:'12px',color:'var(--text-2)',maxWidth:'100px',overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap'}}>{profile?.name||profile?.email}</span>
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="var(--text-3)" strokeWidth="2"><path d="M19 9l-7 7-7-7"/></svg>
          </button>
          {userOpen && (
            <div className="slide-down" style={{position:'absolute',top:'calc(100% + 8px)',right:0,background:'var(--bg-2)',border:'1px solid var(--border-md)',borderRadius:'var(--radius)',minWidth:'210px',overflow:'hidden',zIndex:100}}>
              <div style={{padding:'12px 14px',borderBottom:'1px solid var(--border)'}}>
                <div style={{fontSize:'13px',fontWeight:'500',color:'var(--text-1)'}}>{profile?.name||'(sem nome)'}</div>
                <div style={{fontSize:'11px',color:'var(--text-3)',marginTop:'2px'}}>{profile?.email}</div>
                <div style={{display:'flex',alignItems:'center',gap:'6px',marginTop:'6px',flexWrap:'wrap'}}>
                  <span style={{fontSize:'10px',padding:'2px 8px',borderRadius:'99px',background:'var(--brand-dim)',color:'var(--brand-light)',fontWeight:'500'}}>
                    {{super_admin:'Super Admin',admin:'Admin',operator:'Operador',viewer:'Visualizador'}[profile?.role||'operator']}
                  </span>
                  {churchName && <span style={{fontSize:'10px',padding:'2px 8px',borderRadius:'99px',background:'var(--bg-3)',color:'var(--text-3)',border:'1px solid var(--border)'}}>{churchName}</span>}
                </div>
              </div>
              {profile?.churches && profile.churches.length > 1 && (
                <button onClick={() => { setUserOpen(false); window.location.href = '/selecionar-igreja' }} style={{width:'100%',padding:'10px 14px',background:'transparent',border:'none',borderBottom:'1px solid var(--border)',cursor:'pointer',textAlign:'left',display:'flex',alignItems:'center',gap:'8px',fontSize:'13px',color:'var(--text-2)',transition:'background 0.1s'}}
                  onMouseEnter={e=>e.currentTarget.style.background='var(--bg-3)'}
                  onMouseLeave={e=>e.currentTarget.style.background='transparent'}>
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M3 9l9-7 9 7v11a2 2 0 01-2 2H5a2 2 0 01-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>
                  Selecionar Igreja
                </button>
              )}
              <button onClick={() => { setUserOpen(false); window.location.href = '/trocar-senha' }} style={{width:'100%',padding:'10px 14px',background:'transparent',border:'none',borderBottom:'1px solid var(--border)',cursor:'pointer',textAlign:'left',display:'flex',alignItems:'center',gap:'8px',fontSize:'13px',color:'var(--text-2)'}}
                onMouseEnter={e=>e.currentTarget.style.background='var(--bg-3)'}
                onMouseLeave={e=>e.currentTarget.style.background='transparent'}>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0110 0v4"/></svg>
                Trocar senha
              </button>
              {!subscribed && (
          <button onClick={requestPermission} style={{width:'100%',padding:'10px 16px',background:'transparent',border:'none',borderBottom:'1px solid var(--border)',cursor:'pointer',textAlign:'left',display:'flex',alignItems:'center',gap:'12px',color:'var(--brand-light)',transition:'background 0.1s'}}
            onMouseEnter={e=>e.currentTarget.style.background='var(--bg-3)'}
            onMouseLeave={e=>e.currentTarget.style.background='transparent'}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M18 8A6 6 0 006 8c0 7-3 9-3 9h18s-3-2-3-9M13.73 21a2 2 0 01-3.46 0"/></svg>
            <span style={{fontSize:'14px'}}>Ativar notificações</span>
          </button>
        )}
        <button onClick={logout} style={{width:'100%',padding:'10px 14px',background:'transparent',border:'none',cursor:'pointer',textAlign:'left',display:'flex',alignItems:'center',gap:'8px',fontSize:'13px',color:'var(--empty)',transition:'background 0.1s'}}
                onMouseEnter={e=>e.currentTarget.style.background='var(--bg-3)'}
                onMouseLeave={e=>e.currentTarget.style.background='transparent'}>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4M16 17l5-5-5-5M21 12H9"/></svg>
                Sair da conta
              </button>
            </div>
          )}
        </div>

        {/* Mobile — sino + hamburguer direita */}
        <div style={{display:'flex',alignItems:'center',gap:'8px',marginLeft:'auto'}} className="mobile-menu-btn">
          {/* Toggle tema mobile */}
          <button onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
            title={theme === 'dark' ? 'Mudar para modo claro' : 'Mudar para modo escuro'}
            style={{width:'34px',height:'34px',borderRadius:'var(--radius-sm)',background:'transparent',border:'1px solid var(--border-md)',cursor:'pointer',display:'flex',alignItems:'center',justifyContent:'center',color:'var(--text-3)',flexShrink:0}}>
            {theme === 'dark'
              ? <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/></svg>
              : <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round"><path d="M21 12.79A9 9 0 1111.21 3 7 7 0 0021 12.79z"/></svg>
            }
          </button>
          {/* Sino mobile */}
          <div ref={mobileAlertRef} style={{position:'relative'}}>
            <button onClick={() => setAlertOpen(o => !o)} style={{position:'relative',width:'34px',height:'34px',borderRadius:'var(--radius-sm)',background:alertOpen?'var(--bg-3)':'var(--bg-2)',border:'1px solid var(--border-md)',display:'flex',alignItems:'center',justifyContent:'center',cursor:'pointer'}}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke={hasAlerts ? 'var(--low)' : 'var(--text-3)'} strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round"><path d="M18 8A6 6 0 006 8c0 7-3 9-3 9h18s-3-2-3-9M13.73 21a2 2 0 01-3.46 0"/></svg>
              {hasAlerts && <span style={{position:'absolute',top:'-4px',right:'-4px',width:'16px',height:'16px',borderRadius:'50%',background:'var(--empty)',fontSize:'9px',fontWeight:'700',color:'#fff',display:'flex',alignItems:'center',justifyContent:'center',border:'2px solid var(--bg)'}}>{count > 9 ? '9+' : count}</span>}
            </button>
            {alertOpen && (
              <div className="slide-down" style={{position:'fixed',top:'52px',right:'8px',left:'8px',background:'var(--bg-2)',border:'1px solid var(--border-md)',borderRadius:'var(--radius)',overflow:'hidden',zIndex:200,maxHeight:'70vh',overflowY:'auto'}}>
                <div style={{padding:'10px 14px',borderBottom:'1px solid var(--border)',fontSize:'12px',fontWeight:'600',color:'var(--text-1)'}}>Alertas</div>
                {alerts.map(a => (
                  <div key={a.id} style={{padding:'10px 14px',borderBottom:'1px solid var(--border)',display:'flex',justifyContent:'space-between',alignItems:'center'}}>
                    <div><div style={{fontSize:'13px',fontWeight:'500',color:'var(--text-1)'}}>{a.name}</div><div style={{fontSize:'11px',color:'var(--text-3)'}}>{a.category||'—'} · {a.quantity} (mín {a.min_stock})</div></div>
                    <span style={{fontSize:'11px',padding:'2px 8px',borderRadius:'99px',background:'var(--empty-dim)',color:'var(--empty)',fontWeight:'500',flexShrink:0,marginLeft:'8px'}}>{a.quantity===0?'Zerado':'Baixo'}</span>
                  </div>
                ))}
                {expiryAlerts.map(a => (
                  <div key={a.id+'-exp'} style={{padding:'10px 14px',borderBottom:'1px solid var(--border)',display:'flex',justifyContent:'space-between',alignItems:'center'}}>
                    <div><div style={{fontSize:'13px',fontWeight:'500',color:'var(--text-1)'}}>{a.name}</div><div style={{fontSize:'11px',color:'var(--text-3)'}}>{a.category||'—'} · vence em {a.daysUntilExpiry}d</div></div>
                    <span style={{fontSize:'11px',padding:'2px 8px',borderRadius:'99px',background:'var(--low-dim)',color:'var(--low)',fontWeight:'500',flexShrink:0,marginLeft:'8px'}}>{(a.daysUntilExpiry||0)<0?'Vencido':'Expirando'}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

      </div>
    </header>

    {/* Barra lateral desktop */}
    <aside className="side-nav">
      <div style={{flex:1,overflowY:'auto',overflowX:'hidden'}}>
        <Suspense fallback={null}>
          <NavMenu collapsed={collapsed} onExpand={() => changeCollapsed(false)} pendenciasCount={pendenciasCount}/>
        </Suspense>
      </div>
      <button type="button" onClick={() => changeCollapsed(!collapsed)} aria-label={collapsed ? 'Expandir menu' : 'Recolher menu'} title={collapsed ? 'Expandir menu' : 'Recolher menu'} style={{display:'flex',alignItems:'center',justifyContent:collapsed?'center':'flex-end',padding:'12px 16px',background:'transparent',border:'none',borderTop:'1px solid var(--border)',cursor:'pointer',color:'var(--text-3)'}}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d={collapsed ? 'M9 5l7 7-7 7' : 'M15 19l-7-7 7-7'}/></svg>
      </button>
    </aside>

    {/* Sidebar mobile overlay */}
    {menuOpen && (
      <div onClick={() => setMenuOpen(false)} style={{position:'fixed',inset:0,background:'var(--overlay)',zIndex:300,backdropFilter:'blur(2px)'}} className="mobile-menu-btn"/>
    )}

    {/* Sidebar mobile painel */}
    <div className="mobile-menu-btn" style={{position:'fixed',top:0,left:0,bottom:0,width:'280px',background:'var(--bg-2)',zIndex:301,transform:menuOpen?'translateX(0)':'translateX(-100%)',transition:'transform 0.25s cubic-bezier(0.4,0,0.2,1)',display:'flex',flexDirection:'column'}}>

      {/* Links com scroll */}
      <div style={{flex:1,overflowY:'auto'}}>
        <Suspense fallback={null}>
          <NavMenu onNavigate={() => setMenuOpen(false)} pendenciasCount={pendenciasCount}/>
        </Suspense>
      </div>

      {/* Footer sidebar */}
      <div style={{borderTop:'1px solid var(--border)',padding:'8px 0'}}>
        <div style={{padding:'10px 16px 6px',display:'flex',alignItems:'center',gap:'10px'}}>
          <div style={{width:'32px',height:'32px',borderRadius:'50%',background:'var(--brand-dim)',display:'flex',alignItems:'center',justifyContent:'center',fontSize:'13px',fontWeight:'700',color:'var(--brand-light)',flexShrink:0}}>
            {(profile?.name||profile?.email||'?').charAt(0).toUpperCase()}
          </div>
          <div style={{minWidth:0}}>
            <div style={{fontSize:'12px',fontWeight:'600',color:'var(--text-1)',overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap'}}>{profile?.name||profile?.email}</div>
            <div style={{fontSize:'10px',color:'var(--brand-light)',marginTop:'1px'}}>{churchName}</div>
          </div>
        </div>
        {profile?.churches && profile.churches.length > 1 && (
          <button onClick={() => { setMenuOpen(false); window.location.href = '/selecionar-igreja' }} style={{width:'100%',padding:'10px 16px',background:'transparent',border:'none',cursor:'pointer',textAlign:'left',display:'flex',alignItems:'center',gap:'12px',color:'var(--text-2)',transition:'background 0.1s'}}
            onMouseEnter={e=>e.currentTarget.style.background='var(--bg-3)'}
            onMouseLeave={e=>e.currentTarget.style.background='transparent'}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M3 9l9-7 9 7v11a2 2 0 01-2 2H5a2 2 0 01-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>
            <span style={{fontSize:'14px'}}>Selecionar Igreja</span>
          </button>
        )}
        {!subscribed && (
          <button onClick={() => { setMenuOpen(false); requestPermission() }} style={{width:'100%',padding:'10px 16px',background:'transparent',border:'none',cursor:'pointer',textAlign:'left',display:'flex',alignItems:'center',gap:'12px',color:'var(--brand-light)'}}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M18 8A6 6 0 006 8c0 7-3 9-3 9h18s-3-2-3-9M13.73 21a2 2 0 01-3.46 0"/></svg>
            <span style={{fontSize:'14px'}}>Ativar notificações</span>
          </button>
        )}
        <button onClick={() => { setMenuOpen(false); window.location.href = '/trocar-senha' }} style={{width:'100%',padding:'10px 16px',background:'transparent',border:'none',cursor:'pointer',textAlign:'left',display:'flex',alignItems:'center',gap:'12px',color:'var(--text-2)'}}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0110 0v4"/></svg>
          <span style={{fontSize:'14px'}}>Trocar senha</span>
        </button>
        <button onClick={logout} style={{width:'100%',padding:'10px 16px',background:'transparent',border:'none',cursor:'pointer',textAlign:'left',display:'flex',alignItems:'center',gap:'12px',color:'var(--empty)',transition:'background 0.1s'}}
          onMouseEnter={e=>e.currentTarget.style.background='var(--bg-3)'}
          onMouseLeave={e=>e.currentTarget.style.background='transparent'}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4M16 17l5-5-5-5M21 12H9"/></svg>
          <span style={{fontSize:'14px'}}>Sair da conta</span>
        </button>
      </div>
    </div>
    </>
  )
}
