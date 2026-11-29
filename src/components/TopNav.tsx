import { useEffect, useRef, useState } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import { TABS, usePriorityTabs } from '../lib/nav'

/**
 * Barre du haut. Sur grand écran tous les onglets sont visibles.
 * Sur petit écran, seuls les onglets prioritaires (3 max, choisis dans Réglages) restent ;
 * les autres et Réglages passent dans le menu ☰.
 */
export function TopNav() {
  const priority = usePriorityTabs()
  const [open, setOpen] = useState(false)
  const { pathname } = useLocation()
  const wrapRef = useRef<HTMLDivElement>(null)

  const extra = TABS.filter((t) => !priority.includes(t.id))
  const inMenu = [...extra.map((t) => t.path), '/reglages']
  const menuActive = inMenu.some((p) => pathname === p || pathname.startsWith(`${p}/`))

  // Ferme le menu quand on choisit une page, qu'on touche ailleurs ou qu'on appuie sur Échap.
  useEffect(() => {
    if (!open) return
    const onDown = (e: PointerEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  return (
    <nav className="topnav">
      <span className="brand">OPTCG Collection</span>
      {TABS.map((t) => (
        <NavLink key={t.id} to={t.path} className={priority.includes(t.id) ? undefined : 'nav-extra'}>
          {t.label}
        </NavLink>
      ))}
      <NavLink to="/reglages" className="nav-extra">
        Réglages
      </NavLink>
      <div className="nav-menu" ref={wrapRef}>
        <button
          type="button"
          className={`nav-burger${menuActive ? ' active' : ''}`}
          aria-label="Plus d'onglets"
          aria-expanded={open}
          onClick={() => setOpen((o) => !o)}
        >
          ☰
        </button>
        {open && (
          <div className="nav-dropdown" role="menu">
            {extra.map((t) => (
              <NavLink key={t.id} to={t.path} role="menuitem" onClick={() => setOpen(false)}>
                {t.label}
              </NavLink>
            ))}
            <NavLink to="/reglages" role="menuitem" onClick={() => setOpen(false)}>
              ⚙︎ Réglages
            </NavLink>
          </div>
        )}
      </div>
    </nav>
  )
}
