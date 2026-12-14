import { describe, expect, it } from 'vitest'
import data from '../../content/sims/edge-protection.json'
import { ATTACKS, BRIGHTWATER, DEFENCES, type DefenceId, NONE, OPTIONS, TRAITS, evaluate, normalize, paramsSchema, recommend, tally } from './model'

const params = paramsSchema.parse(data.params)
const on = (...ids: DefenceId[]) => ({ ...NONE, ...Object.fromEntries(ids.map((i) => [i, true])) })

describe('edge protection rules', () => {
  it('needs a web ACL with the right rule to stop web attacks', () => {
    expect(evaluate('sqli', on('sg')).status).toBe('through')
    expect(evaluate('sqli', on('waf-alb')).status).toBe('through')
    expect(evaluate('sqli', on('cloudfront', 'waf-edge', 'rule-managed'))).toMatchObject({ status: 'stopped', layer: 'waf-edge' })
    expect(evaluate('sqli', on('waf-alb', 'rule-managed'))).toMatchObject({ status: 'stopped', layer: 'waf-alb' })
    expect(evaluate('sqli', on('shield-advanced', 'nacl', 'sg')).status).toBe('through')
    expect(evaluate('bots', on('waf-alb', 'rule-bots')).status).toBe('stopped')
    expect(evaluate('geo', on('sg', 'nacl')).status).toBe('through')
  })

  it('cannot attach WAF to CloudFront or lock the origin without CloudFront', () => {
    const d = normalize(on('waf-edge', 'origin-lock', 'rule-managed'))
    expect(d['waf-edge']).toBe(false)
    expect(evaluate('sqli', on('waf-edge', 'rule-managed')).status).toBe('through')
    expect(evaluate('origin', on('origin-lock')).status).toBe('through')
  })

  it('only reduces a layer 7 flood without a rate-based rule', () => {
    expect(evaluate('flood7', NONE).status).toBe('through')
    expect(evaluate('flood7', on('cloudfront')).status).toBe('reduced')
    expect(evaluate('flood7', on('shield-advanced')).status).toBe('reduced')
    expect(evaluate('flood7', on('cloudfront', 'waf-edge', 'rule-rate')).status).toBe('stopped')
  })

  it('absorbs volumetric floods with Shield Standard at a locked CloudFront, or with Shield Advanced', () => {
    expect(evaluate('volumetric', NONE).status).toBe('reduced')
    expect(evaluate('volumetric', on('cloudfront')).reason).toBe('reduced-open')
    expect(evaluate('volumetric', on('cloudfront', 'origin-lock')).status).toBe('stopped')
    expect(evaluate('volumetric', on('shield-advanced')).status).toBe('stopped')
  })

  it('closes a leaked origin only when the origin accepts CloudFront only', () => {
    expect(evaluate('origin', on('cloudfront', 'waf-edge', 'rule-managed')).status).toBe('through')
    expect(evaluate('origin', on('waf-alb', 'rule-managed')).status).toBe('reduced')
    expect(evaluate('origin', on('cloudfront', 'origin-lock')).status).toBe('stopped')
  })

  it('denies a range with a network ACL, which a security group cannot do', () => {
    expect(evaluate('badip', on('sg')).status).toBe('through')
    expect(evaluate('badip', on('nacl'))).toMatchObject({ status: 'stopped', layer: 'nacl' })
    expect(evaluate('badip', on('waf-alb', 'rule-ip')).layer).toBe('waf-alb')
    expect(evaluate('probe', on('sg')).status).toBe('stopped')
  })

  it('gives cost protection with Shield Advanced and expert help only with a support plan too', () => {
    expect(evaluate('bill', NONE).status).toBe('through')
    expect(evaluate('bill', on('shield-advanced')).status).toBe('stopped')
    expect(evaluate('expert', on('support')).status).toBe('through')
    expect(evaluate('expert', on('shield-advanced'))).toMatchObject({ status: 'through', reason: 'needs-support' })
    expect(evaluate('expert', on('shield-advanced', 'support')).status).toBe('stopped')
  })

  it("leaves open only what Brightwater's design doesn't target: bots, countries and a bad range", () => {
    const open = ATTACKS.filter((a) => evaluate(a, BRIGHTWATER).status === 'through')
    expect(open).toEqual(['bots', 'geo', 'badip'])
    expect(tally(ATTACKS.map((a) => evaluate(a, BRIGHTWATER))).stopped).toBe(7)
  })
})

describe('edge protection data', () => {
  it('lists defences, attacks, options and traits in the model order', () => {
    expect(params.defences.map((d) => d.id)).toEqual([...DEFENCES])
    expect(params.attacks.map((a) => a.id)).toEqual([...ATTACKS])
    expect(params.options.map((o) => o.id)).toEqual([...OPTIONS])
    expect(params.traits.map((t) => t.id)).toEqual([...TRAITS])
  })

  it('explains every outcome the model can return, in every combination of defences', () => {
    const missing = new Set<string>()
    const bad = new Set<string>()
    const seen = new Set<string>()
    for (let m = 0; m < 1 << DEFENCES.length; m++) {
      const d = Object.fromEntries(DEFENCES.map((id, i) => [id, Boolean(m & (1 << i))])) as typeof NONE
      for (const a of params.attacks) {
        const o = evaluate(a.id, d)
        seen.add(`${a.id}/${o.reason}`)
        if (!a.reasons[o.reason]) missing.add(`${a.id}/${o.reason}`)
        if (!(o.layer === null ? o.status === 'through' : params.layers.some((l) => l.id === o.layer))) bad.add(`${a.id}/${o.reason}`)
      }
    }
    expect([...missing]).toEqual([])
    expect([...bad]).toEqual([])
    // and the data holds no explanation the model never uses
    const unused = params.attacks.flatMap((a) => Object.keys(a.reasons).filter((r) => !seen.has(`${a.id}/${r}`)).map((r) => `${a.id}/${r}`))
    expect(unused).toEqual([])
  })

  it('gives every attack a way to stop it and every attack a way to get through', () => {
    for (const a of ATTACKS) {
      expect(evaluate(a, NONE).status === 'stopped').toBe(false)
    }
    const all = Object.fromEntries(DEFENCES.map((d) => [d, true])) as typeof NONE
    expect(ATTACKS.filter((a) => evaluate(a, all).status !== 'stopped')).toEqual([])
  })

  it('gives every incident the control its traits lead to, and uses every option', () => {
    expect(params.incidents.filter((c) => recommend(c.traits) !== c.answer).map((c) => c.id)).toEqual([])
    expect(new Set(params.incidents.map((c) => c.answer)).size).toBe(OPTIONS.length)
    expect(recommend([])).toBeNull()
    expect(recommend(['http-flood', 'expert-help'])).toBe('shield-advanced')
  })
})
