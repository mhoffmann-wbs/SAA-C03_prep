// Content tests over the architecture builder scenarios: each file parses and
// is named after its scenario, its ids line up, its services are in the
// catalog, and its rules tell its story: the reference (and every alternative)
// meets every requirement, each trap misses exactly what it says, every
// requirement can be missed, and a board of distractors alone fails.
import { describe, expect, it } from 'vitest'
import { type Board, checkBoard, entriesFor, ruleRefs, trapBoard } from '../builder/rules'
import { ITEMS } from './bank'
import { OBJECTIVE_BY_ID } from './blueprint'
import { BUILDER_FILES, SCENARIOS } from './builder'
import { type BuilderScenario, builderSchema, itemObjectives } from './schema'
import { SERVICE_BY_ID } from './services'
import { SIMS } from './sims'

const failing = (s: BuilderScenario, board: Board) =>
  checkBoard(s, board)
    .filter((r) => !r.met)
    .map((r) => r.id)

/** Entries placed where their zone doesn't allow, in slots that don't exist, or over a slot's max. */
function boardProblems(s: BuilderScenario, board: Board): string[] {
  return Object.entries(board).flatMap(([slotId, ids]) => {
    const slot = s.slots.find((x) => x.id === slotId)
    if (!slot) return [`no slot ${slotId}`]
    const allowed = new Set(entriesFor(s, slot).map((p) => p.id))
    return [
      ...ids.filter((id) => !allowed.has(id)).map((id) => `${id} can't go in ${slotId}`),
      ...(ids.length > slot.max ? [`${slotId} holds ${ids.length}, max ${slot.max}`] : []),
      ...(ids.length !== new Set(ids).size ? [`${slotId} repeats an entry`] : []),
    ]
  })
}

describe('architecture builder scenarios', () => {
  it('has scenarios', () => {
    expect(SCENARIOS.length).toBeGreaterThan(0)
  })

  it.each(Object.entries(BUILDER_FILES))('%s.json parses and is named after its scenario', (fileId, data) => {
    const parsed = builderSchema.safeParse(data)
    expect(parsed.success, parsed.error?.message).toBe(true)
    expect(parsed.data?.id).toBe(fileId)
  })

  it.each(SCENARIOS.map((s) => [s.id, s]))('%s: ids are unique and line up', (_, s) => {
    const unique = (ids: string[]) => expect(ids.length, ids.join()).toBe(new Set(ids).size)
    unique(s.slots.map((x) => x.id))
    unique(s.slots.map((x) => x.label))
    unique(s.palette.map((x) => x.label))
    unique(s.palette.map((x) => x.id))
    unique(s.requirements.map((x) => x.id))
    unique([...s.traps.map((x) => x.id), ...s.alternatives.map((x) => x.id)])
    const slots = new Set(s.slots.map((x) => x.id))
    const palette = new Set(s.palette.map((x) => x.id))
    const requirements = new Set(s.requirements.map((x) => x.id))
    const refs = s.requirements.map((q) => ruleRefs(q.rule))
    expect(refs.flatMap((r) => r.entries.filter((e) => !palette.has(e))), 'unknown entries in rules').toEqual([])
    expect(refs.flatMap((r) => r.slots.filter((e) => !slots.has(e))), 'unknown slots in rules').toEqual([])
    expect(s.traps.flatMap((t) => t.fails.filter((f) => !requirements.has(f))), 'unknown requirements in traps').toEqual([])
    expect(s.palette.filter((p) => !SERVICE_BY_ID.has(p.service)).map((p) => p.service), 'unknown catalog ids').toEqual([])
    expect(s.objectives.filter((o) => !OBJECTIVE_BY_ID.has(o))).toEqual([])
    // A second-Region slot needs the Region labels, and they mean nothing without one.
    expect(s.slots.some((x) => x.region === 'secondary')).toBe(s.regions !== undefined)
    // Every slot can hold something.
    expect(s.slots.filter((x) => entriesFor(s, x).length === 0).map((x) => x.id), 'slots nothing can go in').toEqual([])
  })

  it.each(SCENARIOS.map((s) => [s.id, s]))('%s: boards are legal', (_, s) => {
    expect(boardProblems(s, s.reference.board), 'reference').toEqual([])
    for (const b of [...s.alternatives, ...s.traps]) expect(boardProblems(s, trapBoard(s, b.change)), b.id).toEqual([])
  })

  it.each(SCENARIOS.map((s) => [s.id, s]))('%s: the rules tell the story', (_, s) => {
    expect(failing(s, s.reference.board), 'the reference must meet every requirement').toEqual([])
    for (const a of s.alternatives) expect(failing(s, trapBoard(s, a.change)), `alternative ${a.id}`).toEqual([])
    for (const t of s.traps) expect(failing(s, trapBoard(s, t.change)).sort(), `trap ${t.id}`).toEqual([...t.fails].sort())
    // Every requirement is missed by some trap, so each rule is shown to bite.
    const missed = new Set(s.traps.flatMap((t) => t.fails))
    expect(s.requirements.filter((q) => !missed.has(q.id)).map((q) => q.id), 'requirements no trap misses').toEqual([])
    // An empty board passes nothing worth checking.
    expect(failing(s, {}).length).toBeGreaterThan(0)
  })

  it.each(SCENARIOS.map((s) => [s.id, s]))('%s: every palette entry has a part, and distractors alone fail', (_, s) => {
    const inBoards = new Set(
      [s.reference.board, ...s.alternatives.map((a) => a.change), ...s.traps.map((t) => t.change)].flatMap((b) => Object.values(b).flat()),
    )
    const inRules = new Set(s.requirements.flatMap((q) => ruleRefs(q.rule).entries))
    expect(s.palette.filter((p) => !inBoards.has(p.id) && !inRules.has(p.id)).map((p) => p.id), 'unused palette entries').toEqual([])
    // Distractors: entries in no passing board. Fill every slot with them alone.
    const passing = new Set([s.reference.board, ...s.alternatives.map((a) => trapBoard(s, a.change))].flatMap((b) => Object.values(b).flat()))
    const distractors = s.palette.filter((p) => !passing.has(p.id)).map((p) => p.id)
    expect(distractors.length, 'a palette needs distractors').toBeGreaterThanOrEqual(2)
    const board = Object.fromEntries(
      s.slots.map((slot) => [
        slot.id,
        entriesFor(s, slot)
          .map((p) => p.id)
          .filter((id) => distractors.includes(id))
          .slice(0, slot.max),
      ]),
    )
    expect(failing(s, board).length).toBeGreaterThan(0)
  })

  it('uses single or multi bank items that test one of its objectives for "Now you try", none used elsewhere', () => {
    const problems = SCENARIOS.flatMap((s) =>
      s.tryItems.flatMap((id) => {
        const item = ITEMS.find((i) => i.id === id)
        if (!item) return [`${s.id}: no item ${id}`]
        if (item.kind !== 'single' && item.kind !== 'multi') return [`${s.id}: ${id} is a ${item.kind} item`]
        return itemObjectives(item).some((o) => s.objectives.includes(o)) ? [] : [`${s.id}: ${id} tests none of its objectives`]
      }),
    )
    expect(problems).toEqual([])
    const ids = [...SCENARIOS.flatMap((s) => s.tryItems), ...SIMS.flatMap((s) => s.tryItems)]
    expect(ids.filter((id, i) => ids.indexOf(id) !== i)).toEqual([])
  })
})
