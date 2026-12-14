// S3 lifecycle and transfer: a lifecycle rule built along a timeline, checked
// against the lessons' rules (4.1), and a transfer-path picker for a data size
// and a deadline (4.1, 3.5).
// The rules are the lessons': transitions only go down the waterfall (Standard,
// then Standard-IA or Intelligent-Tiering, then One Zone-IA or Glacier Instant
// Retrieval, then Glacier Flexible Retrieval, then Deep Archive); a class can't
// be left before its minimum storage duration (30, 30, 90, 90 and 180 days) and
// leaving early bills the rest; Standard-IA, One Zone-IA and Glacier Instant
// Retrieval bill at least 128 KB per object, the two Glacier archive classes add
// 40 KB per object; lifecycle doesn't transition objects under 128 KB by
// default; Glacier Flexible Retrieval restores take minutes (Expedited), hours
// (Standard) or 5 to 12 hours (Bulk, free) and Deep Archive takes up to 48
// hours; Intelligent-Tiering has no retrieval fee and no minimum duration but a
// per-object monitoring fee, and doesn't monitor objects under 128 KB. For
// transfer: DataSync when the link can carry the data in time, a Snow device
// when it can't, Direct Connect for large ongoing flows, Transfer Acceleration
// for far-away clients, Transfer Family for partners that keep SFTP.
// Every price, rate, speed and lead time is illustrative.
import { z } from 'zod'

const nonEmpty = z.string().trim().min(1)
const slug = z.string().regex(/^[a-z][a-z0-9-]*$/)

export const CLASS_IDS = ['standard', 'intelligent-tiering', 'standard-ia', 'one-zone-ia', 'glacier-ir', 'glacier-fr', 'deep-archive'] as const
export type ClassId = (typeof CLASS_IDS)[number]
export const COLD_CLASSES = CLASS_IDS.filter((c) => c !== 'standard')

export const PATH_IDS = ['datasync', 'snowball', 'direct-connect', 'transfer-acceleration', 'transfer-family'] as const
export type PathId = (typeof PATH_IDS)[number]
export const OPTIONS = [...CLASS_IDS, 'datasync', 'snowball', 'direct-connect', 'transfer-acceleration', 'transfer-family'] as const
export type Option = (typeof OPTIONS)[number]

export const TRAITS = ['daily', 'unknown', 'monthly', 'recreatable', 'quarterly', 'yearly', 'rare', 'online-copy', 'link-too-slow', 'ongoing-large', 'far-clients', 'partner-sftp'] as const
export type Trait = (typeof TRAITS)[number]

const classSchema = z.object({
  id: z.enum(CLASS_IDS),
  label: nonEmpty,
  /** Position on the waterfall: a transition must go to a higher rank. */
  rank: z.number().int().min(0).max(4),
  minDays: z.number().int().min(0),
  /** How each object is billed: as is, at least 128 KB, or with 40 KB of metadata added. */
  sizeRule: z.enum(['none', 'min128', 'plus40']),
  /** Whether the data survives the loss of one AZ. */
  multiAz: z.boolean(),
  /** Illustrative dollars per GB-month. Intelligent-Tiering uses `rates.intelligentTiering`. */
  storagePerGb: z.number().min(0),
  /** Ways to read the data. `maxHours` is how long it can take; `perGb` is illustrative. */
  retrieval: z.array(z.object({ label: nonEmpty, maxHours: z.number().min(0), perGb: z.number().min(0) })).min(1),
})

const datasetSchema = z.object({
  id: slug,
  label: nonEmpty,
  text: nonEmpty,
  objects: z.number().int().positive(),
  avgKb: z.number().positive(),
  pattern: z.enum(['known', 'unknown']),
  hotDays: z.number().int().min(1),
  /** Times the whole set is read each month while it is hot. */
  hotReadsPerMonth: z.number().min(0),
  /** Share of objects still read after the hot period. */
  touchedShare: z.number().min(0).max(1),
  /** Times the whole set is read each year after the hot period. */
  coldReadsPerYear: z.number().min(0),
  /** The longest an after-hot read may wait, in hours. */
  maxWaitHours: z.number().min(0),
  keepDays: z.number().int().positive(),
  mustSurviveAz: z.boolean(),
})

