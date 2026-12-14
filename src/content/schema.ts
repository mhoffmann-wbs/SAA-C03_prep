// Zod schema for question-bank items. Items live as JSON arrays in
// src/content/questions/<taskId>.json and are rendered generically.
// Cross-checks against the blueprint and the service catalog (task, objective
// and service ids) live in the content tests, so this file stays independent
// of that data.
import { z } from 'zod'

const nonEmpty = z.string().trim().min(1)

const TASK_ID = /^[1-4]\.[1-5]$/
const OBJECTIVE_ID = /^[1-4]\.[1-5]\.\d+$/

const option = z.object({
  text: nonEmpty,
  correct: z.boolean(),
  /** Why this option is right, or why it misses the stated constraint. */
  rationale: nonEmpty,
})

export const COUNT_WORDS = ['', 'ONE', 'TWO', 'THREE', 'FOUR'] as const

/** Fields every choice question has, including case-study parts. */
const choiceBase = {
  /** Objective ids this question tests, e.g. ["2.3.7"]. */
  objectives: z.array(z.string().regex(OBJECTIVE_ID)).min(1),
  stem: nonEmpty,
  explanation: nonEmpty,
}

const singleBody = z.object({
  ...choiceBase,
  kind: z.literal('single'),
  options: z.array(option).length(4),
})

const multiBody = z.object({
  ...choiceBase,
  kind: z.literal('multi'),
  /** How many options to pick; the stem must say "(Select TWO.)" etc. */
  select: z.number().int().min(2).max(3),
  options: z.array(option).min(5).max(6),
})

const base = {
  /** `${taskId}-NNN`, e.g. "3.2-014". */
  id: z.string().regex(/^[1-4]\.[1-5]-\d{3}$/),
  taskId: z.string().regex(TASK_ID),
  /** Catalog ids of the AWS services the item is about (services.ts). */
  services: z.array(z.string()).optional(),
  /** AWS documentation backing facts such as quotas, prices or model details. */
  sourceLinks: z.array(z.url()).optional(),
}

const single = singleBody.extend(base)
const multi = multiBody.extend(base)

const order = z.object({
  ...base,
  ...choiceBase,
  kind: z.literal('order'),
  /** The steps in the correct order; the learner starts from a scrambled order. */
  steps: z.array(nonEmpty).min(3).max(5),
})

const match = z.object({
  ...base,
  ...choiceBase,
  kind: z.literal('match'),
  /** Each prompt and the response it matches. */
  pairs: z.array(z.object({ prompt: nonEmpty, answer: nonEmpty })).min(3).max(5),
  /** Extra responses that match no prompt. */
  distractors: z.array(nonEmpty).max(3).optional(),
})

const casePart = z.discriminatedUnion('kind', [singleBody, multiBody])

const caseStudy = z.object({
  ...base,
  kind: z.literal('case'),
  /** Shared scenario shown above every part. */
  scenario: nonEmpty,
  /** Each part is scored separately, as on the exam. */
  parts: z.array(casePart).min(2).max(4),
})

type ChoiceLike = { kind: 'single' | 'multi'; stem: string; options: { text: string; correct: boolean }[]; select?: number }

function checkChoice(q: ChoiceLike, ctx: z.RefinementCtx, path: (string | number)[]) {
  const correct = q.options.filter((o) => o.correct).length
  const want = q.kind === 'single' ? 1 : q.select!
  if (correct !== want) ctx.addIssue({ code: 'custom', path, message: `has ${correct} correct options, expected ${want}` })
  if (q.kind === 'multi' && !q.stem.includes(`(Select ${COUNT_WORDS[want]}.)`))
    ctx.addIssue({ code: 'custom', path, message: `stem must say "(Select ${COUNT_WORDS[want]}.)"` })
  const texts = q.options.map((o) => o.text.trim().toLowerCase())
  if (new Set(texts).size !== texts.length) ctx.addIssue({ code: 'custom', path, message: 'has duplicate options' })
}

