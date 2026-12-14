// DR strategy picker: the learner states an RTO, an RPO and a monthly budget, and
// the rule picks the cheapest of the four strategies that meets both targets.
// All times and costs in the params are illustrative; only the ordering and the
// words ("hours", "near zero") follow the lesson.
import { z } from 'zod'

const nonEmpty = z.string().trim().min(1)

export const STRATEGIES = ['backup-restore', 'pilot-light', 'warm-standby', 'active-active'] as const
export type StrategyId = (typeof STRATEGIES)[number]

const minutes = z.number().nonnegative()

export const paramsSchema = z.object({
  /** Steps of the RTO and RPO sliders, in minutes. */
  rtoSteps: z.array(z.number().positive()).min(4),
  rpoSteps: z.array(z.number().positive()).min(4),
  budget: z.object({ min: z.number().nonnegative(), max: z.number().positive(), step: z.number().positive(), initial: z.number().nonnegative() }),
  /** How often backups are copied to the recovery Region. For backup and restore the RPO is this interval. */
  backupIntervals: z.array(z.object({ minutes: z.number().positive(), label: nonEmpty, extraCost: z.number().nonnegative() })).min(2),
  defaultBackupInterval: z.number().positive(),
  strategies: z
    .array(
      z.object({
        id: z.enum(STRATEGIES),
        label: nonEmpty,
        runs: nonEmpty,
        dataPath: nonEmpty,
        recover: nonEmpty,
        lossSource: nonEmpty,
        /** Illustrative recovery time range, in minutes. The worst case is what a requirement is checked against. */
        rto: z.object({ best: minutes, worst: minutes }),
        /** Illustrative data-loss range, in minutes. Backup and restore takes its worst case from the backup interval. */
        rpo: z.object({ best: minutes, worst: minutes }),
        usesBackupInterval: z.boolean(),
        /** Illustrative extra monthly cost of the recovery Region, in dollars. */
        monthlyCost: z.number().positive(),
        services: z.array(z.object({ id: nonEmpty, label: nonEmpty })).min(2),
        /** The recovery as a timeline: minutes after the disaster and what happens. The last step ends the downtime. */
        steps: z.array(z.object({ at: minutes, text: nonEmpty })).min(3),
      }),
    )
    .length(STRATEGIES.length),
  workloads: z
    .array(
      z.object({
        id: z.string().regex(/^[a-z][a-z0-9-]*$/),
        text: nonEmpty,
        rtoMinutes: z.number().positive(),
        rpoMinutes: z.number().positive(),
        budget: z.number().nonnegative(),
        answer: z.enum(STRATEGIES),
        why: nonEmpty,
      }),
    )
    .min(8),
})

export type DrParams = z.infer<typeof paramsSchema>
export type Strategy = DrParams['strategies'][number]

export interface Requirement {
  rtoMinutes: number
  rpoMinutes: number
  budget: number
  /** Backup interval in minutes. Defaults to the params' default. */
  backupInterval?: number
}

export function interval(p: DrParams, minutesValue?: number) {
  return p.backupIntervals.find((i) => i.minutes === (minutesValue ?? p.defaultBackupInterval)) ?? p.backupIntervals[0]!
}

/** Worst-case data loss: the backup interval for backup and restore, otherwise the replication lag. */
export function rpoWorst(p: DrParams, s: Strategy, backupInterval?: number): number {
  return s.usesBackupInterval ? interval(p, backupInterval).minutes : s.rpo.worst
}

export function monthlyCost(p: DrParams, s: Strategy, backupInterval?: number): number {
  return s.monthlyCost + (s.usesBackupInterval ? interval(p, backupInterval).extraCost : 0)
}

export interface Verdict {
  id: StrategyId
  meetsRto: boolean
  meetsRpo: boolean
  withinBudget: boolean
  cost: number
}

/** A strategy meets a target when its worst case is within it. */
export function judge(p: DrParams, req: Requirement): Verdict[] {
  return p.strategies.map((s) => {
    const cost = monthlyCost(p, s, req.backupInterval)
    return {
      id: s.id,
      meetsRto: s.rto.worst <= req.rtoMinutes,
      meetsRpo: rpoWorst(p, s, req.backupInterval) <= req.rpoMinutes,
      withinBudget: cost <= req.budget,
      cost,
    }
  })
}

export interface Recommendation {
  id: StrategyId
  cost: number
  /** True when the cheapest strategy that meets both targets costs more than the budget. The targets win. */
  overBudget: boolean
}

/**
 * The cheapest strategy that meets both the RTO and the RPO. The budget never
 * changes the pick: if the pick is dearer than the budget, the business must
 * raise the budget or relax a target. Returns undefined if nothing meets both.
 */
export function recommend(p: DrParams, req: Requirement): Recommendation | undefined {
  const fit = judge(p, req)
    .filter((v) => v.meetsRto && v.meetsRpo)
    .sort((a, b) => a.cost - b.cost)[0]
  return fit && { id: fit.id, cost: fit.cost, overBudget: !fit.withinBudget }
}

/** The recovery time the timeline ends at. */
export const recoveryTime = (s: Strategy) => s.steps[s.steps.length - 1]!.at

export function formatMinutes(m: number): string {
  if (m < 1) return `${Math.round(m * 60)} seconds`
  if (m < 60) return `${m} minute${m === 1 ? '' : 's'}`
  if (m < 1440) {
    const h = m / 60
    return `${Number.isInteger(h) ? h : h.toFixed(1)} hour${h === 1 ? '' : 's'}`
  }
  const d = m / 1440
  return `${Number.isInteger(d) ? d : d.toFixed(1)} day${d === 1 ? '' : 's'}`
}
