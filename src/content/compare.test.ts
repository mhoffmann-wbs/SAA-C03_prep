// Content tests over the trade-off comparators: each file parses and is named
// after its comparator, its table is complete, its ids line up, its services
// are in the catalog, and every "pick for me" card agrees with the rule.
import { describe, expect, it } from 'vitest'
import { recommend } from '../compare/recommend'
import { OBJECTIVE_BY_ID } from './blueprint'
import { COMPARATORS, COMPARE_FILES, COMPARE_ORDER } from './compare'
import { compareSchema } from './schema'
import { SERVICE_BY_ID } from './services'

describe('trade-off comparators', () => {
  it.each(Object.entries(COMPARE_FILES))('%s.json parses and is named after its comparator', (fileId, data) => {
    const parsed = compareSchema.safeParse(data)
    expect(parsed.success, parsed.error?.message).toBe(true)
    expect(parsed.data?.id).toBe(fileId)
  })

  it('lists every comparator in COMPARE_ORDER', () => {
    expect(COMPARATORS.map((c) => c.id).filter((id) => !(COMPARE_ORDER as readonly string[]).includes(id))).toEqual([])
  })

  it.each(COMPARATORS.map((c) => [c.id, c]))('%s: ids are unique and line up', (_, c) => {
    const unique = (ids: string[]) => expect(ids.length, ids.join()).toBe(new Set(ids).size)
    unique(c.columns.map((x) => x.id))
    unique(c.requirements.map((x) => x.id))
    unique(c.rows.map((x) => x.id))
    unique(c.cards.map((x) => x.id))
    const columns = c.columns.map((x) => x.id).sort()
    const requirements = new Set(c.requirements.map((x) => x.id))
    const rows = new Set(c.rows.map((x) => x.id))
    expect(c.rows.filter((r) => Object.keys(r.cells).sort().join() !== columns.join()).map((r) => r.id), 'rows with missing or extra cells').toEqual([])
    expect(c.rows.flatMap((r) => r.meets.filter((m) => !requirements.has(m))), 'unknown requirements in meets').toEqual([])
    expect(c.cards.flatMap((k) => k.requires.filter((m) => !requirements.has(m))), 'unknown requirements in cards').toEqual([])
    expect(c.cards.filter((k) => !rows.has(k.answer)).map((k) => k.id), 'cards whose answer is not a row').toEqual([])
    expect(c.objectives.filter((o) => !OBJECTIVE_BY_ID.has(o))).toEqual([])
    expect(c.rows.flatMap((r) => r.services.filter((s) => !SERVICE_BY_ID.has(s))), 'unknown catalog ids').toEqual([])
  })

  it.each(COMPARATORS.map((c) => [c.id, c]))('%s: every requirement tells rows apart and every card agrees with the rule', (_, c) => {
    // A requirement every row meets, or none does, filters nothing.
    expect(c.requirements.filter((q) => c.rows.every((r) => r.meets.includes(q.id)) || !c.rows.some((r) => r.meets.includes(q.id))).map((q) => q.id)).toEqual([])
    expect(c.cards.filter((k) => recommend(c.rows, k.requires)?.id !== k.answer).map((k) => `${k.id} → ${recommend(c.rows, k.requires)?.id}`)).toEqual([])
    // Every row can be the pick: asking for exactly what it meets selects it
    // (if an earlier row met all of that, it would win every subset too).
    expect(c.rows.filter((r) => recommend(c.rows, r.meets)?.id !== r.id).map((r) => `${r.id} → ${recommend(c.rows, r.meets)?.id}`), 'rows that can never be picked').toEqual([])
    // The round should land on at least half the rows, not one favourite.
    expect(new Set(c.cards.map((k) => k.answer)).size).toBeGreaterThanOrEqual(Math.ceil(c.rows.length / 2))
  })
})
