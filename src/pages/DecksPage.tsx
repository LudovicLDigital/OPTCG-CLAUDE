import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import type { CardIndex } from '../lib/cards'
import { deckCompletion } from '../lib/completion'
import { saveDeck } from '../lib/db'
import { entriesToDeck } from '../lib/deck'
import { useCollection, useDecks } from '../lib/hooks'
import { CardImage, ProgressBar } from '../components/CardView'
import { ImportDialog } from '../components/ImportDialog'

export function DecksPage({ index }: { index: CardIndex }) {
  const decks = useDecks()
  const { byCode } = useCollection()
  const [importing, setImporting] = useState(false)
  const navigate = useNavigate()

  return (
    <section>
      <header className="page-head">
        <div>
          <h1>Decks</h1>
          <p className="muted small">La complétion compte chaque exemplaire, leader compris ; une parallèle compte comme la carte de base.</p>
        </div>
        <div className="row wrap">
          <button
            className="btn"
            onClick={async () => {
              const id = await saveDeck({ name: 'Nouveau deck', leader: null, cards: {} })
              navigate(`/decks/${id}`)
            }}
          >
            Deck vide
          </button>
          <button className="btn primary" onClick={() => setImporting(true)}>
            Importer un deck
          </button>
        </div>
      </header>

      {decks && decks.length === 0 && <p className="empty">Aucun deck pour l'instant. Colle une decklist pour voir ce qu'il te manque.</p>}

      <div className="deck-grid">
        {decks?.map((d) => {
          const comp = deckCompletion(d, byCode)
          const leader = d.leader ? index.byCode.get(d.leader) : undefined
          return (
            <Link key={d.id} to={`/decks/${d.id}`} className="deck-card">
              {leader ? <CardImage card={leader} className="deck-leader" zoom={false} /> : <div className="deck-leader placeholder">?</div>}
              <div className="grow">
                <strong>{d.name}</strong>
                <div className="muted small">
                  {comp.owned}/{comp.needed} cartes · {comp.missing.reduce((s, l) => s + l.missing, 0)} manquantes
                </div>
                <ProgressBar percent={comp.percent} />
              </div>
              <span className="percent">{comp.percent}%</span>
            </Link>
          )
        })}
      </div>

      {importing && (
        <ImportDialog
          title="Nouveau deck"
          confirmLabel="Enregistrer le deck"
          index={index}
          withName
          onClose={() => setImporting(false)}
          onConfirm={async (entries, { name }) => {
            const { leader, cards } = entriesToDeck(entries, index)
            const leaderName = leader ? index.byCode.get(leader)?.name : undefined
            const id = await saveDeck({ name: name || leaderName || 'Nouveau deck', leader, cards })
            navigate(`/decks/${id}`)
          }}
        />
      )}
    </section>
  )
}
