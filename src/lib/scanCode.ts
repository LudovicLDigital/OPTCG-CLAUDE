/**
 * Lecture du code d'une carte (ex. OP05-119) dans le texte renvoyé par l'OCR.
 *
 * L'OCR confond souvent des lettres et des chiffres proches (O/0, S/5, B/8, I/1…) :
 * on corrige selon la position (lettres pour l'extension, chiffres pour les numéros),
 * puis on ne garde que les codes qui existent vraiment dans la base de cartes.
 */

const TO_LETTER: Record<string, string> = { '0': 'O', '5': 'S', '8': 'B', '1': 'I', '6': 'G', '2': 'Z', '7': 'T', '4': 'A' }
const TO_DIGIT: Record<string, string> = { O: '0', Q: '0', D: '0', U: '0', I: '1', L: '1', J: '1', T: '7', S: '5', B: '8', Z: '2', G: '6', A: '4' }

const letters = (s: string) => [...s].map((c) => TO_LETTER[c] ?? c).join('')
const digits = (s: string) => [...s].map((c) => TO_DIGIT[c] ?? c).join('')
const isLetters = (s: string) => /^[A-Z]+$/.test(s)
const isDigits = (s: string) => /^\d+$/.test(s)

/**
 * Renvoie les codes de cartes reconnus dans `text`, du plus probable au moins probable, sans doublon.
 * `isKnown` dit si un code existe (base de cartes) : c'est ce qui écarte les faux positifs.
 */
export function findCardCodes(text: string, isKnown: (code: string) => boolean): string[] {
  const found: string[] = []
  // Les tirets, espaces fins ou soulignés autour du numéro varient selon l'OCR : on les retire
  // et on cherche dans chaque « mot » collé (OP05-119 → OP05119).
  const normalized = text.toUpperCase().replace(/[‐‑‒–—―_~=.·]/g, '-')
  const words = normalized
    .replace(/\s*-\s*/g, '-')
    .split(/[^A-Z0-9-]+/)
    .map((w) => w.replace(/-/g, ''))
  // En dernier recours, chaque ligne entièrement collée (« OP 12-118 » → OP12118).
  const lines = normalized.split(/\n/).map((l) => l.replace(/[^A-Z0-9]/g, ''))
  const candidates = [...words, ...lines].filter((w) => w.length >= 4)

  for (const w of candidates) {
    for (let end = w.length; end >= 4; end--) {
      const num = digits(w.slice(end - 3, end))
      if (!isDigits(num)) continue
      // Extension avec numéro (OP05, ST01, EB01, PRB01) puis sans numéro (promos P-001).
      for (const setDigits of [2, 0]) {
        for (const prefixLen of [3, 2, 1]) {
          const start = end - 3 - setDigits - prefixLen
          if (start < 0) continue
          const prefix = letters(w.slice(start, start + prefixLen))
          const set = digits(w.slice(start + prefixLen, end - 3))
          if (!isLetters(prefix) || (setDigits && !isDigits(set))) continue
          const code = `${prefix}${set}-${num}`
          if (isKnown(code) && !found.includes(code)) found.push(code)
        }
      }
    }
  }
  return found
}

export interface Rect {
  x: number
  y: number
  w: number
  h: number
}

/** Format d'une carte (63 × 88 mm). */
export const CARD_RATIO = 63 / 88

/** Cadre de la carte affiché à l'écran, centré, aussi grand que possible avec une marge. */
export function cardFrame(viewW: number, viewH: number): Rect {
  const h = Math.min(viewH * 0.78, (viewW * 0.86) / CARD_RATIO)
  const w = h * CARD_RATIO
  return { x: (viewW - w) / 2, y: (viewH - h) / 2, w, h }
}

/**
 * Zones de la carte où chercher le code, en fractions du cadre : d'abord le coin bas droit
 * (là où le code est imprimé), puis toute la bande du bas si la carte est mal cadrée.
 * Elles débordent un peu du cadre, car la carte n'est jamais parfaitement alignée.
 */
export const CODE_ZONES: Rect[] = [
  { x: 0.42, y: 0.84, w: 0.62, h: 0.2 },
  { x: -0.04, y: 0.78, w: 1.08, h: 0.28 },
]

/**
 * Convertit une zone du cadre (coordonnées écran) en pixels de la vidéo, sachant que la vidéo
 * est affichée en « object-fit: cover » (agrandie puis rognée au centre). Le résultat est borné à l'image.
 */
export function zoneInVideo(zone: Rect, frame: Rect, view: { w: number; h: number }, video: { w: number; h: number }): Rect {
  const scale = Math.max(view.w / video.w, view.h / video.h)
  const offX = (view.w - video.w * scale) / 2
  const offY = (view.h - video.h * scale) / 2
  const sx = (frame.x + zone.x * frame.w - offX) / scale
  const sy = (frame.y + zone.y * frame.h - offY) / scale
  const x = Math.max(0, sx)
  const y = Math.max(0, sy)
  const w = Math.min(video.w, sx + (zone.w * frame.w) / scale) - x
  const h = Math.min(video.h, sy + (zone.h * frame.h) / scale) - y
  return { x, y, w: Math.max(0, w), h: Math.max(0, h) }
}
