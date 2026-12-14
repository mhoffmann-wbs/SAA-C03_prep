// Failure map: where Brightwater's shop sits (one AZ, two AZs, two Regions) decides
// what stays up when an instance, a database, an AZ or a Region fails. Pure logic:
// the component only renders it. Behaviours come from lesson 2.2 (and 1.2 / 3.4 for
// regional NAT gateways); the labels and notes are data in the content file.
import { z } from 'zod'

export const WEB = ['one-az', 'two-az', 'two-region'] as const
export const DB = ['single', 'multi-az', 'aurora'] as const
export const NAT = ['one', 'per-az', 'regional'] as const
export const FAILURES = ['none', 'instance', 'database', 'az-a', 'az-b', 'region'] as const
export const DESIGN_IDS = ['one-az', 'multi-az', 'multi-region'] as const

export type Web = (typeof WEB)[number]
export type Db = (typeof DB)[number]
export type Nat = (typeof NAT)[number]
export type Failure = (typeof FAILURES)[number]
export type DesignId = (typeof DESIGN_IDS)[number]
export type Az = 'a' | 'b'
export type State = 'up' | 'standby' | 'recovering' | 'manual' | 'cut-off' | 'down'
export type Status = 'up' | 'degraded' | 'down'

export const settingsSchema = z.object({
  web: z.enum(WEB),
  db: z.enum(DB),
  nat: z.enum(NAT),
  /** A cross-Region read replica of the database, in the second Region. */
  replica: z.boolean(),
  /** A person has promoted the replica (a manual step). */
  promoted: z.boolean(),
})
export type Settings = z.infer<typeof settingsSchema>

export const DEFAULTS: Settings = { web: 'one-az', db: 'single', nat: 'one', replica: false, promoted: false }

const options = <T extends readonly [string, ...string[]]>(ids: T) =>
  z
    .array(z.object({ id: z.enum(ids), label: z.string().min(1) }))
    .refine((o) => o.map((x) => x.id).join() === ids.join(), { message: `options must be ${ids.join(', ')}` })

export const paramsSchema = z.object({
  webOptions: options(WEB),
  dbOptions: options(DB),
  natOptions: options(NAT),
  failureOptions: options(FAILURES),
  /** Text for every component note and headline; keys are the ones the model returns. */
  notes: z.record(z.string(), z.string().min(1)),
  designs: z
    .array(z.object({ id: z.enum(DESIGN_IDS), label: z.string().min(1), settings: settingsSchema }))
    .refine((d) => d.map((x) => x.id).join() === DESIGN_IDS.join(), { message: 'designs must be listed one-az, multi-az, multi-region' }),
  cards: z
    .array(
      z.object({
        id: z.string().regex(/^[a-z][a-z0-9-]*$/),
        text: z.string().min(1),
        failure: z.enum(FAILURES),
        /** The requirement allows a person to promote the replica. */
        allowManual: z.boolean(),
        /** Card payments must still reach the provider (outbound access). */
        needsOutbound: z.boolean(),
        answer: z.enum(DESIGN_IDS),
        why: z.string().min(1),
      }),
    )
    .min(8),
})
export type FailureMapParams = z.infer<typeof paramsSchema>

export interface Component {
  id: string
  region: 'r1' | 'r2'
  /** null for something that belongs to the whole Region. */
  az: Az | null
  kind: 'lb' | 'web' | 'nat' | 'db' | 'replica'
  /** Which standby role a database box plays; decides its label. */
  role?: 'primary' | 'standby'
  state: State
  /** Key into params.notes. */
  note: string
}

export interface Result {
  components: Component[]
  status: Status
  /** Where customers are served from, or null when nowhere. */
  serving: 'r1' | 'r2' | null
  needsPerson: boolean
  /** Card payments cannot reach the provider from a serving web tier. */
  paymentsAtRisk: boolean
  headline: string
}

