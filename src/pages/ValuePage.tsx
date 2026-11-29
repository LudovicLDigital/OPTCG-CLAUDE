import { useDeferredValue, useMemo, useState } from 'react'
import type { CardIndex } from '../lib/cards'
import { useCollection, usePref } from '../lib/hooks'
import { cardPrice, cardmarketSearchUrl, euros, usePrices, type CardPrice } from '../lib/prices'
import type { Card } from '../lib/types'
import { CardImage, ColorDot } from '../components/CardView'

type Sort = 'total' | 'unit' | 'code'

interface Row extends CardPrice {
  card: Card
  qty: number
}

const PAGE = 100

export function ValuePage({ index }: { index: CardIndex }) {
  const { entries, manualById } = useCollection()
  const { data, error } = usePrices()
  const [sort, setSort] = usePref<Sort>('val.sort', 'total')
  const [set, setSet] = usePref('val.set', '')
  const [query, setQuery] = useState('')
  const q = useDeferredValue(query.trim().toLowerCase())
  const [limit, setLimit] = useState(PAGE)

  const rows: Row[] = useMemo(() => {
    const out: Row[] = []
    for (const e of entries) {
      if (e.qty <= 0) continue
      const card = index.byId.get(e.cardId) ?? index.byCode.get(e.cardId.replace(/_.*$/, ''))
      if (!card) continue
      out.push({ card, qty: e.qty, ...cardPrice({ ...card, id: e.cardId }, data, manualById) })
    }
    return out
  }, [entries, index, data, manualById])

  const sets = useMemo(() => [...new Set(rows.map((r) => r.card.set))].sort(), [rows])

  const filtered = useMemo(() => {
    const list = rows.filter((r) => (!set || r.card.set === set) && (!q || `${r.card.code} ${r.card.name}`.toLowerCase().includes(q)))
    const val = (r: Row) => (sort === 'unit' ? (r.unit ?? -1) : (r.unit ?? -1) * r.qty)
    list.sort((a, b) => (sort === 'code' ? a.card.id.localeCompare(b.card.id) : val(b) - val(a)))
    return list
  }, [rows, set, q, sort])

  const total = filtered.reduce((s, r) => s + (r.unit ?? 0) * r.qty, 0)
  // Au prix le plus bas : le prix manuel reste prioritaire quand il existe.
  const totalLow = filtered.reduce((s, r) => s + (r.manual ?? r.low ?? 0) * r.qty, 0)
  const manualCount = filtered.filter((r) => r.manual != null).length
  const copies = filtered.reduce((s, r) => s + r.qty, 0)
  const unpriced = filtered.filter((r) => r.unit == null).reduce((s, r) => s + r.qty, 0)

  return (
    <section>
      <header className="page-head">
        <div>
          <h1>Valeur</h1>
          <p className="muted small">Prix Cardmarket en euros (prix tendance), mis à jour chaque nuit. Ton prix manuel, s'il existe, remplace l'estimation dans les totaux et le tri (clique sur une carte pour le saisir).</p>
        </div>
      </header>

      {!data && !error && <p className="muted">Chargement des prix…</p>}
      {error && <p className="empty warn">Les prix sont indisponibles pour le moment ({error}).</p>}

      {data && (
        <div className="value-summary">
          <div>
            <span className="muted small">{set ? `Valeur ${set}` : 'Valeur de la collection'}</span>
            <strong className="value-total">{euros(total)}</strong>
            <span className="muted small">
              {copies} exemplaires · au prix le plus bas : {euros(totalLow)}
            </span>
          </div>
          {manualCount > 0 && <span className="muted small">{manualCount} carte{manualCount > 1 ? 's' : ''} au prix manuel</span>}
          {unpriced > 0 && <span className="muted small">{unpriced} exemplaire{unpriced > 1 ? 's' : ''} sans prix connu</span>}
        </div>
      )}

      <div className="filters">
        <input className="input grow" type="search" placeholder="Nom ou code" value={query} onChange={(e) => setQuery(e.target.value)} />
        <select className="input" value={set} onChange={(e) => setSet(e.target.value)} aria-label="Extension">
          <option value="">Toutes extensions</option>
          {sets.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
        <div className="segmented" role="group" aria-label="Tri">
          <button className={sort === 'total' ? 'on' : ''} onClick={() => setSort('total')}>
            Valeur totale
          </button>
          <button className={sort === 'unit' ? 'on' : ''} onClick={() => setSort('unit')}>
            Prix unitaire
          </button>
          <button className={sort === 'code' ? 'on' : ''} onClick={() => setSort('code')}>
            Code
          </button>
        </div>
      </div>

      {data && rows.length === 0 && <p className="empty">Ta collection est vide : ajoute des cartes pour voir sa valeur.</p>}

      <div className="card-list">
        {filtered.slice(0, limit).map((r) => (
          <div className="list-row owned" key={r.card.id}>
            <CardImage card={r.card} className="thumb" />
            <div className="grow row-text">
              <span className="row-name">
                {r.card.name} <ColorDot colors={r.card.colors} />
                {r.card.variant > 0 && <span className="badge">P{r.card.variant}</span>}
                {r.manual != null && <span className="badge manual">prix manuel</span>}
              </span>
              <span className="muted small">
                <a href={cardmarketSearchUrl(r.card.code)} target="_blank" rel="noreferrer">
                  <code>{r.card.code}</code>
                </a>{' '}
                · {r.card.rarity} · {r.qty} × {r.unit != null ? euros(r.unit) : '—'}
                {r.manual != null && ` · Cardmarket ${r.estimate != null ? euros(r.estimate) : '—'}`}
              </span>
            </div>
            <strong className="price">{r.unit != null ? euros(r.unit * r.qty) : '—'}</strong>
          </div>
        ))}
      </div>
      {filtered.length > limit && (
        <div className="row center">
          <button className="btn" onClick={() => setLimit((l) => l + PAGE)}>
            Afficher plus ({filtered.length - limit} restantes)
          </button>
        </div>
      )}
      {data && (
        <p className="muted small">
          Source : guide des prix public Cardmarket{data.priceDate ? ` du ${new Date(data.priceDate).toLocaleDateString('fr-FR')}` : ''}. Le prix des cartes de base est généralement fiable ; celui des parallèles est une estimation, car Cardmarket ne numérote pas les versions comme le site officiel. Vérifie sur Cardmarket avant de vendre ou d'acheter.
        </p>
      )}
    </section>
  )
}