export const itemSchema = z.discriminatedUnion('kind', [single, multi, order, match, caseStudy]).superRefine((item, ctx) => {
  if (!item.id.startsWith(`${item.taskId}-`)) ctx.addIssue({ code: 'custom', path: ['id'], message: `id must start with "${item.taskId}-"` })
  switch (item.kind) {
    case 'single':
    case 'multi':
      checkChoice(item, ctx, ['options'])
      break
    case 'case':
      item.parts.forEach((part, i) => checkChoice(part, ctx, ['parts', i]))
      break
    case 'order':
      if (new Set(item.steps).size !== item.steps.length) ctx.addIssue({ code: 'custom', path: ['steps'], message: 'has duplicate steps' })
      break
    case 'match': {
      const responses = [...item.pairs.map((p) => p.answer), ...(item.distractors ?? [])]
      if (new Set(responses).size !== responses.length)
        ctx.addIssue({ code: 'custom', path: ['pairs'], message: 'every prompt needs its own response, distinct from the distractors' })
      break
    }
  }
})

export const itemFileSchema = z.array(itemSchema)

export type Item = z.infer<typeof itemSchema>
export type ItemKind = Item['kind']
export type ChoiceQuestion = z.infer<typeof casePart>

/** MC and MR are the core; the rest sit behind the extended-kinds toggle. */
export const EXTENDED_KINDS: readonly ItemKind[] = ['order', 'match', 'case']
export const isExtended = (item: Item) => EXTENDED_KINDS.includes(item.kind)

/** Objective ids an item tests (case items: the union of their parts'). */
export const itemObjectives = (item: Item): string[] =>
  item.kind === 'case' ? [...new Set(item.parts.flatMap((p) => p.objectives))] : item.objectives

/** Scored questions an item counts as: one per case part, otherwise one. */
export const scoredCount = (item: Item) => (item.kind === 'case' ? item.parts.length : 1)

/** The text that identifies an item in lists: its stem, or a case study's scenario. */
export const itemSummary = (item: Item) => (item.kind === 'case' ? item.scenario : item.stem)

/** Domains lessons may link to: AWS documentation, product pages and AWS-run sites. */
const LESSON_LINK = /^https:\/\/(docs\.aws\.amazon\.com|aws\.amazon\.com|repost\.aws|calculator\.aws|health\.aws\.amazon\.com)\//

export const lessonMetaSchema = z.object({
  taskId: z.string().regex(TASK_ID),
  /** Date the lesson's AWS facts were last checked. */
  updated: z.iso.date(),
  /** One or two sentences: what the learner must take away. */
  tldr: nonEmpty,
  /** Objective ids the lesson teaches; a content test requires all of the task's. */
  objectivesCovered: z.array(z.string()).min(1),
  /** Catalog ids shown in the lesson's AWS services section (`<Services ids={meta.services} />`). */
  services: z.array(z.string()).min(1),
  /** Sources for the lesson's AWS facts. */
  links: z.array(z.object({ title: nonEmpty, url: z.url().regex(LESSON_LINK) })).min(1),
})

export type LessonMeta = z.infer<typeof lessonMetaSchema>

/** A print-ready guide (src/content/guides/<slug>.mdx), e.g. the cheat sheet. */
export const guideMetaSchema = z.object({
  slug: z.string().regex(/^[a-z-]+$/),
  title: nonEmpty,
  /** Date the guide's facts were last checked against the exam guide and AWS pages. */
  updated: z.iso.date(),
  summary: nonEmpty,
  links: z.array(z.object({ title: nonEmpty, url: z.url().regex(LESSON_LINK) })).min(1),
})

export type GuideMeta = z.infer<typeof guideMetaSchema>

/**
 * An optional console walkthrough (src/content/walkthroughs/<id>.mdx), done in
 * the learner's own AWS account. `steps` are the checklist labels: one per `###`
 * heading under `## Steps` and `## Teardown`, in order. Ticked steps are stored
 * in progress by index, so append steps rather than reorder them.
 */
