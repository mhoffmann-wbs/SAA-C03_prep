// VPC and network cost: a rule that maps a Brightwater network need to the
// component that fits (lessons 3.4 and 4.4), and an illustrative monthly bill
// for a VPC whose private app subnets reach S3, DynamoDB, Secrets Manager and
// the internet, and whose VPCs are joined by peering or a Transit Gateway.
// The rules are the lessons': a NAT gateway bills hours plus every GB it
// processes; one shared zonal NAT gateway is cheapest on hours but adds
// cross-AZ transfer and cuts the other AZs off if its AZ fails; one per AZ
// (or a regional NAT gateway, billed for each AZ it operates in) keeps
// traffic in its AZ; gateway endpoints for S3 and DynamoDB cost nothing;
// interface endpoints bill per hour in each AZ plus per GB; peering has no
// hourly or processing fee but needs one link per pair; Transit Gateway bills
// per attachment-hour plus per GB. Every rate and volume is illustrative.
import { z } from 'zod'

const nonEmpty = z.string().trim().min(1)
const id = z.string().regex(/^[a-z][a-z0-9-]*$/)

export const OPTIONS = ['gateway-endpoint', 'interface-endpoint', 'shared-nat', 'nat-per-az', 'regional-nat', 'peering', 'tgw', 'privatelink-service'] as const
export type Option = (typeof OPTIONS)[number]

export const TRAITS = ['s3-dynamodb', 'other-service', 'internet-out', 'ha', 'low-effort', 'dev', 'two-vpcs', 'many-vpcs', 'expose'] as const
export type Trait = (typeof TRAITS)[number]

export const NAT_DESIGNS = ['none', 'shared', 'per-az', 'regional'] as const
export type NatDesign = (typeof NAT_DESIGNS)[number]
export const LINKS = ['peering', 'tgw'] as const
export type Link = (typeof LINKS)[number]
export type Path2 = 'nat' | 'endpoint'
export type SecretsPath = 'nat' | 'interface'

export const DESTINATIONS = ['s3', 'dynamodb', 'secrets', 'payments'] as const
export type Destination = (typeof DESTINATIONS)[number]

export const paramsSchema = z.object({
  options: z.array(z.object({ id: z.enum(OPTIONS), label: nonEmpty, fit: nonEmpty })).length(OPTIONS.length),
  needs: z
    .array(z.object({ id, text: nonEmpty, traits: z.array(z.enum(TRAITS)), answer: z.enum(OPTIONS), why: nonEmpty }))
    .min(8),
  destinations: z.array(z.object({ id: z.enum(DESTINATIONS), label: nonEmpty })).length(DESTINATIONS.length),
  /** Illustrative rates in dollars. Only their direction is meant to be true. */
  rates: z.object({
    natHour: z.number().positive(),
    natGb: z.number().positive(),
    interfaceEndpointHourPerAz: z.number().positive(),
    interfaceEndpointGb: z.number().positive(),
    /** Cross-AZ transfer per GB, both directions combined. */
    crossAzGb: z.number().positive(),
    tgwAttachmentHour: z.number().positive(),
    tgwGb: z.number().positive(),
  }),
  /** Illustrative monthly volumes in GB. */
  traffic: z.object({
    s3Gb: z.number().min(0),
    dynamodbGb: z.number().min(0),
    secretsGb: z.number().min(0),
    paymentsGb: z.number().min(0),
    interVpcGb: z.number().min(0),
  }),
})

export type VpcCostParams = z.infer<typeof paramsSchema>

/**
 * The component a need points to. A service shared with other VPCs, even
 * overlapping ones, is a PrivateLink endpoint service. Joining VPCs is
 * Transit Gateway for many and peering for two heavy talkers. AWS-service
 * traffic goes through a gateway endpoint (S3, DynamoDB) or an interface
 * endpoint (everything else, partner services too). Outbound internet goes
 * through a NAT gateway: shared for dev, a regional one for production with
 * the least effort, one per AZ for production otherwise.
 */
