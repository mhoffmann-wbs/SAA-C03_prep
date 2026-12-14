// Multi-account guardrails: an organization tree with SCPs attached to the
// root, OUs and accounts, and a request evaluator that follows the lesson's
// order: an explicit deny anywhere wins; then SCPs need an allow at every level;
// then the grants (identity and resource policies); then the permissions
// boundary. Policies are simplified plain statements, not full IAM JSON.
import { z } from 'zod'

const nonEmpty = z.string().trim().min(1)
const ident = z.string().regex(/^[a-z][a-z0-9-]*$/)

export const LAYERS = ['scp', 'boundary', 'identity', 'resource'] as const
export type Layer = (typeof LAYERS)[number]

const statementShape = {
  effect: z.enum(['allow', 'deny']),
  /** Action patterns: "s3:GetObject", "ec2:*" or "*". */
  actions: z.array(nonEmpty).min(1),
  /** Actions the statement does not cover (the policy language's NotAction). */
  exceptActions: z.array(nonEmpty).optional(),
  /** The statement applies only when the request's Region is not in this list. */
  whenRegionNotIn: z.array(nonEmpty).optional(),
}
const statement = z.object(statementShape)
/** A resource policy statement also says who it is about: "any", "org", an account id or a principal id. */
const resourceStatement = z.object({ ...statementShape, who: z.array(nonEmpty).min(1) })
export type Statement = z.infer<typeof statement>
export type ResourceStatement = z.infer<typeof resourceStatement>

export const paramsSchema = z
  .object({
    regions: z.array(z.object({ id: nonEmpty, label: nonEmpty })).min(3),
    nodes: z
      .array(z.object({ id: ident, label: nonEmpty, kind: z.enum(['root', 'ou', 'account']), parent: ident.optional(), management: z.boolean().optional() }))
      .min(6),
    scps: z.array(z.object({ id: ident, label: nonEmpty, plain: nonEmpty, statements: z.array(statement).min(1) })).min(5),
    /** The SCP AWS attaches to every node by default. */
    defaultScp: ident,
    /** The guardrails Aiko Tanaka would set up: node id to SCP ids. */
    baseline: z.record(z.string(), z.array(ident)),
    /** Accounts outside the organization, for example a vendor's. */
    outsideAccounts: z.array(z.object({ id: ident, label: nonEmpty })),
    principals: z
      .array(
        z.object({
          id: ident,
          label: nonEmpty,
          /** An account node id, or an outside account id. */
          account: ident,
          serviceLinked: z.boolean().optional(),
          identity: z.array(statement),
          boundary: z.array(statement).optional(),
        }),
      )
      .min(6),
    resources: z
      .array(z.object({ id: ident, label: nonEmpty, /** An account node id, or "self" for the caller's own account. */ account: nonEmpty, policy: z.array(resourceStatement).optional() }))
      .min(4),
    actions: z.array(z.object({ id: nonEmpty, say: nonEmpty, on: z.array(ident).min(1) })).min(4),
    scenarios: z
      .array(
        z.object({
          id: ident,
          text: nonEmpty,
          principal: ident,
          action: nonEmpty,
          resource: ident,
          region: nonEmpty,
          /** Replaces the baseline attachments for these nodes only. */
          attachments: z.record(z.string(), z.array(ident)).optional(),
          allowed: z.boolean(),
          /** The layer that denies. Null when the request is allowed. */
          layer: z.enum(LAYERS).nullable(),
          why: nonEmpty,
        }),
      )
      .min(8),
  })
  .superRefine((p, ctx) => {
    const bad = (message: string) => ctx.addIssue({ code: 'custom', message })
    const nodeIds = new Set(p.nodes.map((n) => n.id))
    const scpIds = new Set(p.scps.map((s) => s.id))
    const outside = new Set(p.outsideAccounts.map((a) => a.id))
    const accounts = new Set(p.nodes.filter((n) => n.kind === 'account').map((n) => n.id))
    if (p.nodes[0]?.kind !== 'root') bad('The first node must be the root')
    if (p.nodes.filter((n) => n.kind === 'root').length !== 1) bad('Exactly one root')
    if (p.nodes.filter((n) => n.management).length !== 1) bad('Exactly one management account')
    for (const n of p.nodes) if (n.kind !== 'root' && !(n.parent && nodeIds.has(n.parent))) bad(`Node ${n.id} needs a known parent`)
    if (!scpIds.has(p.defaultScp)) bad('defaultScp is not an SCP')
    const checkAtt = (att: Record<string, string[]>, where: string) => {
      for (const [node, list] of Object.entries(att)) {
        if (!nodeIds.has(node)) bad(`${where}: unknown node ${node}`)
        for (const s of list) if (!scpIds.has(s)) bad(`${where}: unknown SCP ${s}`)
      }
    }
    checkAtt(p.baseline, 'baseline')
    const principalIds = new Set(p.principals.map((x) => x.id))
    const resourceIds = new Set(p.resources.map((r) => r.id))
    const regionIds = new Set(p.regions.map((r) => r.id))
    for (const x of p.principals) if (!accounts.has(x.account) && !outside.has(x.account)) bad(`Principal ${x.id}: unknown account`)
    for (const r of p.resources) if (r.account !== 'self' && !accounts.has(r.account)) bad(`Resource ${r.id}: unknown account`)
    for (const a of p.actions) for (const r of a.on) if (!resourceIds.has(r)) bad(`Action ${a.id}: unknown resource ${r}`)
    for (const s of p.scenarios) {
      if (!principalIds.has(s.principal)) bad(`Scenario ${s.id}: unknown principal`)
      if (!resourceIds.has(s.resource)) bad(`Scenario ${s.id}: unknown resource`)
      if (!regionIds.has(s.region)) bad(`Scenario ${s.id}: unknown Region`)
      if (!p.actions.some((a) => a.id === s.action && a.on.includes(s.resource))) bad(`Scenario ${s.id}: action does not fit the resource`)
      if (s.attachments) checkAtt(s.attachments, `scenario ${s.id}`)
      if (s.allowed !== (s.layer === null)) bad(`Scenario ${s.id}: layer must be null exactly when allowed`)
    }
  })

