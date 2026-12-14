import { describe, expect, it } from 'vitest'
import data from '../../content/sims/guardrails.json'
import { LAYERS, type Request, baselineAttachments, chainOf, defaultAttachments, evaluate, paramsSchema } from './model'

const params = paramsSchema.parse(data.params)
const base = baselineAttachments(params)
const none = defaultAttachments(params)
const run = (att: typeof base, r: Partial<Request> & { principal: string }) => {
  const principal = params.principals.find((p) => p.id === r.principal)!
  const action = params.actions.find((a) => a.id === (r.action ?? 'ec2:RunInstances'))!
  return evaluate(params, att, { action: action.id, resource: r.resource ?? action.on[0]!, region: r.region ?? 'eu-west-1', ...r, principal: principal.id })
}

describe('multi-account guardrails', () => {
  it('lists the chain from the root down', () => {
    expect(chainOf(params, 'card-payments')).toEqual(['root', 'workloads', 'prod', 'card-payments'])
  })

  it('never grants: an SCP that allows everything gives nothing without an identity or resource policy', () => {
    const p = { ...params, principals: params.principals.map((x) => (x.id === 'platform-admin' ? { ...x, identity: [] } : x)) }
    const d = evaluate(p, none, { principal: 'platform-admin', action: 'ec2:RunInstances', resource: 'compute', region: 'eu-west-1' })
    expect(d).toMatchObject({ allowed: false, layer: 'identity' })
    expect(run(none, { principal: 'platform-admin' }).allowed).toBe(true)
  })

  it('applies a parent SCP to everything below, and an explicit deny beats every allow', () => {
    expect(run(none, { principal: 'platform-admin', region: 'sa-east-1' }).allowed).toBe(true)
    const withDeny = { ...none, root: ['full-access', 'deny-regions'] }
    for (const principal of ['platform-admin', 'payments-deployer', 'sandbox-user']) {
      expect(run(withDeny, { principal, region: 'sa-east-1' }), principal).toMatchObject({ allowed: false, layer: 'scp' })
    }
  })

  it('does not apply SCPs to the management account, service-linked roles or outsiders', () => {
    expect(run(base, { principal: 'mgmt-admin', region: 'sa-east-1' }).allowed).toBe(true)
    expect(run(base, { principal: 'autoscaling-slr', region: 'sa-east-1' }).allowed).toBe(true)
    expect(run({ ...base, root: [] }, { principal: 'vendor-tool', action: 's3:GetObject', resource: 'exports' }).allowed).toBe(true)
  })

  it('needs an allow at every level, from the root down', () => {
    const noAllowAtOu = { ...none, workloads: [] }
    expect(run(noAllowAtOu, { principal: 'payments-deployer' })).toMatchObject({ allowed: false, layer: 'scp' })
    // The same request works above and beside the empty level.
    expect(run(noAllowAtOu, { principal: 'sandbox-user' }).allowed).toBe(true)
    // An allow list needs FullAWSAccess gone to bite, and allows only what it lists.
    const list = { ...none, 'sandbox-ou': ['sandbox-list'] }
    expect(run(list, { principal: 'sandbox-user' }).allowed).toBe(true)
    expect(run(list, { principal: 'sandbox-user', action: 'dynamodb:GetItem', resource: 'table' })).toMatchObject({ allowed: false, layer: 'scp' })
    expect(run({ ...none, 'sandbox-ou': ['full-access', 'sandbox-list'] }, { principal: 'sandbox-user', action: 'dynamodb:GetItem', resource: 'table' }).allowed).toBe(true)
  })

  it('needs both sides across accounts and either side inside one account', () => {
    expect(run(base, { principal: 'data-engineer', action: 's3:GetObject', resource: 'exports' }).allowed).toBe(true)
    expect(run(base, { principal: 'data-engineer', action: 's3:GetObject', resource: 'logs' })).toMatchObject({ allowed: false, layer: 'resource' })
    const noOwnAllow = { ...params, principals: params.principals.map((x) => (x.id === 'data-engineer' ? { ...x, identity: [] } : x)) }
    expect(evaluate(noOwnAllow, base, { principal: 'data-engineer', action: 's3:GetObject', resource: 'exports', region: 'eu-west-1' })).toMatchObject({ allowed: false, layer: 'identity' })
    // Same account: a resource policy alone can grant.
    const sameAccount = {
      ...params,
      principals: params.principals.map((x) => (x.id === 'log-admin' ? { ...x, identity: [] } : x)),
      resources: params.resources.map((r) => (r.id === 'logs' ? { ...r, policy: [{ effect: 'allow' as const, actions: ['s3:GetObject'], who: ['log-admin'] }] } : r)),
    }
    expect(evaluate(sameAccount, base, { principal: 'log-admin', action: 's3:GetObject', resource: 'logs', region: 'eu-west-1' }).allowed).toBe(true)
  })

  it('limits identity grants with the permissions boundary', () => {
    expect(run(base, { principal: 'dev-engineer', action: 'dynamodb:GetItem', resource: 'table' })).toMatchObject({ allowed: false, layer: 'boundary' })
    expect(run(base, { principal: 'dev-engineer' }).allowed).toBe(true)
  })

  it('agrees with every scenario in the data', () => {
    const wrong = params.scenarios.filter((s) => {
      const d = evaluate(params, baselineAttachments(params, s.attachments), s)
      return d.allowed !== s.allowed || d.layer !== s.layer
    })
    expect(wrong.map((s) => s.id)).toEqual([])
  })

  it('has every layer deciding a scenario, and both outcomes', () => {
    for (const layer of LAYERS) expect(params.scenarios.some((s) => s.layer === layer), layer).toBe(true)
    expect(params.scenarios.some((s) => s.allowed)).toBe(true)
    expect(params.scenarios.some((s) => !s.allowed)).toBe(true)
  })

  it('shows a trace that ends in the verdict', () => {
    for (const s of params.scenarios) {
      const d = evaluate(params, baselineAttachments(params, s.attachments), s)
      expect(d.steps[0]!.layer).toBe('start')
      expect(d.steps.at(-1)!.verdict).toBe(d.allowed ? 'allow' : 'deny')
    }
  })
})
