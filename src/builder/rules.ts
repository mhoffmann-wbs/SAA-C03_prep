// The architecture builder's rule engine: pure functions over a board (slot id
// → palette entry ids). Each scenario requirement is a declarative rule (see
// builderRuleSchema); builder.test.ts checks that every scenario's reference
// board passes and every trap board fails exactly what it says it does.
import type { BuilderRule, BuilderScenario, BuilderSlot } from '../content/schema'

export type Board = Record<string, string[]>

type Selector = Pick<Extract<BuilderRule, { has: string[] }>, 'in' | 'zone' | 'region'>

/** The scenario's slots a rule's selector picks out. */
export const selectSlots = (slots: readonly BuilderSlot[], sel: Selector): BuilderSlot[] =>
  slots.filter((s) => (!sel.in || sel.in.includes(s.id)) && (!sel.zone || s.zone === sel.zone) && (!sel.region || s.region === sel.region))

/** How many of the entries sit in each selected slot. */
const hits = (board: Board, slots: readonly BuilderSlot[], entries: readonly string[]) =>
  slots.map((s) => ({ slot: s, n: (board[s.id] ?? []).filter((e) => entries.includes(e)).length }))

export function evaluate(rule: BuilderRule, board: Board, slots: readonly BuilderSlot[]): boolean {
  if ('all' in rule) return rule.all.every((r) => evaluate(r, board, slots))
  if ('any' in rule) return rule.any.some((r) => evaluate(r, board, slots))
  if ('not' in rule) return !evaluate(rule.not, board, slots)
  const picked = selectSlots(slots, rule)
  if ('has' in rule) return hits(board, picked, rule.has).some((h) => h.n > 0)
  if ('none' in rule) return hits(board, picked, rule.none).every((h) => h.n === 0)
  if ('spansAZs' in rule) {
    const zones = new Set(hits(board, picked, rule.spansAZs).flatMap((h) => (h.n > 0 && h.slot.az ? [h.slot.az] : [])))
    return zones.has('a') && zones.has('b')
  }
  const total = hits(board, picked, rule.count).reduce((sum, h) => sum + h.n, 0)
  return (rule.min === undefined || total >= rule.min) && (rule.max === undefined || total <= rule.max)
}

export interface RequirementResult {
  id: string
  met: boolean
}

/** Evaluates every requirement of the scenario against the board, in brief order. */
export const checkBoard = (scenario: BuilderScenario, board: Board): RequirementResult[] =>
  scenario.requirements.map((q) => ({ id: q.id, met: evaluate(q.rule, board, scenario.slots) }))

/** The reference board with a trap's slots swapped in. */
export const trapBoard = (scenario: BuilderScenario, change: Board): Board => ({ ...scenario.reference.board, ...change })

/** Every palette entry and slot id a rule mentions, for the content tests. */
export function ruleRefs(rule: BuilderRule): { entries: string[]; slots: string[] } {
  if ('all' in rule || 'any' in rule) {
    const parts = ('all' in rule ? rule.all : rule.any).map(ruleRefs)
    return { entries: parts.flatMap((p) => p.entries), slots: parts.flatMap((p) => p.slots) }
  }
  if ('not' in rule) return ruleRefs(rule.not)
  const entries = 'has' in rule ? rule.has : 'none' in rule ? rule.none : 'spansAZs' in rule ? rule.spansAZs : rule.count
  return { entries, slots: rule.in ?? [] }
}

/** Palette entries the learner may put in a slot. */
export const entriesFor = (scenario: BuilderScenario, slot: BuilderSlot) => scenario.palette.filter((p) => !p.zones || p.zones.includes(slot.zone))