export function recommend(traits: readonly Trait[]): Option {
  const has = (t: Trait) => traits.includes(t)
  if (has('expose')) return 'privatelink-service'
  if (has('many-vpcs')) return 'tgw'
  if (has('two-vpcs')) return 'peering'
  if (has('s3-dynamodb')) return 'gateway-endpoint'
  if (has('other-service')) return 'interface-endpoint'
  if (has('internet-out')) {
    if (has('dev') && !has('ha')) return 'shared-nat'
    return has('low-effort') ? 'regional-nat' : 'nat-per-az'
  }
  throw new Error('A need must name a traffic pattern')
}

export interface Config {
  azs: number
  nat: NatDesign
  s3: Path2
  dynamodb: Path2
  secrets: SecretsPath
  secretsGb: number
  vpcs: number
  link: Link
}

export const peeringConnections = (n: number) => (n * (n - 1)) / 2

export interface Bill {
  natHours: number
  natProcessing: number
  crossAz: number
  endpointHours: number
  endpointProcessing: number
  linkHours: number
  linkProcessing: number
  total: number
  /** GB a month sent through a NAT gateway. */
  natGb: number
  /** GB a month that cross an AZ to reach a NAT gateway. */
  crossAzGb: number
  peerings: number
  attachments: number
  /** Destinations that need a NAT gateway but have none. */
  unreachable: Destination[]
}

const HOURS = 730

export function monthlyBill(p: VpcCostParams, c: Config): Bill {
  const { rates: r, traffic: t } = p
  const via: Record<Destination, 'nat' | 'endpoint'> = {
    s3: c.s3,
    dynamodb: c.dynamodb,
    secrets: c.secrets === 'interface' ? 'endpoint' : 'nat',
    payments: 'nat',
  }
  const gb: Record<Destination, number> = { s3: t.s3Gb, dynamodb: t.dynamodbGb, secrets: c.secretsGb, payments: t.paymentsGb }
  const needNat = DESTINATIONS.filter((d) => via[d] === 'nat')
  const unreachable = c.nat === 'none' ? needNat : []
  const natGb = c.nat === 'none' ? 0 : needNat.reduce((sum, d) => sum + gb[d], 0)
  const gateways = c.nat === 'none' ? 0 : c.nat === 'shared' ? 1 : c.azs
  const natHours = gateways * r.natHour * HOURS
  const natProcessing = natGb * r.natGb
  const crossAzGb = c.nat === 'shared' ? (natGb * (c.azs - 1)) / c.azs : 0
  const crossAz = crossAzGb * r.crossAzGb
  const endpointHours = c.secrets === 'interface' ? c.azs * r.interfaceEndpointHourPerAz * HOURS : 0
  const endpointProcessing = c.secrets === 'interface' ? c.secretsGb * r.interfaceEndpointGb : 0
  const attachments = c.link === 'tgw' ? c.vpcs : 0
  const linkHours = attachments * r.tgwAttachmentHour * HOURS
  const linkProcessing = c.link === 'tgw' ? t.interVpcGb * r.tgwGb : 0
  const total = natHours + natProcessing + crossAz + endpointHours + endpointProcessing + linkHours + linkProcessing
  return {
    natHours, natProcessing, crossAz, endpointHours, endpointProcessing, linkHours, linkProcessing, total,
    natGb, crossAzGb, peerings: c.link === 'peering' ? peeringConnections(c.vpcs) : 0, attachments, unreachable,
  }
}

export interface Availability {
  /** True when the loss of any one AZ leaves every other AZ with outbound internet. */
  independent: boolean
  /** Destinations the other AZs can no longer reach when the NAT gateway's AZ fails. */
  lost: Destination[]
}

/**
 * With one shared zonal NAT gateway in AZ A, losing AZ A cuts the other AZs
 * off from everything that goes through it. Paths over endpoints don't depend
 * on it. One per AZ and a regional NAT gateway are independent per AZ.
 */
export function availability(c: Config): Availability {
  if (c.nat !== 'shared') return { independent: true, lost: [] }
  const via = { s3: c.s3 === 'nat', dynamodb: c.dynamodb === 'nat', secrets: c.secrets === 'nat', payments: true }
  return { independent: false, lost: DESTINATIONS.filter((d) => via[d]) }
}
