import { decodeOplayDeck, findOplayCode, oplayToDecklist } from './oplaytcg'

/**
 * Lecture et écriture des decklists texte.
 *
 * Formats acceptés (mélangeables, une carte par ligne ou séparées par des virgules) :
 *   1xEB05-010        4x OP01-001       4 x OP01-001
 *   4 OP01-001        OP01-001 x4       OP01-001 4
 *   4x OP01-001 Monkey.D.Luffy          (le nom est ignoré)
 *   OP01-001:4        (format des liens Egman : ?deck=OP18-060:1,OP18-084:4,…)
 *   https://oplaytcg.com/deck-builder?d=2kFA…   (lien de partage OPlayTCG, voir oplaytcg.ts)
 *   OP01-001          (sans quantité = 1)
 *   OP01-001_p1, OP01-001-p1            (variante parallèle conservée)
 */

export interface ParsedLine {
  /** Identifiant complet avec variante éventuelle, ex. OP01-001_p1 */
  cardId: string
  /** Code de base, ex. OP01-001 */
  code: string
  qty: number
}

export interface ParseResult {
  entries: ParsedLine[]
  /** Lignes non comprises, pour les montrer à l'utilisateur */
  errors: string[]
}

// Préfixes connus : OP, EB, ST, PRB, P (promos) ; on reste tolérant sur les lettres.
const CODE = String.raw`([A-Z]{1,4}\d{0,3})-(\d{3})(?:[_-]?(p\d+|r\d+))?`
const CODE_RE = new RegExp(CODE, 'i')
const QTY_BEFORE = new RegExp(String.raw`^(\d{1,2})\s*[x×*]?\s*${CODE}`, 'i')
const QTY_AFTER = new RegExp(String.raw`^${CODE}\s*(?:[x×*:]\s*|\s+)(\d{1,2})\b`, 'i')

function normalize(prefix: string, num: string, variant?: string) {
  const code = `${prefix.toUpperCase()}-${num}`
  const v = variant?.toLowerCase()
  return { code, cardId: v ? `${code}_${v}` : code }
}

/** Déplie les liens de partage (Egman `?deck=`, OPlayTCG `?d=`) en texte, sinon renvoie le texte tel quel. */
function unwrapUrl(text: string): string {
  const m = text.match(/[?&]deck=([^&\s]+)/)
  if (m) return decodeURIComponent(m[1])
  if (findOplayCode(text)) {
    const deck = decodeOplayDeck(text)
    return deck ? oplayToDecklist(deck) : 'Lien OPlayTCG illisible'
  }
  return text
}

export function parseDecklist(input: string): ParseResult {
  const entries: ParsedLine[] = []
  const errors: string[] = []
  const chunks = unwrapUrl(input)
    .split(/[\n,;]+/)
    .map((l) => l.replace(/^[\s\-•*]+/, '').trim())
    .filter((l) => l && !l.startsWith('//') && !l.startsWith('#'))

  for (const line of chunks) {
    let m = line.match(QTY_BEFORE)
    if (m) {
      entries.push({ ...normalize(m[2], m[3], m[4]), qty: Number(m[1]) })
      continue
    }
    m = line.match(QTY_AFTER)
    if (m) {
      entries.push({ ...normalize(m[1], m[2], m[3]), qty: Number(m[4]) })
      continue
    }
    m = line.match(CODE_RE)
    if (m && m.index === 0) {
      entries.push({ ...normalize(m[1], m[2], m[3]), qty: 1 })
      continue
    }
    errors.push(line)
  }
  return { entries: merge(entries), errors }
}

/** Additionne les doublons (même cardId). */
function merge(entries: ParsedLine[]): ParsedLine[] {
  const map = new Map<string, ParsedLine>()
  for (const e of entries) {
    const prev = map.get(e.cardId)
    map.set(e.cardId, prev ? { ...prev, qty: prev.qty + e.qty } : { ...e })
  }
  return [...map.values()]
}

/** Format de sortie standard des simulateurs : `4xOP01-001`, une carte par ligne. */
export function formatDecklist(lines: { code: string; qty: number }[]): string {
  return lines.map((l) => `${l.qty}x${l.code}`).join('\n')
}

/**
 * Format « Wants » de Cardmarket (Wants > Ajouter depuis une decklist) : `2x Nom OP01-025`.
 * Sans version précise : Cardmarket propose alors toutes les versions de la carte.
 */
export function formatCardmarketWants(lines: { code: string; qty: number; name?: string }[]): string {
  return lines.map((l) => `${l.qty}x ${l.name ? `${l.name} ` : ''}${l.code}`).join('\n')
}