export const walkthroughMetaSchema = z.object({
  id: z.string().regex(/^[a-z][a-z0-9-]*$/),
  title: nonEmpty,
  /** One sentence on what the learner does and sees. */
  summary: nonEmpty,
  /** Date the console steps and prices were last checked against AWS pages. */
  updated: z.iso.date(),
  /** Lessons that link to the walkthrough. */
  tasks: z.array(z.string().regex(TASK_ID)).min(1),
  minutes: z.number().int().positive(),
  /** Estimated cost in plain words, e.g. "Under 0.05 USD". */
  cost: nonEmpty,
  /** How to keep the cost at the estimate. */
  stayCheap: nonEmpty,
  steps: z.array(nonEmpty).min(2),
  links: z.array(z.object({ title: nonEmpty, url: z.url().regex(LESSON_LINK) })).min(1),
})

export type WalkthroughMeta = z.infer<typeof walkthroughMetaSchema>

// Service-matcher drills (src/content/drills/<deckId>.json). Card ids are
// `<deckId>-NN` and are stored in progress, so never renumber or reuse one.

const drillBase = {
  id: z.string().regex(/^[a-z][a-z0-9-]*$/),
  title: nonEmpty,
  /** One sentence on what the deck drills. */
  description: nonEmpty,
  /** Tasks whose lessons link to the deck. */
  tasks: z.array(z.string().regex(TASK_ID)).min(1),
  sourceLinks: z.array(z.url().regex(LESSON_LINK)).optional(),
}

/** "Which service?": a scenario and four services to pick from. */
const whichDeck = z.object({
  ...drillBase,
  kind: z.literal('which'),
  cards: z
    .array(
      z.object({
        id: z.string(),
        prompt: nonEmpty,
        /** Service id of the answer. */
        answer: nonEmpty,
        /** Exactly three service ids that each miss the scenario. */
        distractors: z.array(nonEmpty).length(3),
        /** Optional note on why the answer fits, shown after the pick. */
        why: nonEmpty.optional(),
      }),
    )
    .min(8),
})

/** Sorter: put each item into one of 2–4 buckets. */
const sortDeck = z.object({
  ...drillBase,
  kind: z.literal('sort'),
  buckets: z.array(z.object({ id: nonEmpty, label: nonEmpty })).min(2).max(4),
  items: z.array(z.object({ id: z.string(), text: nonEmpty, bucket: nonEmpty, why: nonEmpty })).min(8),
})

/**
 * Requirement cues: read a stem, pick the phrase that decides it, then the
 * design pattern that phrase points to. Teaches reading the qualifier first.
 */
const cueDeck = z.object({
  ...drillBase,
  kind: z.literal('cue'),
  /** The design patterns the deck's cards point to ("Multi-AZ deployment", "gateway VPC endpoint"…). */
  patterns: z
    .array(z.object({ id: z.string().regex(/^[a-z][a-z0-9-]*$/), label: nonEmpty, /** One line on what the pattern is. */ text: nonEmpty }))
    .min(4),
  cards: z
    .array(
      z.object({
        id: z.string(),
        stem: nonEmpty,
        /** The phrase in the stem that decides the design, quoted exactly. */
        cue: nonEmpty,
        /** Two or three other phrases from the stem that don't decide it. */
        decoys: z.array(nonEmpty).min(2).max(3),
        /** Pattern id of the answer. */
        pattern: nonEmpty,
        /** Exactly three pattern ids that the cue rules out. */
        distractors: z.array(nonEmpty).length(3),
        /** Why the cue points to the pattern, shown after the picks. */
        why: nonEmpty,
      }),
    )
    .min(8),
})