export const paramsSchema = z.object({
  classes: z.array(classSchema).length(CLASS_IDS.length),
  datasets: z.array(datasetSchema).min(3),
  rates: z.object({
    transitionPer1000: z.number().positive(),
    monitoringPer1000: z.number().positive(),
    intelligentTiering: z.object({ frequentPerGb: z.number().positive(), archiveInstantPerGb: z.number().positive() }),
  }),
  transfer: z.object({
    usableShare: z.number().min(0.1).max(1),
    sizeStopsGb: z.array(z.number().positive()).min(4),
    links: z.array(z.object({ id: slug, label: nonEmpty, mbps: z.number().positive() })).min(2),
    kinds: z.array(z.object({ id: z.enum(['one-time', 'ongoing', 'far-clients']), label: nonEmpty })).length(3),
    maxDeadlineDays: z.number().int().min(30),
    snowball: z.object({ capacityGb: z.number().positive(), turnaroundDays: z.number().positive() }),
    directConnect: z.object({ portMbps: z.number().positive(), leadDays: z.number().positive() }),
    acceleration: z.object({ speedup: z.number().min(1) }),
    /** At or above this many GB per run, an ongoing flow is "large". */
    largeOngoingGb: z.number().positive(),
  }),
  options: z.array(z.object({ id: z.enum(OPTIONS), label: nonEmpty, fit: nonEmpty })).length(OPTIONS.length),
  cards: z
    .array(z.object({ id: slug, text: nonEmpty, traits: z.array(z.enum(TRAITS)).min(1), answer: z.enum(OPTIONS), why: nonEmpty }))
    .min(8),
})

export type LifecycleParams = z.infer<typeof paramsSchema>
export type StorageClass = z.infer<typeof classSchema>
export type Dataset = z.infer<typeof datasetSchema>

/**
 * The service or class a need points to. Transfers: partners that keep SFTP
 * use Transfer Family; far-away clients use Transfer Acceleration; large
 * ongoing flows use Direct Connect; a link that can't carry a one-time copy
 * in time calls for a Snow device; otherwise DataSync. Storage: unknown
 * patterns use Intelligent-Tiering, then the class follows how often the data
 * is read, and re-creatable monthly data may sit in one AZ.
 */
export function recommend(traits: readonly Trait[]): Option {
  const has = (t: Trait) => traits.includes(t)
  if (has('partner-sftp')) return 'transfer-family'
  if (has('far-clients')) return 'transfer-acceleration'
  if (has('ongoing-large')) return 'direct-connect'
  if (has('link-too-slow')) return 'snowball'
  if (has('online-copy')) return 'datasync'
  if (has('unknown')) return 'intelligent-tiering'
  if (has('daily')) return 'standard'
  if (has('monthly')) return has('recreatable') ? 'one-zone-ia' : 'standard-ia'
  if (has('quarterly')) return 'glacier-ir'
  if (has('yearly')) return 'glacier-fr'
  if (has('rare')) return 'deep-archive'
  throw new Error('A need must name an access pattern or a transfer situation')
}

// ---------------------------------------------------------------- lifecycle

export interface Transition {
  cls: Exclude<ClassId, 'standard'>
  day: number
}
export interface LifecycleConfig {
  transitions: Transition[]
  /** Day the objects expire, or null for never. */
  expireDay: number | null
  /** Whether an object size filter lets objects under 128 KB transition. */
  overrideSize: boolean
}
export interface Segment {
  cls: ClassId
  from: number
  to: number
}

