/**
 * Lecture des liens de partage du deck builder OPlayTCG :
 *   https://oplaytcg.com/deck-builder?d=2kFAosII…
 *
 * Le paramètre `d` est décodé localement, sans appel réseau. Deux versions existent :
 * - « 1… » : base64url de `LEADER|4xOP01-001,2xOP01-002…`
 * - « 2… » : suite de bits compacte en base64url, suivie d'un caractère de contrôle.
 *   Leader (facultatif), puis le nombre de cartes, puis pour chaque carte : famille (OP, ST, EB, PRB, P),
 *   numéro d'extension, numéro de carte et quantité. Une carte de la même extension que la précédente
 *   ne répète pas la famille ni l'extension.
 */

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'
const FAMILIES = ['OP', 'ST', 'EB', 'PRB', 'P']
const CODE_RE = /^[A-Za-z]{1,5}\d{0,3}-\d{1,4}[A-Za-z0-9_]*$/

export interface OplayDeck {
  leader: string | null
  entries: { code: string; qty: number }[]
}

/** Extrait le paramètre d= d'un lien OPlayTCG ; null si le texte n'en est pas un. */
export function findOplayCode(text: string): string | null {
  const m = text.match(/oplaytcg\.com\/[^\s]*[?&]d=([A-Za-z0-9_-]+)/i)
  return m ? m[1] : null
}

function checksum(s: string) {
  let t = 7
  for (let i = 0; i < s.length; i++) t = (31 * t + s.charCodeAt(i)) % 4093
  return ALPHABET[t % 64]
}

class BitReader {
  private pos = 0
  private readonly bits: number[]
  constructor(bits: number[]) {
    this.bits = bits
  }
  read(n: number) {
    if (this.pos + n > this.bits.length) throw new Error('lien tronqué')
    let v = 0
    for (let i = 0; i < n; i++) v = (v << 1) | this.bits[this.pos++]
    return v
  }
}

interface Parts {
  prefix: string
  set: number
}

function readCard(r: BitReader, withQty: boolean, prev: Parts | null): { code: string; qty: number; parts: Parts | null } {
  let prefix: string
  let set: number
  if (withQty && r.read(1) === 1) {
    if (!prev) throw new Error('extension précédente manquante')
    ;({ prefix, set } = prev)
  } else {
    const fam = r.read(4)
    if (fam === 15) {
      // Code écrit en toutes lettres (format inhabituel)
      const len = r.read(5) + 1
      let code = ''
      for (let i = 0; i < len; i++) code += String.fromCharCode(r.read(7))
      return { code, qty: withQty ? r.read(7) : 1, parts: null }
    }
    if (fam === 14) {
      const len = r.read(2) + 1
      prefix = ''
      for (let i = 0; i < len; i++) {
        const c = r.read(5)
        if (c > 25) throw new Error('lettre invalide')
        prefix += String.fromCharCode(65 + c)
      }
    } else {
      if (fam >= FAMILIES.length) throw new Error('famille inconnue')
      prefix = FAMILIES[fam]
    }
    set = r.read(7)
  }
  const num = r.read(10)
  const code = `${prefix}${set ? String(set).padStart(2, '0') : ''}-${String(num).padStart(3, '0')}`
  return { code, qty: withQty ? r.read(2) + 1 : 1, parts: { prefix, set } }
}

function decodeV2(s: string): OplayDeck | null {
  const payload = s.slice(1, -1)
  if (!payload || checksum(payload) !== s[s.length - 1]) return null
  const bits: number[] = []
  for (const ch of payload) {
    const v = ALPHABET.indexOf(ch)
    if (v < 0) return null
    for (let b = 5; b >= 0; b--) bits.push((v >> b) & 1)
  }
  try {
    const r = new BitReader(bits)
    let leader: string | null = null
    let prev: Parts | null = null
    if (r.read(1)) {
      const l = readCard(r, false, null)
      leader = l.code
      prev = l.parts
    }
    const count = r.read(7)
    if (count > 80) return null
    const entries: OplayDeck['entries'] = []
    for (let i = 0; i < count; i++) {
      const c = readCard(r, true, prev)
      prev = c.parts
      if (!CODE_RE.test(c.code) || c.qty <= 0) return null
      entries.push({ code: c.code, qty: c.qty })
    }
    return leader || entries.length ? { leader, entries } : null
  } catch {
    return null
  }
}

function decodeV1(s: string): OplayDeck | null {
  let raw: string
  try {
    raw = atob(s.slice(1).replace(/-/g, '+').replace(/_/g, '/'))
  } catch {
    return null
  }
  const bar = raw.indexOf('|')
  if (bar < 0) return null
  const l = raw.slice(0, bar).toUpperCase()
  const leader = l && CODE_RE.test(l) ? l : null
  const entries: OplayDeck['entries'] = []
  for (const part of raw.slice(bar + 1).split(',')) {
    const m = part.match(/^(\d{1,2})x([A-Za-z]{1,5}\d{0,3}-\d{1,4}[A-Za-z0-9_]*)$/i)
    if (m && Number(m[1]) > 0) entries.push({ qty: Number(m[1]), code: m[2].toUpperCase() })
  }
  return leader || entries.length ? { leader, entries } : null
}

/** Décode un lien ou un code OPlayTCG. Renvoie null s'il est invalide. */
export function decodeOplayDeck(input: string): OplayDeck | null {
  const code = findOplayCode(input) ?? input.trim()
  if (code.length < 2 || /\s/.test(code)) return null
  if (code[0] === '2') return decodeV2(code)
  if (code[0] === '1') return decodeV1(code)
  return null
}

/** Convertit un deck OPlayTCG en texte `1xCODE` (une ligne par carte) pour le lecteur de decklists. */
export function oplayToDecklist(deck: OplayDeck): string {
  return [...(deck.leader ? [`1x${deck.leader}`] : []), ...deck.entries.map((e) => `${e.qty}x${e.code}`)].join('\n')
}
