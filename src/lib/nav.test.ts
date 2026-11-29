import { describe, expect, it } from 'vitest'
import { DEFAULT_PRIORITY, normalizePriority, togglePriority } from './nav'

describe('onglets prioritaires', () => {
  it('par défaut : Collection, Decks, Suggestions', () => {
    expect(normalizePriority(undefined)).toEqual(['collection', 'decks', 'suggestions'])
  })
  it("garde l'ordre des onglets, ignore les inconnus, max 3", () => {
    expect(normalizePriority(['tournois', 'x', 'collection', 'valeur', 'decks'])).toEqual(['collection', 'decks', 'valeur'])
  })
  it('liste vide → défaut', () => {
    expect(normalizePriority([])).toEqual(DEFAULT_PRIORITY)
  })
  it('refuse un 4e onglet', () => {
    expect(togglePriority(['collection', 'decks', 'suggestions'], 'valeur')).toEqual(['collection', 'decks', 'suggestions'])
  })
  it('remplace après en avoir retiré un', () => {
    const two = togglePriority(['collection', 'decks', 'suggestions'], 'suggestions')
    expect(togglePriority(two, 'tournois')).toEqual(['collection', 'decks', 'tournois'])
  })
  it('garde au moins un onglet', () => {
    expect(togglePriority(['decks'], 'decks')).toEqual(['decks'])
  })
})
