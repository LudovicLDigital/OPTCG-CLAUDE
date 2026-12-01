import { useDeferredValue, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import type { CardIndex } from '../lib/cards'
import { usePref } from '../lib/hooks'
import { MOVER_RULES, SOURCE_LABEL, currentPrice, isTracked, money, pct, periodChange, playShares, topMovers, useMarket, type Mover, type Period, type Source } from '../lib/market'
import type { Card } from '../lib/types'
import { useWorldStats } from '../lib/worldStats'
import { CardImage, ColorDot } from '../components/CardView'

const SEARCH_LIMIT = 50

export function MarketPage({ index }: { index: CardIndex }) {
  const { data: market, error } = useMarket()
  const { data: world } = useWorldStats()
  const [source, setSource] = usePref<Source>('mkt.source', 'cm')
  const [period, setPeriod] = usePref<Period>('mkt.period', 7)
  const [playedOnly, setPlayedOnly] = usePref('mkt.played', false)
  const [query, setQuery] = useState('')
  const q = useDeferredValue(query.trim().toLowerCase())

  const shares = useMemo(() => playShares(world), [world])
  const movers = useMemo(() => topMovers(index.all, market, shares, source, period, 10, playedOnly), [index, market, shares, source, period, playedOnly])

  const results = useMemo(() => {
    if (!q) return []
    const words = q.split(/\s+/)
    return index.all.filter((c) => {
      const text = `${c.id} ${c.name} ${c.types.join(' ')}`.toLowerCase()
      return words.every((w) => text.includes(w))
    })
  }, [index, q])

  const hasChanges = !!market && Object.values(market.cards).some((m) => periodChange(m, source, period) != null)

  return (
    <section>
      <header className="page-head">
        <div>
          <h1>Marché</h1>
          <p className="muted small">Les cartes qui montent et qui descendent, avec l'historique des prix Cardmarket (euros) et TCGplayer (dollars). Mis à jour chaque nuit.</p>
        </div>
      </header>

      <div className="filters">
        <input className="input grow" type="search" placeholder="Chercher une carte : nom, code ou type" value={query} onChange={(e) => setQuery(e.target.value)} />
      </div>

      {q ? (
        <SearchResults cards={results} market={market} source={source} period={period} shares={shares} />
      ) : (
        <>
          <div className="filters">
            <div className="segmented" role="group" aria-label="Source des prix">
              {(['cm', 'tcg'] as Source[]).map((s) => (
                <button key={s} className={source === s ? 'on' : ''} onClick={() => setSource(s)}>
                  {SOURCE_LABEL[s]}
                </button>
              ))}
            </div>
            <div className="segmented" role="group" aria-label="Période">
              {([7, 30] as Period[]).map((p) => (
                <button key={p} className={period === p ? 'on' : ''} onClick={() => setPeriod(p)}>
                  {p} jours
                </button>
              ))}
            </div>
            <label className="toggle">
              <input type="checkbox" checked={playedOnly} onChange={(e) => setPlayedOnly(e.target.checked)} /> Jouées en tournoi seulement
            </label>
          </div>

          {!market && !error && <p className="muted">Chargement des prix…</p>}
          {error && !market && <p className="empty warn">Les prix du marché sont indisponibles pour le moment ({error}).</p>}
          {market && !hasChanges && (
            <p className="empty">
              L'historique {SOURCE_LABEL[source]} se construit : les variations sur {period} jours apparaîtront quand il aura {period} jours de recul.
              {source === 'cm' && ' En attendant, essaie TCGplayer : son historique remonte jusqu’à février 2024.'}
            </p>
          )}
          {market && hasChanges && (
            <div className="movers">
              <MoverList title="Top hausses" items={movers.up} source={source} tone="up" />
              <MoverList title="Top baisses" items={movers.down} source={source} tone="down" />
            </div>
          )}

          <details className="criteria">
            <summary className="small">Comment les tops sont choisis</summary>
            <ul className="small muted">
              <li>
                Variation du prix {source === 'cm' ? 'tendance Cardmarket' : '« market » TCGplayer'} entre aujourd'hui et il y a {period} jours, en %.
              </li>
              <li>Les communes, peu communes et rares de base sont ignorées ; leurs parallèles comptent.</li>
              <li>
                Popularité : la carte est jouée dans au moins {MOVER_RULES.minShare} % des decks des tournois Limitless des 30 derniers jours
                {playedOnly ? '.' : `, ou c'est une carte de collection d'au moins ${money(MOVER_RULES.collectorPrice, source)}.`} Aucune source gratuite ne donne le volume de ventes : la présence en tournoi le remplace.
              </li>
              <li>
                Prix d'au moins {money(MOVER_RULES.minPrice, source)}, et un mouvement d'au moins {money(MOVER_RULES.minMove, source)} pour écarter les variations de quelques centimes. À variation égale, la carte la plus jouée passe devant.
              </li>
              <li>Le prix des parallèles est une estimation : les sites ne numérotent pas les versions comme Bandai.</li>
            </ul>
          </details>
        </>
      )}

      {market && (
        <p className="muted small">
          Sources : guide des prix public Cardmarket{market.cmDate ? ` du ${new Date(market.cmDate).toLocaleDateString('fr-FR')}` : ''}, prix TCGplayer via TCGCSV{market.tcgDate ? ` du ${new Date(market.tcgDate).toLocaleDateString('fr-FR')}` : ''}. Ce ne sont pas des conseils d'investissement : vérifie les annonces avant d'acheter ou de vendre.
        </p>
      )}
    </section>
  )
}

function MoverList({ title, items, source, tone }: { title: string; items: Mover[]; source: Source; tone: 'up' | 'down' }) {
  return (
    <div className="mover-col">
      <h2>{title}</h2>
      {items.length === 0 ? (
        <p className="muted small">Aucune carte ne remplit les critères sur cette période.</p>
      ) : (
        <ol className="card-list mover-list">
          {items.map((m, i) => (
            <li key={m.card.id}>
              <Link to={`/marche/${encodeURIComponent(m.card.id)}`} className="list-row owned mover-row">
                <span className="rank muted small">{i + 1}</span>
                <CardImage card={m.card} className="thumb" zoom={false} />
                <span className="grow row-text">
                  <span className="row-name">
                    {m.card.name} <ColorDot colors={m.card.colors} />
                    {m.card.variant > 0 && <span className="badge">P{m.card.variant}</span>}
                  </span>
                  <span className="muted small">
                    <code>{m.card.code}</code> · {m.card.rarity}
                    {m.share > 0 && ` · ${m.share.toLocaleString('fr-FR')} % des decks`}
                  </span>
                </span>
                <span className="mover-figures">
                  <strong className={`change ${tone}`}>{pct(m.change)}</strong>
                  <span className="small muted">{money(m.price, source)}</span>
                </span>
              </Link>
            </li>
          ))}
        </ol>
      )}
    </div>
  )
}

function SearchResults({ cards, market, source, period, shares }: { cards: Card[]; market: ReturnType<typeof useMarket>['data']; source: Source; period: Period; shares: Map<string, number> }) {
  const [limit, setLimit] = useState(SEARCH_LIMIT)
  if (!cards.length) return <p className="empty">Aucune carte ne correspond.</p>
  return (
    <>
      <div className="card-list">
        {cards.slice(0, limit).map((card) => {
          const m = market?.cards[card.id]
          const price = currentPrice(m, source)
          const change = periodChange(m, source, period)
          const share = shares.get(card.code)
          return (
            <Link key={card.id} to={`/marche/${encodeURIComponent(card.id)}`} className="list-row owned mover-row">
              <CardImage card={card} className="thumb" zoom={false} />
              <span className="grow row-text">
                <span className="row-name">
                  {card.name} <ColorDot colors={card.colors} />
                  {card.variant > 0 && <span className="badge">P{card.variant}</span>}
                  {!isTracked(card) && <span className="badge">hors tops</span>}
                </span>
                <span className="muted small">
                  <code>{card.code}</code> · {card.rarity}
                  {share ? ` · ${share.toLocaleString('fr-FR')} % des decks` : ''}
                </span>
              </span>
              <span className="mover-figures">
                <strong>{price != null ? money(price, source) : '—'}</strong>
                {change != null && <span className={`small change ${change > 0 ? 'up' : change < 0 ? 'down' : ''}`}>{pct(change)} · {period} j</span>}
              </span>
            </Link>
          )
        })}
      </div>
      {cards.length > limit && (
        <div className="row center">
          <button className="btn" onClick={() => setLimit((l) => l + SEARCH_LIMIT)}>
            Afficher plus ({cards.length - limit} restantes)
          </button>
        </div>
      )}
    </>
  )
}
