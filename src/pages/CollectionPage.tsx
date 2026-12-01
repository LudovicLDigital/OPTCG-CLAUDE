import { useDeferredValue, useMemo, useState } from 'react'
import type { CardIndex } from '../lib/cards'
import { CATEGORY_FR, CATEGORY_ORDER, COLORS, COLOR_FR } from '../lib/cards'
import { changeQty, importToCollection } from '../lib/db'
import { useCollection, usePref } from '../lib/hooks'
import type { Card } from '../lib/types'
import { CardImage, CardName, ColorDot, CardMeta, ProgressBar, QtyStepper } from '../components/CardView'
import { setCompletion, setMissingLines, surplus } from '../lib/setCompletion'
import { formatCardmarketWants } from '../lib/decklist'
import { cardPrice, euros, usePrices, type CardPrice } from '../lib/prices'
import { variantLabel } from '../lib/deck'
import { ImportDialog } from '../components/ImportDialog'
import { byPlayShare, playShares } from '../lib/market'
import { useWorldStats } from '../lib/worldStats'
import { ScanDialog } from '../components/ScanDialog'

const PAGE = 120

export function CollectionPage({ index }: { index: CardIndex }) {
  const { byId, byCode, entries, manualById } = useCollection()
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
  const [scanning, setScanning] = useState(false)
  const [bulk, setBulk] = useState(false)
  const [toast, setToast] = useState('')
  const { data: prices } = usePrices()
  const { data: world } = useWorldStats()
  const shares = useMemo(() => (bulk ? playShares(world) : new Map<string, number>()), [bulk, world])

  async function copy(text: string, label: string) {
    await navigator.clipboard.writeText(text)
    setToast(`${label} copiée dans le presse-papiers`)
    setTimeout(() => setToast(''), 2500)
  }

  const sets = useMemo(() => [...new Set(index.all.map((c) => c.set))].sort(setSort), [index])

  const filtered = useMemo(() => {
    const list = index.all.filter((c) => {
      if (bulk) {
        // Bulk : une ligne par carte (version de base), seulement au-delà de 4 exemplaires
        if (c.variant !== 0 || surplus(byCode, c.code) === 0) return false
      } else if (!showVariants && c.variant !== 0) return false
      if (color && !c.colors.includes(color)) return false
      if (set && c.set !== set) return false
      if (category && c.category !== category) return false
      const has = showVariants ? byId[c.id] : byCode[c.code]
      if (!bulk && ownedOnly && !has) return false
      if (!bulk && missingOnly && has) return false
      if (q && !`${c.code} ${c.name} ${c.types.join(' ')}`.toLowerCase().includes(q)) return false
      return true
    })
    // Bulk : les cartes les plus jouées en tournoi d'abord (à revendre ou échanger en priorité)
    return bulk ? byPlayShare(list, shares) : list
  }, [index, bulk, showVariants, color, set, category, ownedOnly, missingOnly, q, byId, byCode, shares])

  const bulkInfo = useMemo(() => {
    if (!bulk) return null
    let copies = 0
    let value = 0
    for (const c of filtered) {
      const n = surplus(byCode, c.code)
      copies += n
      value += n * (cardPrice(c, prices, manualById).unit ?? 0)
    }
    return { cards: filtered.length, copies, value }
  }, [bulk, filtered, byCode, prices, manualById])

  const bulkText = () => formatCardmarketWants(filtered.map((c) => ({ code: c.code, name: c.name, qty: surplus(byCode, c.code) })))
  const missingText = (mode: 'one' | 'playset') => formatCardmarketWants(setMissingLines(index.all, set, byCode, mode))
  const oneMissing = set ? setMissingLines(index.all, set, byCode, 'one').length : 0
  const playsetMissing = set ? setMissingLines(index.all, set, byCode, 'playset').reduce((s, l) => s + l.qty, 0) : 0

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
        <div className="row wrap end">
          <button className={`btn ${bulk ? 'on-toggle' : ''}`} aria-pressed={bulk} onClick={() => setBulk((b) => !b)}>
            {bulk ? 'Retour à la collection' : 'Voir mon bulk'}
          </button>
          <button className="btn" onClick={() => setScanning(true)}>
            Scanner
          </button>
          <button className="btn primary" onClick={() => setImporting(true)}>
            Importer une liste
          </button>
        </div>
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

      {bulkInfo && (
        <div className="set-completion">
          <div className="row between">
            <strong>Bulk : cartes en plus de 4 exemplaires</strong>
            <span className="muted small">
              {bulkInfo.cards} carte{bulkInfo.cards > 1 ? 's' : ''} · {bulkInfo.copies} exemplaire{bulkInfo.copies > 1 ? 's' : ''} en trop
              {bulkInfo.value > 0 && ` · ≈ ${euros(bulkInfo.value)} (ton prix, sinon tendance Cardmarket)`}
            </span>
          </div>
          <div className="row between">
            <span className="muted small">
              Les cartes les plus jouées en tournoi passent en premier (part des decklists Limitless des 30 derniers jours{shares.size ? '' : ', données indisponibles pour le moment'}). Les filtres couleur, extension et catégorie s'appliquent. « Copier » donne le format Cardmarket, pratique pour mettre en vente.
            </span>
            <button className="btn" disabled={!bulkInfo.cards} onClick={() => copy(bulkText(), 'Liste du bulk')}>
              Copier la liste
            </button>
          </div>
        </div>
      )}

      {setComp && !bulk && (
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
          <div className="row wrap">
            <button className="btn" disabled={!oneMissing} onClick={() => copy(missingText('one'), 'Liste des manquantes')}>
              Copier les manquantes ({oneMissing})
            </button>
            <button className="btn" disabled={!playsetMissing} onClick={() => copy(missingText('playset'), 'Liste pour les playsets')}>
              Copier pour les playsets ({playsetMissing} ex.)
            </button>
            <span className="muted small">Format Wants Cardmarket : Wants → créer une liste → « Ajouter une decklist », puis coller.</span>
          </div>
        </div>
      )}

      <p className="muted small">{filtered.length} résultats</p>

      <div className={view === 'grid' ? 'card-grid' : 'card-list'}>
        {filtered.slice(0, limit).map((card) => (
          <CollectionItem key={card.id} card={card} view={view} qty={byId[card.id] ?? 0} totalForCode={byCode[card.code] ?? 0} showVariants={showVariants && !bulk} extraCount={bulk ? surplus(byCode, card.code) : 0} price={bulk ? cardPrice(card, prices, manualById) : undefined} playShare={bulk ? shares.get(card.code) : undefined} />
        ))}
      </div>
      {filtered.length > limit && (
        <div className="row center">
          <button className="btn" onClick={() => setLimit((l) => l + PAGE)}>
            Afficher plus ({filtered.length - limit} restantes)
          </button>
        </div>
      )}

      {toast && <div className="toast">{toast}</div>}

      {scanning && <ScanDialog index={index} onClose={() => setScanning(false)} />}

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

function CollectionItem({ card, view, qty, totalForCode, showVariants, extraCount = 0, price, playShare }: { card: Card; view: 'grid' | 'list'; qty: number; totalForCode: number; showVariants: boolean; extraCount?: number; price?: CardPrice; playShare?: number }) {
  const others = totalForCode - qty
  const extra = (
    <>
      {!showVariants && others > 0 && (
        <span className="badge" title="Exemplaires en version parallèle">
          +{others} para.
        </span>
      )}
      {extraCount > 0 && (
        <span className="badge surplus" title={`${totalForCode} exemplaires, ${extraCount} en trop au-delà de 4`}>
          {extraCount} en trop
        </span>
      )}
      {playShare != null && playShare > 0 && (
        <span className="badge play-share" title={`Jouée dans ${playShare.toLocaleString('fr-FR')} % des decks de tournoi (30 derniers jours)`}>
          {playShare.toLocaleString('fr-FR')} % joué
        </span>
      )}
      {price && <PriceTag price={price} />}
    </>
  )
  const stepper = <QtyStepper qty={qty} label={`Quantité de ${card.name}`} onChange={(d) => changeQty(card.id, d)} />

  if (view === 'list') {
    return (
      <div className={`list-row ${totalForCode ? 'owned' : ''}`}>
        <ColorDot colors={card.colors} />
        <code>{card.code}</code>
        <div className="grow row-text">
          <span className="row-name">
            <CardName card={card} /> {card.variant > 0 && <span className="badge">{variantLabel(card)}</span>} {extra}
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

/** Prix compact (vue bulk) : ton prix et l'estimation Cardmarket. */
function PriceTag({ price }: { price: CardPrice }) {
  if (price.manual != null)
    return (
      <span className="price small" title="Ton prix · estimation Cardmarket">
        <span className="badge manual">{euros(price.manual)}</span> <span className="muted">CM {price.estimate != null ? euros(price.estimate) : '—'}</span>
      </span>
    )
  return price.estimate != null ? <span className="price small muted">≈ {euros(price.estimate)}</span> : null
}

/** Ordre des extensions : OP, EB, PRB, ST, puis le reste ; numéro décroissant (plus récentes d'abord). */
function setSort(a: string, b: string) {
  const rank = (s: string) => ['OP', 'EB', 'PRB', 'ST'].findIndex((p) => s.startsWith(p) && /\d/.test(s.charAt(p.length)))
  const ra = rank(a) < 0 ? 9 : rank(a)
  const rb = rank(b) < 0 ? 9 : rank(b)
  if (ra !== rb) return ra - rb
  return b.localeCompare(a, undefined, { numeric: true })
}
