import { useMemo } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import type { CardIndex } from '../lib/cards'
import { useCollection, usePref } from '../lib/hooks'
import { SOURCE_LABEL, cardmarketUrl, money, pct, playShares, seriesStats, tcgplayerUrl, useMarket, useMarketHistory, type MarketCard, type SeriesStats, type Source } from '../lib/market'
import type { Card } from '../lib/types'
import { useWorldStats } from '../lib/worldStats'
import { CardImage, ColorDot } from '../components/CardView'
import { PriceChart } from '../components/PriceChart'

const RANGES = [
  { days: 30, label: '1 mois' },
  { days: 90, label: '3 mois' },
  { days: 365, label: '1 an' },
  { days: 0, label: 'Tout' },
] as const

export function MarketCardPage({ index }: { index: CardIndex }) {
  const { id = '' } = useParams()
  const card = index.byId.get(decodeURIComponent(id))
  if (!card) return <p className="empty">Carte introuvable : {id}</p>
  return <MarketCard key={card.id} card={card} index={index} />
}

function MarketCard({ card, index }: { card: Card; index: CardIndex }) {
  const navigate = useNavigate()
  const { data: market } = useMarket()
  const { data: history, error: historyError } = useMarketHistory(card)
  const { data: world } = useWorldStats()
  const { byId } = useCollection()
  const [days, setDays] = usePref<number>('mkt.range', 90)
  const share = useMemo(() => playShares(world).get(card.code), [world, card.code])
  const m = market?.cards[card.id]
  const variants = index.variants.get(card.code) ?? [card]
  const cm = useMemo(() => seriesStats(history?.cm, card.id, days), [history, card.id, days])
  const tcg = useMemo(() => seriesStats(history?.tcg, card.id, days), [history, card.id, days])
  const owned = byId[card.id] ?? 0

  return (
    <section className="market-card">
      <header className="page-head">
        <div>
          <button type="button" className="link-button small" onClick={() => (window.history.length > 1 ? navigate(-1) : navigate('/marche'))}>
            ← Marché
          </button>
          <h1>
            {card.name} {card.variant > 0 && <span className="badge">P{card.variant}</span>}
          </h1>
          <p className="muted small row-name">
            <ColorDot colors={card.colors} /> <code>{card.code}</code> · {card.rarity} · {card.set}
            {share != null && ` · jouée dans ${share.toLocaleString('fr-FR')} % des decks (30 j)`}
            {owned > 0 && ` · ${owned} possédée${owned > 1 ? 's' : ''}`}
          </p>
        </div>
      </header>

      {variants.length > 1 && (
        <div className="segmented variant-switch" role="group" aria-label="Version">
          {variants.map((v) => (
            <Link key={v.id} to={`/marche/${encodeURIComponent(v.id)}`} className={v.id === card.id ? 'on' : ''} replace>
              {v.variant ? `Parallèle ${v.variant}` : 'Base'}
            </Link>
          ))}
        </div>
      )}

      <div className="market-card-body">
        <CardImage card={card} className="big" />
        <div className="market-card-prices">
          <PriceSummary source="cm" m={m} stats={cm} />
          <PriceSummary source="tcg" m={m} stats={tcg} />
        </div>
      </div>

      <div className="filters">
        <div className="segmented" role="group" aria-label="Période du graphe">
          {RANGES.map((r) => (
            <button key={r.days} className={days === r.days ? 'on' : ''} onClick={() => setDays(r.days)}>
              {r.label}
            </button>
          ))}
        </div>
      </div>

      {historyError && !history ? (
        <p className="empty">Pas encore d'historique des prix pour cette extension.</p>
      ) : !history ? (
        <p className="muted">Chargement de l'historique…</p>
      ) : (
        <div className="charts">
          <ChartBlock source="cm" stats={cm} label="Tendance Cardmarket" />
          <ChartBlock source="tcg" stats={tcg} label="Market TCGplayer" />
        </div>
      )}

      <div className="graded">
        <h2>Cartes gradées</h2>
        <p className="muted small">
          Pas encore disponible : aucune source gratuite ne publie les ventes de cartes gradées (PSA, BGS…). La population PSA est accessible avec un compte PSA ; on pourra l'ajouter dans une prochaine version.
        </p>
      </div>

      <div className="row wrap">
        <a className="btn ghost" href={cardmarketUrl(card)} target="_blank" rel="noreferrer">
          Voir sur Cardmarket
        </a>
        <a className="btn ghost" href={tcgplayerUrl(card)} target="_blank" rel="noreferrer">
          Voir sur TCGplayer
        </a>
      </div>
      <p className="muted small">Le prix des parallèles est une estimation : Cardmarket et TCGplayer ne numérotent pas les versions comme le site officiel. Ce ne sont pas des conseils d'investissement.</p>
    </section>
  )
}

