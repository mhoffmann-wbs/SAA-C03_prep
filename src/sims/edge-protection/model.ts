// Edge protection: switch Brightwater's defences on and off and see which
// attacks each one stops, then place incident cards on the control that fits.
// The rules are the ones lesson 1.2 states: WAF filters HTTP requests and
// attaches to CloudFront or an ALB, Shield Standard is automatic, Shield
// Advanced adds cost protection and the Shield Response Team (which needs
// Business or Enterprise Support), a locked origin closes the back door,
// security groups only allow, network ACLs can deny a range.
import { z } from 'zod'

const nonEmpty = z.string().trim().min(1)
const id = z.string().regex(/^[a-z][a-z0-9-]*$/)

export const DEFENCES = [
  'cloudfront',
  'waf-edge',
  'shield-advanced',
  'support',
  'rule-managed',
  'rule-rate',
  'rule-bots',
  'rule-geo',
  'rule-ip',
  'waf-alb',
  'origin-lock',
  'nacl',
  'sg',
] as const
export type DefenceId = (typeof DEFENCES)[number]
export type Defences = Record<DefenceId, boolean>

export const GROUPS = ['edge', 'alb', 'subnet', 'instances', 'rules'] as const
export type GroupId = (typeof GROUPS)[number]

export const ATTACKS = ['sqli', 'flood7', 'volumetric', 'bots', 'geo', 'badip', 'origin', 'probe', 'bill', 'expert'] as const
export type AttackId = (typeof ATTACKS)[number]

/** Where an attack is stopped or slowed. */
export const LAYERS = ['shield-standard', 'shield-advanced', 'cloudfront', 'waf-edge', 'waf-alb', 'origin-lock', 'nacl', 'sg', 'support'] as const
export type LayerId = (typeof LAYERS)[number]

export type Status = 'stopped' | 'reduced' | 'through'
export interface Outcome {
  status: Status
  /** Where it was stopped or reduced; null if it got through. */
  layer: LayerId | null
  /** Which of the attack's explanations in the data applies. */
  reason: string
}

export const OPTIONS = [
  'waf',
  'shield-standard',
  'shield-advanced',
  'origin-lock',
  'security-group',
  'nacl',
  'firewall-manager',
  'network-firewall',
] as const
export type Option = (typeof OPTIONS)[number]

export const TRAITS = [
  'web-exploit',
  'http-flood',
  'bots',
  'network-flood',
  'expert-help',
  'origin-bypass',
  'block-range',
  'allow-from-tier',
  'all-accounts',
  'vpc-inspection',
] as const
export type Trait = (typeof TRAITS)[number]

export const paramsSchema = z.object({
  groups: z.array(z.object({ id: z.enum(GROUPS), label: nonEmpty, note: nonEmpty })).length(GROUPS.length),
  defences: z.array(z.object({ id: z.enum(DEFENCES), group: z.enum(GROUPS), label: nonEmpty, hint: nonEmpty })).length(DEFENCES.length),
  layers: z.array(z.object({ id: z.enum(LAYERS), label: nonEmpty })).length(LAYERS.length),
  attacks: z
    .array(
      z.object({
        id: z.enum(ATTACKS),
        label: nonEmpty,
        text: nonEmpty,
        /** Explanations by outcome reason: "stopped", "reduced", "through", or a special key. */
        reasons: z.record(nonEmpty, nonEmpty),
      }),
    )
    .length(ATTACKS.length),
  options: z.array(z.object({ id: z.enum(OPTIONS), label: nonEmpty })).length(OPTIONS.length),
  traits: z.array(z.object({ id: z.enum(TRAITS), label: nonEmpty })).length(TRAITS.length),
  incidents: z
    .array(z.object({ id, text: nonEmpty, traits: z.array(z.enum(TRAITS)).min(1), answer: z.enum(OPTIONS), why: nonEmpty }))
    .min(8),
})

export type EdgeParams = z.infer<typeof paramsSchema>

export const NONE: Defences = Object.fromEntries(DEFENCES.map((d) => [d, false])) as Defences

/** Brightwater's design from lesson 1.2. */
export const BRIGHTWATER: Defences = {
  ...NONE,
  cloudfront: true,
  'waf-edge': true,
  'shield-advanced': true,
  support: true,
  'origin-lock': true,
  sg: true,
  'rule-managed': true,
  'rule-rate': true,
}

/** WAF attaches to CloudFront or an ALB, and only CloudFront can be the one origin caller. Without CloudFront those two are off. */
export function normalize(d: Defences): Defences {
  return d.cloudfront ? d : { ...d, 'waf-edge': false, 'origin-lock': false }
}