export const drillDeckSchema = z.discriminatedUnion('kind', [whichDeck, sortDeck, cueDeck]).superRefine((deck, ctx) => {
  const ids = deck.kind === 'sort' ? deck.items.map((i) => i.id) : deck.cards.map((c) => c.id)
  ids.forEach((id, i) => {
    if (id !== `${deck.id}-${String(i + 1).padStart(2, '0')}`)
      ctx.addIssue({ code: 'custom', message: `card ${i + 1} must have id ${deck.id}-${String(i + 1).padStart(2, '0')}, not ${id}` })
  })
  if (deck.kind === 'which')
    for (const c of deck.cards)
      if (new Set([c.answer, ...c.distractors]).size !== 4) ctx.addIssue({ code: 'custom', message: `${c.id}: the four services must differ` })
  if (deck.kind === 'sort') {
    const buckets = new Set(deck.buckets.map((b) => b.id))
    for (const i of deck.items) if (!buckets.has(i.bucket)) ctx.addIssue({ code: 'custom', message: `${i.id}: unknown bucket ${i.bucket}` })
  }
  if (deck.kind === 'cue') {
    const patterns = new Set(deck.patterns.map((p) => p.id))
    if (patterns.size !== deck.patterns.length) ctx.addIssue({ code: 'custom', message: 'pattern ids must be unique' })
    for (const c of deck.cards) {
      for (const id of [c.pattern, ...c.distractors]) if (!patterns.has(id)) ctx.addIssue({ code: 'custom', message: `${c.id}: unknown pattern ${id}` })
      if (new Set([c.pattern, ...c.distractors]).size !== 4) ctx.addIssue({ code: 'custom', message: `${c.id}: the four patterns must differ` })
      const phrases = [c.cue, ...c.decoys]
      for (const p of phrases) if (!c.stem.includes(p)) ctx.addIssue({ code: 'custom', message: `${c.id}: "${p}" is not in the stem` })
      if (new Set(phrases.map((p) => p.toLowerCase())).size !== phrases.length) ctx.addIssue({ code: 'custom', message: `${c.id}: the phrases must differ` })
    }
  }
})

export type DrillDeck = z.infer<typeof drillDeckSchema>
export type WhichDeck = Extract<DrillDeck, { kind: 'which' }>
export type SortDeck = Extract<DrillDeck, { kind: 'sort' }>
export type CueDeck = Extract<DrillDeck, { kind: 'cue' }>

// Built-in flashcards (src/content/flashcards/<taskId>.json). Card ids are
// `<taskId>-cNN` in file order and are stored in progress, so append, never
// renumber. Service cards are generated from the catalog, not written here.
export const cardSchema = z
  .object({
    id: z.string().regex(/^[1-4]\.[1-5]-c\d{2}$/),
    objectiveId: z.string().regex(OBJECTIVE_ID),
    front: nonEmpty,
    back: nonEmpty,
  })
  .superRefine((card, ctx) => {
    if (!card.objectiveId.startsWith(`${card.id.split('-')[0]}.`))
      ctx.addIssue({ code: 'custom', message: 'objectiveId must belong to the task in the id', path: ['objectiveId'] })
  })

export const cardFileSchema = z.array(cardSchema)

export type Card = z.infer<typeof cardSchema>

// Concept simulators (src/content/sims/<simId>.json). The interactive part is
// a component in src/sims/, registered in src/sims/registry.ts with a Zod
// schema for its `params`; the copy and the parameters stay here as data.
export const simSchema = z.object({
  id: z.string().regex(/^[a-z][a-z0-9-]*$/),
  title: nonEmpty,
  /** One sentence for the simulator list. */
  description: nonEmpty,
  /** What to try first, shown above the simulator. */
  intro: nonEmpty,
  /** Objective ids the simulator teaches; lessons of their tasks link to it. */
  objectives: z.array(z.string().regex(OBJECTIVE_ID)).min(1),
  /** Exam-relevant points, shown below the simulator. */
  takeaways: z.array(nonEmpty).min(2),
  /** 2–3 single or multi bank items for "Now you try"; each tests one of the objectives. */
  tryItems: z.array(z.string()).min(2).max(3),
  /** Sources for any AWS fact the simulator states. */
  links: z.array(z.object({ title: nonEmpty, url: z.url().regex(LESSON_LINK) })).optional(),
  /** Simulator-specific copy and parameters, validated by the registry's schema. */
  params: z.unknown(),
})