export const windowDays = (ds: Dataset) => ds.keepDays + 365
const classOf = (p: LifecycleParams, cid: ClassId) => p.classes.find((c) => c.id === cid)!
export const fastestHours = (c: StorageClass) => Math.min(...c.retrieval.map((r) => r.maxHours))
/** Lifecycle skips objects under 128 KB unless a size filter says otherwise. */
export const skipsTransitions = (ds: Dataset, cfg: LifecycleConfig) => ds.avgKb < 128 && !cfg.overrideSize

/** Where the objects sit on each day, in time order. A rule only counts before expiry. */
export function segments(p: LifecycleParams, ds: Dataset, cfg: LifecycleConfig): Segment[] {
  const end = cfg.expireDay ?? windowDays(ds)
  const moves = skipsTransitions(ds, cfg)
    ? []
    : [...cfg.transitions].filter((t) => t.day < end).sort((a, b) => a.day - b.day || classOf(p, a.cls).rank - classOf(p, b.cls).rank)
  const out: Segment[] = []
  let cls: ClassId = 'standard'
  let from = 0
  for (const t of moves) {
    out.push({ cls, from, to: t.day })
    cls = t.cls
    from = t.day
  }
  out.push({ cls, from, to: end })
  return out
}

export type IssueKind =
  | 'order'
  | 'too-soon'
  | 'expires-early'
  | 'hot-too-cold'
  | 'too-slow'
  | 'one-zone'
  | 'early-deletion'
  | 'never-expires'
  | 'small-skipped'
  | 'small-billed'
  | 'unknown-pattern'
  | 'after-expiry'
export interface Issue {
  kind: IssueKind
  severity: 'error' | 'warning'
  text: string
}

const hours = (h: number) => (h < 1 ? `${Math.round(h * 60)} minutes` : `${h} hours`)

export function review(p: LifecycleParams, ds: Dataset, cfg: LifecycleConfig): Issue[] {
  const issues: Issue[] = []
  const add = (kind: IssueKind, severity: Issue['severity'], text: string) => issues.push({ kind, severity, text })
  const label = (c: ClassId) => classOf(p, c).label

  if (skipsTransitions(ds, cfg)) {
    if (cfg.transitions.length > 0) add('small-skipped', 'warning', `These objects average ${ds.avgKb} KB. S3 Lifecycle doesn't transition objects under 128 KB by default, so nothing moves. An object size filter can override that.`)
  } else if (ds.avgKb < 128 && cfg.transitions.length > 0) {
    add('small-billed', 'warning', `Standard-IA, One Zone-IA and Glacier Instant Retrieval bill at least 128 KB per object, and the two archive classes add 40 KB. Every transition is also a billed request per object. Small objects pay for space they don't use.`)
  }

  if (cfg.expireDay !== null) {
    for (const t of cfg.transitions) if (t.day >= cfg.expireDay) add('after-expiry', 'warning', `The move to ${label(t.cls)} on day ${t.day} comes after the objects expire, so it never runs.`)
    if (cfg.expireDay < ds.keepDays) add('expires-early', 'error', `The objects must be kept ${ds.keepDays} days, but expire on day ${cfg.expireDay}.`)
  } else {
    add('never-expires', 'warning', `Nothing deletes the objects, so they keep billing after the ${ds.keepDays} days they must be kept.`)
  }

  const segs = segments(p, ds, cfg)
  segs.forEach((s, i) => {
    const c = classOf(p, s.cls)
    const len = s.to - s.from
    const leaves = i < segs.length - 1 || cfg.expireDay !== null
    if (i > 0) {
      const prev = classOf(p, segs[i - 1]!.cls)
      if (c.rank <= prev.rank) add('order', 'error', `${c.label} can't follow ${prev.label}. Transitions only go down the waterfall: Standard, then Standard-IA or Intelligent-Tiering, then One Zone-IA or Glacier Instant Retrieval, then Glacier Flexible Retrieval, then Deep Archive.`)
    }
    if (c.minDays > 0 && leaves && len < c.minDays) {
      const left = c.minDays - len
      if (i < segs.length - 1) add('too-soon', 'error', `${c.label} has a ${c.minDays}-day minimum. A rule can't move objects out of it after only ${len} days, and leaving early bills the other ${left} days.`)
      else add('early-deletion', 'warning', `Expiring after ${len} days in ${c.label} bills the remaining ${left} days of its ${c.minDays}-day minimum.`)
    }
    if (s.to > s.from && s.from < ds.hotDays && fastestHours(c) > 0) {
      add('hot-too-cold', 'error', `${c.label} needs a restore before objects can be read, but the data is read often for its first ${ds.hotDays} days.`)
    }
    if (s.to > ds.hotDays && fastestHours(c) > ds.maxWaitHours) {
      add('too-slow', 'error', `${c.label} takes up to ${hours(fastestHours(c))} to restore, but a read here may wait only ${hours(ds.maxWaitHours)}.`)
    }
    if (ds.mustSurviveAz && !c.multiAz) add('one-zone', 'error', `${c.label} keeps data in one AZ, and this data must survive the loss of an AZ.`)
  })
  if (ds.pattern === 'unknown' && !segs.some((s) => s.cls === 'intelligent-tiering')) {
    add('unknown-pattern', 'warning', 'Nobody can say how this data will be read. Intelligent-Tiering moves it by itself with no retrieval fees; fixed rules are a guess.')
  }
  // De-duplicate repeated messages from several segments.
  return issues.filter((x, i) => issues.findIndex((y) => y.text === x.text) === i)
}