/** True if a web ACL with this rule is attached, and where (edge first). */
function wafWith(d: Defences, rule: DefenceId): LayerId | null {
  if (d['waf-edge'] && d[rule]) return 'waf-edge'
  if (d['waf-alb'] && d[rule]) return 'waf-alb'
  return null
}

const stopped = (layer: LayerId, reason = 'stopped'): Outcome => ({ status: 'stopped', layer, reason })
const through = (reason = 'through'): Outcome => ({ status: 'through', layer: null, reason })

/**
 * What happens to an attack, given the defences that are on.
 * - Web attacks (SQL injection, bots, country, one address) need a web ACL with
 *   the matching rule, on CloudFront or on the ALB.
 * - A flood of valid requests is stopped by a rate-based rule. CloudFront or
 *   Shield Advanced only reduce it.
 * - Layer 3 and 4 floods: Shield Standard is always on and works best at
 *   CloudFront; Shield Advanced stops them on the resources it protects.
 * - A leaked origin address is closed only when the ALB accepts CloudFront only.
 * - Security groups only allow, so they stop probing; a network ACL can deny a range.
 * - Cost protection needs Shield Advanced. The Shield Response Team also needs
 *   Business or Enterprise Support.
 */
export function evaluate(attack: AttackId, raw: Defences): Outcome {
  const d = normalize(raw)
  switch (attack) {
    case 'sqli': {
      const at = wafWith(d, 'rule-managed')
      return at ? stopped(at) : through()
    }
    case 'bots': {
      const at = wafWith(d, 'rule-bots')
      return at ? stopped(at) : through()
    }
    case 'geo': {
      const at = wafWith(d, 'rule-geo')
      return at ? stopped(at) : through()
    }
    case 'badip': {
      const at = wafWith(d, 'rule-ip')
      if (at) return stopped(at)
      return d.nacl ? stopped('nacl', 'nacl') : through()
    }
    case 'flood7': {
      const at = wafWith(d, 'rule-rate')
      if (at) return stopped(at)
      if (d['shield-advanced']) return { status: 'reduced', layer: 'shield-advanced', reason: 'shield' }
      if (d.cloudfront) return { status: 'reduced', layer: 'cloudfront', reason: 'reduced' }
      return through()
    }
    case 'volumetric': {
      if (d['shield-advanced']) return stopped('shield-advanced', 'advanced')
      if (d.cloudfront && d['origin-lock']) return stopped('shield-standard', 'stopped')
      return { status: 'reduced', layer: 'shield-standard', reason: d.cloudfront ? 'reduced-open' : 'reduced' }
    }
    case 'origin': {
      if (d['origin-lock']) return stopped('origin-lock')
      if (wafWith({ ...d, 'waf-edge': false }, 'rule-managed')) return { status: 'reduced', layer: 'waf-alb', reason: 'reduced' }
      return through()
    }
    case 'probe':
      return d.sg ? stopped('sg') : through()
    case 'bill':
      return d['shield-advanced'] ? stopped('shield-advanced') : through()
    case 'expert': {
      if (d['shield-advanced'] && d.support) return stopped('support')
      return d['shield-advanced'] ? through('needs-support') : through()
    }
  }
}

/**
 * The control a Brightwater incident points to. Centrally managed rules across
 * accounts is Firewall Manager. Intrusion prevention for the VPC is Network
 * Firewall. Expert help and cost protection is Shield Advanced. A back door
 * around CloudFront is closed by locking the origin. Anything inside valid web
 * requests (exploits, floods of requests, bots) is WAF. A volumetric flood at no
 * cost is Shield Standard. Blocking a range needs a network ACL deny, and an
 * allow rule between tiers is a security group.
 */
export function recommend(traits: readonly Trait[]): Option | null {
  const has = (t: Trait) => traits.includes(t)
  if (has('all-accounts')) return 'firewall-manager'
  if (has('vpc-inspection')) return 'network-firewall'
  if (has('expert-help')) return 'shield-advanced'
  if (has('origin-bypass')) return 'origin-lock'
  if (has('web-exploit') || has('http-flood') || has('bots')) return 'waf'
  if (has('network-flood')) return 'shield-standard'
  if (has('block-range')) return 'nacl'
  if (has('allow-from-tier')) return 'security-group'
  return null
}

export function tally(outcomes: readonly Outcome[]) {
  return {
    stopped: outcomes.filter((o) => o.status === 'stopped').length,
    reduced: outcomes.filter((o) => o.status === 'reduced').length,
    through: outcomes.filter((o) => o.status === 'through').length,
  }
}