export type GuardrailsParams = z.infer<typeof paramsSchema>
export type Node = GuardrailsParams['nodes'][number]
export type Scp = GuardrailsParams['scps'][number]
export type Principal = GuardrailsParams['principals'][number]
export type Resource = GuardrailsParams['resources'][number]
export type Attachments = Record<string, string[]>

export interface Request {
  principal: string
  action: string
  resource: string
  region: string
}

export interface Step {
  /** The layer the step looks at. */
  layer: Layer | 'start' | 'result'
  verdict: 'info' | 'pass' | 'skip' | 'deny' | 'allow'
  text: string
}

export interface Decision {
  allowed: boolean
  /** The layer that denied. Null when allowed. */
  layer: Layer | null
  steps: Step[]
}

export const LAYER_LABEL: Record<Layer, string> = {
  scp: 'an SCP',
  boundary: 'the permissions boundary',
  identity: 'the identity policy',
  resource: 'the resource policy',
}

const globToRegExp = (pattern: string) => new RegExp(`^${pattern.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*')}$`)
const actionMatches = (patterns: readonly string[], action: string) => patterns.some((p) => globToRegExp(p).test(action))

/** Does the statement cover this request (action, and Region condition)? */
export function covers(s: Statement, action: string, region: string): boolean {
  if (!actionMatches(s.actions, action)) return false
  if (s.exceptActions && actionMatches(s.exceptActions, action)) return false
  if (s.whenRegionNotIn && s.whenRegionNotIn.includes(region)) return false
  return true
}

/** A plain-words line for a statement, shown next to each policy. */
export function describeStatement(s: Statement | ResourceStatement, regions: GuardrailsParams['regions'] = []): string {
  const name = (r: string) => regions.find((x) => x.id === r)?.id ?? r
  const verb = s.effect === 'allow' ? 'Allow' : 'Deny'
  const what = s.actions.includes('*') ? 'everything' : s.actions.join(', ')
  const except = s.exceptActions ? ` except ${s.exceptActions.join(', ')}` : ''
  const region = s.whenRegionNotIn ? ` when the Region is not ${s.whenRegionNotIn.map(name).join(', ')}` : ''
  const who = 'who' in s ? ` for ${s.who.join(', ')}` : ''
  return `${verb} ${what}${except}${region}${who}`
}

export const chainOf = (p: GuardrailsParams, nodeId: string): string[] => {
  const chain: string[] = []
  for (let n = p.nodes.find((x) => x.id === nodeId); n; n = n.parent ? p.nodes.find((x) => x.id === n!.parent) : undefined) chain.unshift(n.id)
  return chain
}

/** Every node starts with the default SCP, as AWS attaches FullAWSAccess to each one. */
export const defaultAttachments = (p: GuardrailsParams): Attachments => Object.fromEntries(p.nodes.map((n) => [n.id, [p.defaultScp]]))

export const baselineAttachments = (p: GuardrailsParams, override?: Attachments): Attachments => ({
  ...defaultAttachments(p),
  ...p.baseline,
  ...override,
})

const whoMatches = (who: readonly string[], pr: Principal, inOrg: boolean) =>
  who.includes('any') || (who.includes('org') && inOrg) || who.includes(pr.account) || who.includes(pr.id)