const billedGb = (c: StorageClass, ds: Dataset) => {
  const kb = c.sizeRule === 'min128' ? Math.max(ds.avgKb, 128) : c.sizeRule === 'plus40' ? ds.avgKb + 40 : ds.avgKb
  return (ds.objects * kb) / 1e6
}

export interface Cost {
  storage: number
  retrieval: number
  requests: number
  monitoring: number
  earlyDeletion: number
  total: number
  days: number
  /** Average cost for each 30 days. */
  monthly: number
}

/** Illustrative cost of the objects' life: until expiry, or a year past the keep period. */
export function lifecycleCost(p: LifecycleParams, ds: Dataset, cfg: LifecycleConfig): Cost {
  const segs = segments(p, ds, cfg)
  const logicalGb = (ds.objects * ds.avgKb) / 1e6
  const it = p.rates.intelligentTiering
  let storage = 0
  let retrieval = 0
  let monitoring = 0
  let earlyDeletion = 0
  segs.forEach((s, i) => {
    const c = classOf(p, s.cls)
    const gb = billedGb(c, ds)
    for (let d = s.from; d < s.to; d++) {
      const hot = d < ds.hotDays
      const price =
        c.id === 'intelligent-tiering'
          ? hot ? it.frequentPerGb : ds.touchedShare * it.frequentPerGb + (1 - ds.touchedShare) * it.archiveInstantPerGb
          : c.storagePerGb
      storage += (gb * (c.id === 'intelligent-tiering' && ds.avgKb < 128 ? it.frequentPerGb : price)) / 30
      if (c.id === 'intelligent-tiering' && ds.avgKb >= 128) monitoring += ((ds.objects / 1000) * p.rates.monitoringPer1000) / 30
      const readGb = hot ? (logicalGb * ds.hotReadsPerMonth) / 30 : (logicalGb * ds.coldReadsPerYear) / 365
      const allowed = hot ? 0 : ds.maxWaitHours
      const fit = c.retrieval.filter((r) => r.maxHours <= allowed).sort((a, b) => a.perGb - b.perGb)[0] ?? [...c.retrieval].sort((a, b) => a.maxHours - b.maxHours)[0]
      retrieval += readGb * (fit?.perGb ?? 0)
    }
    const leaves = i < segs.length - 1 || cfg.expireDay !== null
    const len = s.to - s.from
    if (leaves && c.minDays > 0 && len < c.minDays) earlyDeletion += ((c.minDays - len) / 30) * gb * c.storagePerGb
  })
  const requests = (segs.length - 1) * (ds.objects / 1000) * p.rates.transitionPer1000
  const days = segs[segs.length - 1]?.to ?? 0
  const total = storage + retrieval + requests + monitoring + earlyDeletion
  return { storage, retrieval, requests, monitoring, earlyDeletion, total, days, monthly: total / (days / 30) }
}

