import 'fake-indexeddb/auto'
import { describe, expect, it } from 'vitest'
import { AppDB } from './db'
import { emptyState, syncOnce, type InRow, type OutRow, type Remote } from './sync'

/** Faux serveur avec la même règle que le vrai (trigger SQL) : une version plus ancienne ou égale n'écrase rien. */
function fakeServer() {
  const rows = new Map<string, InRow>()
  let clock = Date.parse('2026-11-28T00:00:00Z')
  let pushes = 0
  const remote: Remote = {
    async pull(since) {
      return [...rows.values()].filter((r) => !since || r.server_at > since).sort((a, b) => a.server_at.localeCompare(b.server_at))
    },
    async push(list: OutRow[]) {
      pushes++
      for (const r of list) {
        const k = `${r.kind}:${r.key}`
        const cur = rows.get(k)
        if (cur && r.updated_at <= cur.updated_at) continue
        clock += 1000
        rows.set(k, { ...r, data: structuredClone(r.data), server_at: new Date(clock).toISOString() })
      }
    },
  }
  return { remote, rows, pushes: () => pushes }
}

let n = 0
const device = () => new AppDB(`test-${n++}`)

describe('synchro', () => {
  it('envoie puis récupère sur un autre appareil', async () => {
    const { remote, rows } = fakeServer()
    const mac = device()
    const iphone = device()
    await mac.collection.put({ cardId: 'OP18-060', qty: 3, updatedAt: 100 })
    await mac.decks.put({ id: 'd1', name: 'Gunko', leader: 'OP18-060', cards: { 'OP18-084': 4 }, createdAt: 1, updatedAt: 100, deletedAt: null })

    const a = await syncOnce(mac, remote, emptyState())
    expect(a.pushed).toBe(2)
    expect(rows.size).toBe(2)

    const b = await syncOnce(iphone, remote, emptyState())
    expect(b.pulled).toBe(2)
    expect(b.pushed).toBe(0) // ce qui vient du serveur n'est pas renvoyé
    expect((await iphone.collection.get('OP18-060'))?.qty).toBe(3)
    expect((await iphone.decks.get('d1'))?.name).toBe('Gunko')
  })

  it('garde la modification la plus récente des deux côtés', async () => {
    const { remote } = fakeServer()
    const mac = device()
    const iphone = device()
    await mac.collection.bulkPut([
      { cardId: 'A', qty: 1, updatedAt: 100 },
      { cardId: 'B', qty: 1, updatedAt: 100 },
    ])
    let sMac = (await syncOnce(mac, remote, emptyState())).state
    let sPhone = (await syncOnce(iphone, remote, emptyState())).state

    // Hors ligne : A modifiée plus tard sur le Mac, B plus tard sur l'iPhone
    await mac.collection.bulkPut([
      { cardId: 'A', qty: 4, updatedAt: 300 },
      { cardId: 'B', qty: 2, updatedAt: 200 },
    ])
    await iphone.collection.bulkPut([
      { cardId: 'A', qty: 2, updatedAt: 200 },
      { cardId: 'B', qty: 3, updatedAt: 300 },
    ])
    sMac = (await syncOnce(mac, remote, sMac)).state
    sPhone = (await syncOnce(iphone, remote, sPhone)).state
    sMac = (await syncOnce(mac, remote, sMac)).state

    for (const d of [mac, iphone]) {
      expect((await d.collection.get('A'))?.qty).toBe(4)
      expect((await d.collection.get('B'))?.qty).toBe(3)
    }
  })

  it('propage les suppressions (douces) et ne renvoie rien quand rien ne change', async () => {
    const { remote, pushes } = fakeServer()
    const mac = device()
    const iphone = device()
    await mac.tournaments.put({ id: 't1', date: '2026-11-28', name: 'Boutique', leader: 'OP18-060', deckId: null, rounds: [], placement: null, players: null, notes: '', createdAt: 1, updatedAt: 100, deletedAt: null })
    let sMac = (await syncOnce(mac, remote, emptyState())).state
    let sPhone = (await syncOnce(iphone, remote, emptyState())).state
    await iphone.tournaments.update('t1', { deletedAt: 500, updatedAt: 500 })
    sPhone = (await syncOnce(iphone, remote, sPhone)).state
    sMac = (await syncOnce(mac, remote, sMac)).state
    expect((await mac.tournaments.get('t1'))?.deletedAt).toBe(500)

    const before = pushes()
    const again = await syncOnce(mac, remote, sMac)
    expect(again.pushed).toBe(0)
    expect(pushes()).toBe(before)
  })
})