export function simulate(s: Settings, f: Failure): Result {
  const regionDown = f === 'region'
  const lost = (az: Az) => regionDown || f === `az-${az}`
  const webAzs: Az[] = s.web === 'one-az' ? ['a'] : ['a', 'b']
  const c: Component[] = []

  // NAT gateways. A zonal one lives in one AZ; a regional one expands across AZs by itself.
  const natReaches = (az: Az) => (s.nat === 'regional' ? !regionDown : s.nat === 'one' ? !lost('a') : !lost(az))
  if (s.nat === 'regional') c.push({ id: 'nat-regional', region: 'r1', az: null, kind: 'nat', state: regionDown ? 'down' : 'up', note: regionDown ? 'nat.down' : 'nat.regional' })
  else for (const az of s.nat === 'one' ? (['a'] as Az[]) : webAzs) c.push({ id: `nat-${az}`, region: 'r1', az, kind: 'nat', state: lost(az) ? 'down' : 'up', note: lost(az) ? 'nat.down' : 'nat.up' })

  // Load balancer node and web servers in each enabled AZ.
  for (const az of webAzs) {
    c.push({ id: `lb-${az}`, region: 'r1', az, kind: 'lb', state: lost(az) ? 'down' : 'up', note: lost(az) ? 'lb.down' : 'lb.up' })
    const web: [State, string] = lost(az) ? ['down', 'web.down'] : !natReaches(az) ? ['cut-off', 'web.cutoff'] : f === 'instance' && az === 'a' ? ['recovering', 'web.recovering'] : ['up', 'web.up']
    c.push({ id: `web-${az}`, region: 'r1', az, kind: 'web', state: web[0], note: web[1] })
  }

  // Database in Region 1: a primary in AZ A, and a standby or replica in AZ B for Multi-AZ and Aurora.
  const primaryDown = regionDown || lost('a') || f === 'database'
  const hasStandby = s.db !== 'single'
  c.push({ id: 'db-a', region: 'r1', az: 'a', kind: 'db', role: 'primary', state: primaryDown ? 'down' : 'up', note: !primaryDown ? 'db.up' : hasStandby ? 'db.primaryDown' : 'db.noStandby' })
  if (hasStandby) {
    const standbyLost = lost('b')
    const state: State = standbyLost ? 'down' : primaryDown ? 'recovering' : 'standby'
    c.push({ id: 'db-b', region: 'r1', az: 'b', kind: 'db', role: 'standby', state, note: standbyLost ? 'db.standbyLost' : primaryDown ? 'db.failover' : 'db.standby' })
  }

  const r1Web = c.filter((x) => x.kind === 'web')
  const r1Serves = r1Web.some((x) => x.state !== 'down')
  const r1Db = c.some((x) => x.kind === 'db' && (x.state === 'up' || x.state === 'recovering'))
  const toR2 = s.web === 'two-region' && !r1Serves

  // Region 2: web servers behind Route 53 failover, and the optional cross-Region replica.
  if (s.web === 'two-region') c.push({ id: 'web-r2', region: 'r2', az: null, kind: 'web', state: toR2 ? 'recovering' : 'standby', note: toR2 ? 'web2.failover' : 'web2.standby' })
  if (s.replica) {
    const state: State = !toR2 ? 'standby' : s.promoted ? 'recovering' : 'manual'
    c.push({ id: 'db-r2', region: 'r2', az: null, kind: 'replica', state, note: state === 'standby' ? 'replica.standby' : state === 'manual' ? 'replica.manual' : 'replica.promoting' })
  }

  const serving: Result['serving'] = r1Serves ? 'r1' : toR2 ? 'r2' : null
  const dbOk = serving === 'r1' ? r1Db : serving === 'r2' ? s.replica && s.promoted : false
  const needsPerson = serving === 'r2' && s.replica && !s.promoted
  const paymentsAtRisk = serving === 'r1' && r1Web.some((x) => x.state === 'cut-off')
  const status: Status = !serving || !dbOk ? 'down' : c.some((x) => x.state !== 'up' && x.state !== 'standby') ? 'degraded' : 'up'

  const headline = status === 'up' ? 'headline.up' : status === 'degraded' ? (paymentsAtRisk ? 'headline.cutoff' : 'headline.degraded') : !serving ? 'headline.noWeb' : needsPerson ? 'headline.needsPerson' : serving === 'r2' ? 'headline.noDbR2' : 'headline.noDb'
  return { components: c, status, serving, needsPerson, paymentsAtRisk, headline }
}

export interface Card {
  failure: Failure
  allowManual: boolean
  needsOutbound: boolean
}

/** Does this design keep the shop selling through the failure the card describes? */
export function meets(design: Settings, card: Card): boolean {
  const r = simulate({ ...design, promoted: card.allowManual }, card.failure)
  return r.status !== 'down' && !(card.needsOutbound && r.paymentsAtRisk)
}

/** The simplest (and cheapest) design that meets the requirement, in the order one AZ, two AZs, two Regions. */
export function minimumDesign(card: Card, designs: FailureMapParams['designs']): DesignId | null {
  return designs.find((d) => meets(d.settings, card))?.id ?? null
}

export const STATE_LABEL: Record<State, string> = {
  up: 'Serving',
  standby: 'Standby',
  recovering: 'Recovering',
  manual: 'Needs a person',
  'cut-off': 'No outbound access',
  down: 'Down',
}