/** The same objects left in Standard, with the same expiry. */
export const standardCost = (p: LifecycleParams, ds: Dataset, cfg: LifecycleConfig) => lifecycleCost(p, ds, { ...cfg, transitions: [] })

// ----------------------------------------------------------------- transfer

export type TransferKind = 'one-time' | 'ongoing' | 'far-clients'
export interface TransferInput {
  sizeGb: number
  deadlineDays: number
  linkMbps: number
  kind: TransferKind
}
export interface PathResult {
  id: PathId
  /** Days to finish, or null when the path doesn't apply. */
  days: number | null
  meets: boolean
  note: string
}

const daysToSend = (gb: number, mbps: number, share: number) => (gb * 8) / ((mbps / 1000) * share) / 86400

export function transferPaths(p: LifecycleParams, input: TransferInput): PathResult[] {
  const t = p.transfer
  const online = daysToSend(input.sizeGb, input.linkMbps, t.usableShare)
  const devices = Math.ceil(input.sizeGb / t.snowball.capacityGb)
  const dx = t.directConnect.leadDays + daysToSend(input.sizeGb, t.directConnect.portMbps, t.usableShare)
  const accel = daysToSend(input.sizeGb, input.linkMbps * t.acceleration.speedup, t.usableShare)
  return [
    { id: 'datasync', days: online, meets: online <= input.deadlineDays, note: 'over the existing link' },
    { id: 'snowball', days: t.snowball.turnaroundDays, meets: t.snowball.turnaroundDays <= input.deadlineDays, note: `${devices} device${devices === 1 ? '' : 's'}, shipped both ways` },
    { id: 'direct-connect', days: dx, meets: dx <= input.deadlineDays, note: `${t.directConnect.leadDays} days to set up the circuit, then ${t.directConnect.portMbps / 1000} Gbps` },
    input.kind === 'far-clients'
      ? { id: 'transfer-acceleration', days: accel, meets: accel <= input.deadlineDays, note: 'uploads enter at the nearest edge location' }
      : { id: 'transfer-acceleration', days: null, meets: false, note: 'only helps clients far from the bucket' },
    { id: 'transfer-family', days: null, meets: false, note: 'for partners that keep SFTP, FTPS or AS2' },
  ]
}

export function transferTraits(p: LifecycleParams, input: TransferInput): Trait[] {
  if (input.kind === 'far-clients') return ['far-clients']
  const online = daysToSend(input.sizeGb, input.linkMbps, p.transfer.usableShare)
  const fits = online <= input.deadlineDays
  if (input.kind === 'ongoing') return input.sizeGb >= p.transfer.largeOngoingGb || !fits ? ['ongoing-large'] : ['online-copy']
  return fits ? ['online-copy'] : ['link-too-slow']
}

export const pickTransfer = (p: LifecycleParams, input: TransferInput) => recommend(transferTraits(p, input)) as PathId

export function formatDays(d: number) {
  if (d < 1) return `${Math.max(1, Math.round(d * 24))} hours`
  if (d < 100) return `${d < 10 ? d.toFixed(1) : Math.round(d)} days`
  return `${Math.round(d)} days (about ${Math.round(d / 30)} months)`
}

export function formatSize(gb: number) {
  if (gb >= 1_000_000) return `${gb / 1_000_000} PB`
  if (gb >= 1000) return `${gb / 1000} TB`
  return `${gb} GB`
}