export type Sim = z.infer<typeof simSchema>

// Trade-off comparators (src/content/compare/<id>.json): a side-by-side table
// the learner filters by requirement, and a "pick for me" round. The rule is
// generic (src/compare/recommend.ts): the first row, in file order, that meets
// every requirement asked for. So rows go simplest or cheapest first, and a
// test checks every card's answer against the rule.
const compareId = z.string().regex(/^[a-z][a-z0-9-]*$/)
const source = z.object({ title: nonEmpty, url: z.url().regex(LESSON_LINK) })

export const compareSchema = z.object({
  id: compareId,
  title: nonEmpty,
  /** One sentence for the comparator list. */
  description: nonEmpty,
  /** What to try first, shown above the table. */
  intro: nonEmpty,
  /** Objective ids the comparator covers; lessons of their tasks link to it. */
  objectives: z.array(z.string().regex(OBJECTIVE_ID)).min(1),
  /** The table's columns after the row label. */
  columns: z.array(z.object({ id: compareId, label: nonEmpty })).min(2),
  /** Requirements the learner can tick; a row meets those listed in its `meets`. */
  requirements: z.array(z.object({ id: compareId, label: nonEmpty })).min(3),
  /** Simplest or cheapest first: the rule picks the first row that meets everything asked for. */
  rows: z
    .array(
      z.object({
        id: compareId,
        label: nonEmpty,
        /** Catalog ids the row is about, so the service catalog can link back. */
        services: z.array(z.string()).min(1),
        cells: z.record(z.string(), nonEmpty),
        meets: z.array(compareId),
        source,
      }),
    )
    .min(3),
  /** "Pick for me" cards: a Brightwater need, the requirements it implies and the row that fits. */
  cards: z.array(z.object({ id: compareId, text: nonEmpty, requires: z.array(compareId).min(1), answer: compareId, why: nonEmpty })).min(6),
  /** Exam-relevant points, shown below the table. */
  takeaways: z.array(nonEmpty).min(2),
  links: z.array(source).optional(),
})

export type Comparator = z.infer<typeof compareSchema>

// Architecture builder scenarios (src/content/builder/<id>.json): a Brightwater
// brief with 3–6 requirements and a fixed slot board (zones across two AZs,
// optionally a second Region). The learner fills slots from a palette of
// catalog entries; each requirement is a declarative rule over the board,
// evaluated by src/builder/rules.ts. The reference board must pass every rule
// and each trap board must fail exactly the requirements it names.
const builderId = z.string().regex(/^[a-z][a-z0-9-]*$/)

/**
 * Board zones, in the order the board draws them. vpc (VPC-wide parts such as
 * gateways and gateway endpoints), public, private and data sit inside the VPC;
 * regional holds Regional services outside it.
 */
export const BUILDER_ZONES = ['edge', 'vpc', 'public', 'private', 'data', 'regional', 'controls', 'onprem'] as const
export type BuilderZone = (typeof BUILDER_ZONES)[number]

/** Which slots a rule looks at: all of the given filters must match (none given means the whole board). */
const slotSelector = {
  /** Slot ids. */
  in: z.array(builderId).min(1).optional(),
  zone: z.enum(BUILDER_ZONES).optional(),
  region: z.enum(['primary', 'secondary']).optional(),
}
const entries = z.array(builderId).min(1)

export type BuilderRule =
  | { has: string[]; in?: string[]; zone?: BuilderZone; region?: 'primary' | 'secondary' }
  | { none: string[]; in?: string[]; zone?: BuilderZone; region?: 'primary' | 'secondary' }
  | { spansAZs: string[]; in?: string[]; zone?: BuilderZone; region?: 'primary' | 'secondary' }
  | { count: string[]; min?: number; max?: number; in?: string[]; zone?: BuilderZone; region?: 'primary' | 'secondary' }
  | { all: BuilderRule[] }
  | { any: BuilderRule[] }
  | { not: BuilderRule }

