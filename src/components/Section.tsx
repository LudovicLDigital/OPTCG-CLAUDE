import type { ReactNode } from 'react'

/**
 * Section repliable : un clic sur le titre la range ou la déplie.
 * L'état ouvert/fermé est géré par le parent (pour pouvoir le mémoriser et rouvrir une section depuis un bouton).
 */
export function Section({ id, title, extra, aside, open, onToggle, children }: { id: string; title: ReactNode; extra?: ReactNode; aside?: ReactNode; open: boolean; onToggle: () => void; children: ReactNode }) {
  return (
    <section id={id} className={`fold ${open ? 'open' : 'closed'}`}>
      <div className="fold-head">
        <h2>
          <button type="button" className="fold-toggle" aria-expanded={open} aria-controls={`${id}-body`} onClick={onToggle}>
            <span className="fold-chevron" aria-hidden="true">
              ▸
            </span>
            <span className="fold-label">
              <span className="fold-title">{title}</span>
              {extra && <span className="fold-extra">{extra}</span>}
            </span>
          </button>
        </h2>
        {open && aside}
      </div>
      {open && (
        <div id={`${id}-body`} className="fold-body">
          {children}
        </div>
      )}
    </section>
  )
}
