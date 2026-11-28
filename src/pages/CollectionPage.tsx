import { useDeferredValue, useMemo, useState } from 'react'
import type { CardIndex } from '../lib/cards'
import { CATEGORY_FR, CATEGORY_ORDER, COLORS, COLOR_FR } from '../lib/cards'
import { changeQty, importToCollection } from '../lib/db'
import { useCollection, usePref } from '../lib/hooks'
import type { Card } from '../lib/types'
import { CardImage, ColorDot, CardMeta, ProgressBar, QtyStepper } from '../components/CardView'
import { setCompletion } from '../lib/setCompletion'
import { variantLabel } from '../lib/deck'
import { ImportDialog } from '../components/ImportDialog'

const PAGE = 120

export function CollectionPage({ index }: { index: CardIndex }) {
  const { byId, byCode, entries } = useCollection()
  const [query, setQuery] = useState('')
  const q = useDeferredValue(query.trim().toLowerCase())
  const [color, setColor] = usePref<string>('col.color', '')
  const [set, setSet] = usePref<string>('col.set', '')
  const [category, setCategory] = usePref<string>('col.category', '')
  const [ownedOnly, setOwnedOnly] = usePref('col.owned', false)
  const [missingOnly, setMissingOnly] = useState(false)
  const [showVariants, setShowVariants] = usePref('col.variants', false)
  const [view, setView] = usePref<'grid' | 'list'>('col.view', 'grid')
  const [limit, setLimit] = useState(PAGE)
  const [importing, setImporting] = useState(false)

  const sets = useMemo(() => [...new Set(index.all.map((c) => c.set))].sort(setSort), [index])

  const filtered = useMemo(() => {
    return index.all.filter((c) => {
      if (!showVariants && c.variant !== 0) return false
      if (color && !c.colors.includes(color)) return false
      if (set && c.set !== set) return false
      if (category && c.category !== category) return false
      const has = showVariants ? byId[c.id] : byCode[c.code]
      if (ownedOnly && !has) return false
      if (missingOnly && has) return false
      if (q && !`${c.code} ${c.name} ${c.types.join(' ')}`.toLowerCase().includes(q)) return false
      return true
    })
  }, [index, showVariants, color, set, category, ownedOnly, missingOnly, q, byId, byCode])

  const setComp = useMemo(() => (set ? setCompletion(index.all, set, byCode, byId, showVariants) : null), [set, index, byCode, byId, showVariants])

  const totalCopies = entries.reduce((s, e) => s + e.qty, 0)
  const distinct = Object.keys(byCode).length

  return (
    <section>
      <header className="page-head">
        <div>
          <h1>Collection</h1>
          <p className="muted small">
            {distinct} cartes différentes · {totalCopies} exemplaires
          </p>
        </div>
        <button className="btn primary" onClick={() => setImporting(true)}>
          Importer une liste
        </button>
      </header>

      <div className="filters">
        <input className="input grow" type="search" placeholder="Nom, code ou type (ex. Luffy, OP01-024, Straw Hat)" value={query} onChange={(e) => setQuery(e.target.value)} />
        <select className="input" value={color} onChange={(e) => setColor(e.target.value)} aria-label="Couleur">
          <option value="">Toutes couleurs</option>
          {COLORS.map((c) => (
            <option key={c} value={c}>
              {COLOR_FR[c]}
            </option>
          ))}
        </select>
        <select className="input" value={set} onChange={(e) => setSet(e.target.value)} aria-label="Extension">
          <option value="">Toutes extensions</option>
          {sets.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
        <select className="input" value={category} onChange={(e) => setCategory(e.target.value)} aria-label="Catégorie">
          <option value="">Toutes catégories</option>
          {CATEGORY_ORDER.map((c) => (
            <option key={c} value={c}>
              {CATEGORY_FR[c]}
            </option>
          ))}
        </select>
        <label className="toggle">
          <input type="checkbox" checked={ownedOnly} onChange={(e) => setOwnedOnly(e.target.checked)} /> Possédées
        </label>
        <label className="toggle">
          <input type="checkbox" checked={showVariants} onChange={(e) => setShowVariants(e.target.checked)} /> Parallèles
        </label>
        <div className="segmented" role="group" aria-label="Affichage">
          <button className={view === 'grid' ? 'on' : ''} onClick={() => setView('grid')}>
            Grille
          </button>
          <button className={view === 'list' ? 'on' : ''} onClick={() => setView('list')}>
            Liste
          </button>
        </div>
      </div>

      {setComp && (
        <div className="set-completion">
          <div className="row between">
            <strong>
              {set} : {setComp.percent}%
            </strong>
            <span className="muted small">
              {setComp.owned}/{setComp.total} {showVariants ? 'versions' : 'cartes'} · {setComp.missing} manquante{setComp.missing > 1 ? 's' : ''}
            </span>
          </div>
          <ProgressBar percent={setComp.percent} />
          <div className="row between">
            <span className="muted small">Playsets (4 exemplaires, 1 pour les leaders) : {setComp.playsetPercent}%</span>
            <label className="toggle">
              <input type="checkbox" checked={missingOnly} onChange={(e) => setMissingOnly(e.target.checked)} /> Manquantes seulement
            </label>
          </div>
        </div>
      )}

      <p className="muted small">{filtered.length} résultats</p>

      <div className={view === 'grid' ? 'card-grid' : 'card-list'}>
        {filtered.slice(0, limit).map((card) => (
          <CollectionItem key={card.id} card={card} view={view} qty={byId[card.id] ?? 0} totalForCode={byCode[card.code] ?? 0} showVariants={showVariants} />
        ))}
      </div>
      {filtered.length > limit && (
        <div className="row center">
          <button className="btn" onClick={() => setLimit((l) => l + PAGE)}>
            Afficher plus ({filtered.length - limit} restantes)
          </button>
        </div>
      )}

      {importing && (
        <ImportDialog
          title="Importer dans la collection"
          confirmLabel="Ajouter à la collection"
          index={index}
          allowReplace
          onClose={() => setImporting(false)}
          onConfirm={(entries, { mode }) => importToCollection(entries, mode)}
        />
      )}
    </section>
  )
}

function CollectionItem({ card, view, qty, totalForCode, showVariants }: { card: Card; view: 'grid' | 'list'; qty: number; totalForCode: number; showVariants: boolean }) {
  const others = totalForCode - qty
  const extra = !showVariants && others > 0 ? <span className="badge" title="Exemplaires en version parallèle">+{others} para.</span> : null
  const stepper = <QtyStepper qty={qty} label={`Quantité de ${card.name}`} onChange={(d) => changeQty(card.id, d)} />

  if (view === 'list') {
    return (
      <div className={`list-row ${totalForCode ? 'owned' : ''}`}>
        <ColorDot colors={card.colors} />
        <code>{card.code}</code>
        <div className="grow row-text">
          <span className="row-name">
            {card.name} {card.variant > 0 && <span className="badge">{variantLabel(card)}</span>} {extra}
          </span>
          <CardMeta card={card} />
        </div>
        {stepper}
      </div>
    )
  }
  return (
    <div className={`tile ${totalForCode ? 'owned' : 'not-owned'}`}>
      <CardImage card={card} />
      <div className="tile-foot">
        <div className="small ellipsis" title={card.name}>
          <code>{card.code}</code> {card.variant > 0 && <span className="badge">P{card.variant}</span>} {extra}
        </div>
        {stepper}
      </div>
    </div>
  )
}

/** Ordre des extensions : OP, EB, PRB, ST, puis le reste ; numéro décroissant (plus récentes d'abord). */
function setSort(a: string, b: string) {
  const rank = (s: string) => ['OP', 'EB', 'PRB', 'ST'].findIndex((p) => s.startsWith(p) && /\d/.test(s.charAt(p.length)))
  const ra = rank(a) < 0 ? 9 : rank(a)
  const rb = rank(b) < 0 ? 9 : rank(b)
  if (ra !== rb) return ra - rb
  return b.localeCompare(a, undefined, { numeric: true })
}