export const builderRuleSchema: z.ZodType<BuilderRule> = z.lazy(() =>
  z.union([
    /** At least one of the entries is in a selected slot. */
    z.strictObject({ has: entries, ...slotSelector }),
    /** None of the entries is in any selected slot. */
    z.strictObject({ none: entries, ...slotSelector }),
    /** The entries sit in selected slots of both AZs (a and b). */
    z.strictObject({ spansAZs: entries, ...slotSelector }),
    /** How many times the entries are placed in selected slots. */
    z
      .strictObject({ count: entries, min: z.number().int().min(0).optional(), max: z.number().int().min(0).optional(), ...slotSelector })
      .refine((r) => r.min !== undefined || r.max !== undefined, 'count needs min or max'),
    z.strictObject({ all: z.array(builderRuleSchema).min(2) }),
    z.strictObject({ any: z.array(builderRuleSchema).min(2) }),
    z.strictObject({ not: builderRuleSchema }),
  ]),
)

/** Slot id → palette entry ids placed in it. */
const boardSchema = z.record(builderId, z.array(builderId))

export const builderSchema = z.object({
  id: builderId,
  title: nonEmpty,
  /** One sentence for the scenario list. */
  description: nonEmpty,
  /** The Brightwater brief: who asks for what, and why. */
  brief: nonEmpty,
  /** Objective ids the scenario practises; lessons of their tasks link to it. */
  objectives: z.array(z.string().regex(OBJECTIVE_ID)).min(1),
  /** Labels for the Regions when the board has secondary-Region slots. */
  regions: z.object({ primary: nonEmpty, secondary: nonEmpty }).optional(),
  slots: z
    .array(
      z.object({
        id: builderId,
        label: nonEmpty,
        zone: z.enum(BUILDER_ZONES),
        /** Set for per-AZ slots; slots without it span the Region (or sit outside the VPC). */
        az: z.enum(['a', 'b']).optional(),
        region: z.enum(['primary', 'secondary']).default('primary'),
        /** Most entries the slot holds. */
        max: z.number().int().min(1).max(4).default(3),
      }),
    )
    .min(3),
  palette: z
    .array(
      z.object({
        id: builderId,
        label: nonEmpty,
        /** Catalog id, for the link and so the service catalog can link back. */
        service: z.string(),
        /** Zones the entry can be placed in; omitted means any. */
        zones: z.array(z.enum(BUILDER_ZONES)).min(1).optional(),
        /** A short hint shown under the label in the palette. */
        note: nonEmpty.optional(),
      }),
    )
    .min(6),
  requirements: z
    .array(
      z.object({
        id: builderId,
        /** The requirement as the brief states it. */
        text: nonEmpty,
        rule: builderRuleSchema,
        /** Why the board meets it, shown on a pass. */
        pass: nonEmpty,
        /** What is missing or wrong, shown on a miss (without giving the whole answer away). */
        miss: nonEmpty,
      }),
    )
    .min(3)
    .max(6),
  /** One design that meets every requirement, and why. */
  reference: z.object({ board: boardSchema, why: nonEmpty }),
  /** Other boards that also meet every requirement (for example a regional NAT gateway instead of one per AZ). */
  alternatives: z.array(z.object({ id: builderId, label: nonEmpty, change: boardSchema })).default([]),
  /** Designs that look right but miss: the reference with some slots replaced, and the requirements each fails. */
  traps: z.array(z.object({ id: builderId, label: nonEmpty, change: boardSchema, fails: z.array(builderId).min(1) })).min(2),
  /** Exam-relevant points, shown after a check. */
  takeaways: z.array(nonEmpty).min(2),
  /** 2–3 single or multi bank items for "Now you try"; each tests one of the objectives. */
  tryItems: z.array(z.string()).min(2).max(3),
  links: z.array(source).min(1),
})

export type BuilderScenario = z.infer<typeof builderSchema>
export type BuilderSlot = BuilderScenario['slots'][number]
