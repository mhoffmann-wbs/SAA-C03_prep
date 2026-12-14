import { describe, expect, it } from 'vitest'
import data from '../../content/sims/vpc-cost.json'
import { type Config, OPTIONS, availability, monthlyBill, paramsSchema, peeringConnections, recommend } from './model'

const params = paramsSchema.parse(data.params)
const base: Config = { azs: 3, nat: 'shared', s3: 'nat', dynamodb: 'nat', secrets: 'nat', secretsGb: 300, vpcs: 6, link: 'peering' }
const bill = (c: Partial<Config>) => monthlyBill(params, { ...base, ...c })

describe('VPC and network cost', () => {
  it('recommends the component the lessons name', () => {
    expect(recommend(['s3-dynamodb'])).toBe('gateway-endpoint')
    expect(recommend(['other-service'])).toBe('interface-endpoint')
    expect(recommend(['internet-out', 'dev'])).toBe('shared-nat')
    expect(recommend(['internet-out', 'ha'])).toBe('nat-per-az')
    expect(recommend(['internet-out', 'ha', 'low-effort'])).toBe('regional-nat')
    expect(recommend(['two-vpcs'])).toBe('peering')
    expect(recommend(['many-vpcs'])).toBe('tgw')
    expect(recommend(['expose'])).toBe('privatelink-service')
  })

  it('gives every need the option its traits lead to, and uses every option', () => {
    expect(params.needs.filter((n) => recommend(n.traits) !== n.answer).map((n) => n.id)).toEqual([])
    expect(new Set(params.needs.map((n) => n.answer)).size).toBe(OPTIONS.length)
    expect(params.options.map((o) => o.id)).toEqual([...OPTIONS])
  })

  it('removes NAT data processing for traffic sent through gateway endpoints', () => {
    const all = bill({})
    const s3 = bill({ s3: 'endpoint' })
    const both = bill({ s3: 'endpoint', dynamodb: 'endpoint' })
    expect(s3.natProcessing).toBeCloseTo(all.natProcessing - params.traffic.s3Gb * params.rates.natGb, 6)
    expect(both.natGb).toBe(300 + params.traffic.paymentsGb)
    expect(both.total).toBeLessThan(s3.total)
    expect(s3.total).toBeLessThan(all.total)
    // Gateway endpoints add no hourly or data charge of their own.
    expect(both.endpointHours + both.endpointProcessing).toBe(0)
  })

  it('costs more per hour with a NAT per AZ but removes cross-AZ transfer and the single-AZ dependency', () => {
    const shared = bill({ nat: 'shared' })
    const perAz = bill({ nat: 'per-az' })
    expect(perAz.natHours).toBeGreaterThan(shared.natHours)
    expect(perAz.natHours / shared.natHours).toBe(3)
    expect(shared.crossAz).toBeGreaterThan(0)
    expect(shared.crossAzGb).toBeCloseTo((shared.natGb * 2) / 3, 6)
    expect(perAz.crossAz).toBe(0)
    expect(availability(base).independent).toBe(false)
    expect(availability({ ...base, nat: 'per-az' }).independent).toBe(true)
  })

  it('bills a regional NAT gateway for the hours in each AZ, so it costs what one per AZ costs', () => {
    expect(bill({ nat: 'regional' }).total).toBeCloseTo(bill({ nat: 'per-az' }).total, 6)
    expect(bill({ nat: 'regional', azs: 2 }).natHours).toBeCloseTo(2 * params.rates.natHour * 730, 6)
    expect(availability({ ...base, nat: 'regional' }).independent).toBe(true)
  })

  it('loses only the destinations that go through the shared NAT gateway', () => {
    expect(availability(base).lost).toEqual(['s3', 'dynamodb', 'secrets', 'payments'])
    expect(availability({ ...base, s3: 'endpoint', dynamodb: 'endpoint', secrets: 'interface' }).lost).toEqual(['payments'])
  })

  it('flags destinations that need a NAT gateway when there is none', () => {
    expect(bill({ nat: 'none' }).unreachable).toEqual(['s3', 'dynamodb', 'secrets', 'payments'])
    expect(bill({ nat: 'none', s3: 'endpoint', dynamodb: 'endpoint', secrets: 'interface' }).unreachable).toEqual(['payments'])
  })

  it('makes an interface endpoint pay off only when the traffic is heavy', () => {
    const cheap = (gb: number) => bill({ nat: 'per-az', secretsGb: gb, secrets: 'interface' }).total < bill({ nat: 'per-az', secretsGb: gb, secrets: 'nat' }).total
    expect(cheap(0)).toBe(false)
    expect(cheap(100)).toBe(false)
    expect(cheap(5000)).toBe(true)
    expect(bill({ secrets: 'interface' }).endpointHours).toBeGreaterThan(0)
  })

  it('grows peering connections quadratically and Transit Gateway attachments linearly', () => {
    expect([2, 6, 10, 20].map(peeringConnections)).toEqual([1, 15, 45, 190])
    expect(bill({ vpcs: 10, link: 'peering' }).peerings).toBe(45)
    expect(bill({ vpcs: 10, link: 'tgw' }).attachments).toBe(10)
    expect(bill({ vpcs: 20, link: 'peering' }).peerings / bill({ vpcs: 10, link: 'peering' }).peerings).toBeGreaterThan(4)
    expect(bill({ vpcs: 20, link: 'tgw' }).attachments / bill({ vpcs: 10, link: 'tgw' }).attachments).toBe(2)
    // Peering has no hourly or processing fee; a Transit Gateway bills for both.
    const peer = bill({ link: 'peering' })
    expect(peer.linkHours + peer.linkProcessing).toBe(0)
    expect(bill({ link: 'tgw' }).total).toBeGreaterThan(peer.total)
  })
})