export function evaluate(p: GuardrailsParams, att: Attachments, req: Request): Decision {
  const pr = p.principals.find((x) => x.id === req.principal)!
  const rs = p.resources.find((x) => x.id === req.resource)!
  const { action, region } = req
  const nodeOf = (id: string) => p.nodes.find((n) => n.id === id)
  const nameOf = (id: string) => nodeOf(id)?.label ?? p.outsideAccounts.find((a) => a.id === id)?.label ?? id
  const steps: Step[] = []
  const inOrg = nodeOf(pr.account)?.kind === 'account'
  const resAccount = rs.account === 'self' ? pr.account : rs.account
  const sameAccount = resAccount === pr.account
  const finish = (allowed: boolean, layer: Layer | null, text: string): Decision => {
    steps.push({ layer: layer ?? 'result', verdict: allowed ? 'allow' : 'deny', text })
    return { allowed, layer, steps }
  }

  steps.push({
    layer: 'start',
    verdict: 'info',
    text: `${pr.label} is in ${nameOf(pr.account)}. The resource, ${rs.label}, is in ${sameAccount ? 'the same account' : nameOf(resAccount)}${sameAccount ? '' : ': a cross-account request'}. Everything starts as an implicit deny.`,
  })

  // Which SCPs apply: member accounts only, never the management account or service-linked roles.
  const exempt = !inOrg
    ? 'The caller is outside the organization, so your SCPs do not limit it.'
    : nodeOf(pr.account)?.management
      ? 'The management account is not limited by SCPs.'
      : pr.serviceLinked
        ? 'Service-linked roles are not limited by SCPs.'
        : null
  const chain = exempt ? [] : chainOf(p, pr.account)
  const scpsAt = (node: string) => (att[node] ?? []).map((sid) => p.scps.find((s) => s.id === sid)!)

  // Step 1: an explicit deny in any layer ends the request.
  for (const node of chain) {
    for (const scp of scpsAt(node)) {
      if (scp.statements.some((s) => s.effect === 'deny' && covers(s, action, region))) {
        return finish(false, 'scp', `Explicit deny: "${scp.label}" is attached to ${nameOf(node)} and denies this request. No allow anywhere can override it.`)
      }
    }
  }
  steps.push({ layer: 'scp', verdict: exempt ? 'skip' : 'pass', text: exempt ?? `No SCP from the root down to ${nameOf(pr.account)} denies this request.` })

  if (pr.boundary?.some((s) => s.effect === 'deny' && covers(s, action, region))) {
    return finish(false, 'boundary', 'Explicit deny in the permissions boundary.')
  }
  const identityDeny = pr.identity.some((s) => s.effect === 'deny' && covers(s, action, region))
  if (identityDeny) return finish(false, 'identity', 'Explicit deny in the identity policy. An explicit deny beats every allow.')
  const resourceMatches = (effect: 'allow' | 'deny') =>
    (rs.policy ?? []).some((s) => s.effect === effect && covers(s, action, region) && whoMatches(s.who, pr, inOrg))
  if (resourceMatches('deny')) return finish(false, 'resource', `Explicit deny in the resource policy of ${rs.label}. It applies to this caller.`)
  steps.push({ layer: 'identity', verdict: 'pass', text: 'No identity policy, boundary or resource policy denies it explicitly.' })

  // Step 2: SCPs need an allow at every level.
  if (!exempt) {
    for (const node of chain) {
      const attached = scpsAt(node)
      if (!attached.some((scp) => scp.statements.some((s) => s.effect === 'allow' && covers(s, action, region)))) {
        return finish(
          false,
          'scp',
          attached.length === 0
            ? `${nameOf(node)} has no SCP attached, so nothing is allowed at that level. An SCP allow is needed at every level from the root down.`
            : `No SCP attached to ${nameOf(node)} allows this action. An SCP allow is needed at every level from the root down.`,
        )
      }
    }
    steps.push({ layer: 'scp', verdict: 'pass', text: `Every level from the root to ${nameOf(pr.account)} has an SCP that allows it. That is only a ceiling: it grants nothing.` })
  }

  // Step 3: the grants. Same account: identity or resource policy. Cross-account: both.
  const identityAllow = pr.identity.some((s) => s.effect === 'allow' && covers(s, action, region))
  const resourceAllow = resourceMatches('allow')
  if (sameAccount) {
    if (!identityAllow && !resourceAllow) {
      return finish(false, 'identity', `Nothing grants it: the identity policy has no allow${rs.policy ? ' and the resource policy does not allow this caller' : ''}. SCPs and boundaries never grant, so it stays an implicit deny.`)
    }
    steps.push({ layer: 'identity', verdict: 'pass', text: `Same account: an allow in ${identityAllow ? 'the identity policy' : 'the resource policy'} is enough.` })
  } else {
    if (!identityAllow) return finish(false, 'identity', `Cross-account needs both sides. The caller's own identity policy has no allow for this action.`)
    if (!resourceAllow) return finish(false, 'resource', `Cross-account needs both sides. The identity policy allows it, but the resource policy of ${rs.label} does not allow this caller.`)
    steps.push({ layer: 'resource', verdict: 'pass', text: 'Cross-account: the identity policy and the resource policy both allow it.' })
  }

  // Step 4: the permissions boundary.
  if (pr.boundary) {
    if (!pr.boundary.some((s) => s.effect === 'allow' && covers(s, action, region))) {
      return finish(false, 'boundary', 'The permissions boundary does not allow this action. A boundary sets the maximum, so the grant is cut back to nothing.')
    }
    steps.push({ layer: 'boundary', verdict: 'pass', text: 'The permissions boundary allows it too. The result is the overlap of the boundary and the grant.' })
  }

  return finish(true, null, 'Nothing denies it, every limit allows it and a grant exists: allowed.')
}
