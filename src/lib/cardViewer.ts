import { createContext, useContext } from 'react'
import type { Card } from './types'

/** Ouvre la fiche détaillée d'une carte (popup), depuis n'importe quelle image de l'app. */
export const CardViewerContext = createContext<((card: Card) => void) | null>(null)

export const useCardViewer = () => useContext(CardViewerContext)
