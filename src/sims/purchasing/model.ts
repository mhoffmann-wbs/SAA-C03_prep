// Compute purchasing: a rule that maps a workload's traits to the way to pay
// for it (EC2 purchasing options, Lambda or Fargate), Brightwater workloads to
// place, and an illustrative fleet bill that shows the order of the levers:
// right-size, then Graviton, then commit to the baseline, Spot for the peak.
import { z } from 'zod'

const nonEmpty = z.string().trim().min(1)

export const OPTIONS = [
  'on-demand',
  'compute-sp',
  'instance-sp',
  'zonal-ri',
  'spot',
  'dedicated-host',
  'capacity-reservation',
  'lambda',
  'fargate',
] as const
export type Option = (typeof OPTIONS)[number]

export const TRAITS = ['licence', 'interruptible', 'capacity', 'steady', 'one-family', 'events', 'containers'] as const
export type Trait = (typeof TRAITS)[number]

const fraction = z.number().gt(0).lt(1)

export const paramsSchema = z.object({
  options: z.array(z.object({ id: z.enum(OPTIONS), label: nonEmpty, promise: nonEmpty, gets: nonEmpty })).length(OPTIONS.length),
  traits: z.array(z.object({ id: z.enum(TRAITS), label: nonEmpty })).length(TRAITS.length),
  workloads: z
    .array(z.object({ id: z.string().regex(/^[a-z][a-z0-9-]*$/), text: nonEmpty, traits: z.array(z.enum(TRAITS)), answer: z.enum(OPTIONS), why: nonEmpty }))
    .min(9),
  /** The illustrative fleet bill. Every number here is made up and labelled so. */
  fleet: z.object({
    /** On-Demand price per hour of one web instance at today's (oversized) size. */
    hourly: z.number().positive(),
    /** Web instances running around the clock: the steady baseline. */
    baseline: z.number().int().positive(),
    /** Extra web instances during flash sales, and the hours a month they run. */
    peak: z.number().int().positive(),
    peakHours: z.number().positive(),
    /** Dev and test instances that run around the clock today. */
    dev: z.number().int().positive(),
    /** Price factor for one size down, and Graviton's price cut. */
    sizeDown: fraction,
    graviton: fraction,
    /** Discounts off On-Demand for a Savings Plan and for Spot. */
    savingsPlan: fraction,
    spot: fraction,
    /** Hours a week dev and test run once scheduled (out of 168). */
    scheduledHours: z.number().positive().max(168),
  }),
})

export type PurchasingParams = z.infer<typeof paramsSchema>
export type Fleet = PurchasingParams['fleet']

/**
 * The way to pay that a workload's traits point to. A licence tied to the
 * physical server needs a Dedicated Host. Interruptible work goes on Spot.
 * Capacity that must exist in one AZ is a zonal Reserved Instance when the use
 * is steady for years (the one choice that discounts and reserves), otherwise a
 * Capacity Reservation. Short event-driven work goes to Lambda, containers
 * without servers to manage to Fargate. Steady use gets a Savings Plan: EC2
 * Instance for one family in one Region, Compute otherwise. The rest is
 * On-Demand.
 */
export function recommend(traits: readonly Trait[]): Option {
  const has = (t: Trait) => traits.includes(t)
  if (has('licence')) return 'dedicated-host'
  if (has('interruptible')) return 'spot'
  if (has('capacity')) return has('steady') ? 'zonal-ri' : 'capacity-reservation'
  if (has('events')) return 'lambda'
  if (has('containers')) return 'fargate'
  if (has('steady')) return has('one-family') ? 'instance-sp' : 'compute-sp'
  return 'on-demand'
}

export interface Levers {
  rightSized: boolean
  graviton: boolean
  /** Share of the baseline the Savings Plan commitment covers, 0 to 1. */
  coverage: number
  /** True if the commitment was sized on the fleet before right-sizing. */
  committedFirst: boolean
  /** Share of the flash-sale peak that runs on Spot, 0 to 1. */
  spotShare: number
  devScheduled: boolean
}

export const NO_LEVERS: Levers = { rightSized: false, graviton: false, coverage: 0, committedFirst: false, spotShare: 0, devScheduled: false }

export interface Bill {
  baseline: number
  peak: number
  dev: number
  /** Commitment paid for but not used, already included in `baseline`. */
  wasted: number
  total: number
}

const HOURS_PER_MONTH = 730

/** The monthly bill (illustrative) for a set of levers. */
export function monthlyBill(f: Fleet, l: Levers): Bill {
  const unit = f.hourly * (l.rightSized ? f.sizeDown : 1) * (l.graviton ? 1 - f.graviton : 1)
  // A Savings Plan commits to a spend per hour at the discounted rate. Sized on
  // the old fleet, it stays that big after right-sizing and part goes unused.
  const commitUnit = l.committedFirst ? f.hourly * (l.graviton ? 1 - f.graviton : 1) : unit
  const commitment = l.coverage * f.baseline * commitUnit * (1 - f.savingsPlan)
  const usageAtPlanRate = f.baseline * unit * (1 - f.savingsPlan)
  const covered = Math.min(commitment, usageAtPlanRate)
  const uncoveredOnDemand = (usageAtPlanRate - covered) / (1 - f.savingsPlan)
  const wastedHourly = commitment - covered
  const baseline = (commitment + uncoveredOnDemand) * HOURS_PER_MONTH
  const peak = f.peak * unit * f.peakHours * (1 - l.spotShare * f.spot)
  const dev = f.dev * unit * HOURS_PER_MONTH * (l.devScheduled ? f.scheduledHours / 168 : 1)
  return { baseline, peak, dev, wasted: wastedHourly * HOURS_PER_MONTH, total: baseline + peak + dev }
}
