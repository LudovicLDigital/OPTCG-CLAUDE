import { describe, expect, it } from 'vitest'
import { cardFrame, findCardCodes, zoneInVideo } from './scanCode'

const known = new Set(['OP05-119', 'OP01-001', 'ST01-012', 'EB01-006', 'PRB01-001', 'P-001', 'OP12-118'])
const isKnown = (c: string) => known.has(c)

describe('findCardCodes', () => {
  it('lit un code propre', () => {
    expect(findCardCodes('SEC OP05-119', isKnown)).toEqual(['OP05-119'])
  })

  it('corrige les confusions lettres / chiffres', () => {
    expect(findCardCodes('0P05-1I9', isKnown)).toEqual(['OP05-119'])
    expect(findCardCodes('5T0I-0I2', isKnown)).toEqual(['ST01-012'])
    expect(findCardCodes('E801-006', isKnown)).toEqual(['EB01-006'])
  })

  it('accepte un tiret manquant, des espaces ou un tiret long', () => {
    expect(findCardCodes('OP05119', isKnown)).toEqual(['OP05-119'])
    expect(findCardCodes('OP05 – 119', isKnown)).toEqual(['OP05-119'])
    expect(findCardCodes('OP 12-118', isKnown)).toEqual(['OP12-118'])
  })

  it('trouve le code collé à la rareté ou au milieu d’autres lignes', () => {
    expect(findCardCodes('Straw Hat Crew\nSROP01-001\n', isKnown)).toEqual(['OP01-001'])
  })

  it('gère les boosters premium et les promos', () => {
    expect(findCardCodes('PRB01-001', isKnown)).toEqual(['PRB01-001'])
    expect(findCardCodes('P-001', isKnown)).toEqual(['P-001'])
  })

  it('ignore les codes inconnus et le bruit', () => {
    expect(findCardCodes('OP99-999', isKnown)).toEqual([])
    expect(findCardCodes('5000 1000 Counter', isKnown)).toEqual([])
  })
})

describe('zoneInVideo', () => {
  it('tient compte de la vidéo agrandie et rognée (object-fit: cover)', () => {
    // Écran 400×800, vidéo 1080×1920 : facteur 0,4167 limité par la hauteur, la vidéo déborde à gauche et à droite.
    const view = { w: 400, h: 800 }
    const video = { w: 1080, h: 1920 }
    const frame = cardFrame(view.w, view.h)
    const full = zoneInVideo({ x: 0, y: 0, w: 1, h: 1 }, frame, view, video)
    const scale = 800 / 1920
    expect(full.w).toBeCloseTo(frame.w / scale)
    expect(full.h).toBeCloseTo(frame.h / scale)
    expect(full.x + full.w / 2).toBeCloseTo(540)
    expect(full.y + full.h / 2).toBeCloseTo(960)
  })

  it('reste dans les limites de l’image', () => {
    const r = zoneInVideo({ x: -1, y: -1, w: 3, h: 3 }, { x: 0, y: 0, w: 100, h: 100 }, { w: 100, h: 100 }, { w: 200, h: 200 })
    expect(r).toEqual({ x: 0, y: 0, w: 200, h: 200 })
  })
})