/** Prix du jour d'une source, et ses statistiques. */
function PriceSummary({ source, m, stats }: { source: Source; m: MarketCard | undefined; stats: SeriesStats }) {
  const row = source === 'cm' ? m?.cm : m?.tcg
  const d = m?.d ?? []
  const [d7, d30] = source === 'cm' ? [d[0], d[1]] : [d[2], d[3]]
  const fields: [string, number | null | undefined][] =
    source === 'cm'
      ? [
          ['Plus bas', row?.[1]],
          ['Moyenne des ventes', row?.[2]],
          ['Moyenne 1 jour', row?.[3]],
          ['Moyenne 7 jours', row?.[4]],
          ['Moyenne 30 jours', row?.[5]],
        ]
      : [
          ['Plus bas', row?.[1]],
          ['Prix moyen', row?.[2]],
          ['Plus haut', row?.[3]],
        ]
  return (
    <div className="price-panel">
      <div className="row wrap price-head">
        <span className="muted small">{SOURCE_LABEL[source]}</span>
        <strong className="value-total">{row?.[0] != null ? money(row[0], source) : '—'}</strong>
        <span className="muted small">{source === 'cm' ? 'tendance' : 'market'}</span>
      </div>
      {(d7 != null || d30 != null) && (
        <div className="row wrap small">
          {d7 != null && <Change label="7 jours" value={d7} />}
          {d30 != null && <Change label="30 jours" value={d30} />}
        </div>
      )}
      <dl className="price-fields small">
        {fields.map(([k, v]) => (
          <div key={k}>
            <dt className="muted">{k}</dt>
            <dd>{v != null ? money(v, source) : '—'}</dd>
          </div>
        ))}
        {stats.max && (
          <div>
            <dt className="muted">Record de la période</dt>
            <dd>{money(stats.max.value, source)}</dd>
          </div>
        )}
        {stats.min && (
          <div>
            <dt className="muted">Minimum de la période</dt>
            <dd>{money(stats.min.value, source)}</dd>
          </div>
        )}
      </dl>
    </div>
  )
}

const Change = ({ label, value }: { label: string; value: number }) => (
  <span>
    <span className="muted">{label}</span> <strong className={`change ${value > 0 ? 'up' : value < 0 ? 'down' : ''}`}>{pct(value)}</strong>
  </span>
)

const fmtDate = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' })

function ChartBlock({ source, stats, label }: { source: Source; stats: SeriesStats; label: string }) {
  return (
    <div className="chart-block">
      <div className="row wrap chart-title">
        <h2>{SOURCE_LABEL[source]}</h2>
        {stats.change != null && <Change label="sur la période" value={stats.change} />}
      </div>
      <PriceChart stats={stats} source={source} label={label} />
      {stats.points.length > 1 && (
        <p className="muted small">
          {stats.min && `Plus bas ${money(stats.min.value, source)} le ${fmtDate(stats.min.date)}`}
          {stats.max && ` · plus haut ${money(stats.max.value, source)} le ${fmtDate(stats.max.date)}`}
          {stats.avg != null && ` · moyenne ${money(stats.avg, source)}`}
          {` · ${stats.points.length} relevés`}
        </p>
      )}
    </div>
  )
}
