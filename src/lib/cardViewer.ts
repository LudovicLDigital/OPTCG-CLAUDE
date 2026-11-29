import { createContext, useContext } from 'react'
import type { Card } from './types'

/** Ouvre la fiche détaillée d'une carte (popup), depuis n'importe quelle image de l'app. `deckId` : ouverte depuis ce deck. */
export const CardViewerContext = createContext<((card: Card, deckId?: string) => void) | null>(null)

/** Deck affiché autour des cartes (page d'un deck) : la fiche propose alors des cartes de remplacement. */
export const DeckScopeContext = createContext<string | undefined>(undefined)

/** Ouvre la fiche d'une carte, en lui passant le deck courant s'il y en a un. */
export function useCardViewer() {
  const open = useContext(CardViewerContext)
  const deckId = useContext(DeckScopeContext)
  return open ? (card: Card) => open(card, deckId) : null
}
