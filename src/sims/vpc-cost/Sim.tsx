import { useState } from 'react'
import { Bar, Choice, Illustrative, Panel, Placement, Slider, Stat } from '../ui'
import { type Config, type Link, type NatDesign, type Path2, type SecretsPath, type VpcCostParams, availability, monthlyBill } from './model'

const usd = (x: number) => `$${Math.round(x).toLocaleString('en-US')}`
const AZ_NAMES = ['A', 'B', 'C']

const NAT_CHOICES: { id: NatDesign; label: string }[] = [
  { id: 'none', label: 'No NAT gateway' },
  { id: 'shared', label: 'One shared NAT gateway' },
  { id: 'per-az', label: 'One NAT gateway per AZ' },
  { id: 'regional', label: 'Regional NAT gateway' },
]
const PATH2: { id: Path2; label: string }[] = [
  { id: 'nat', label: 'Through the NAT gateway' },
  { id: 'endpoint', label: 'Gateway endpoint' },
]
const SECRETS: { id: SecretsPath; label: string }[] = [
  { id: 'nat', label: 'Through the NAT gateway' },
  { id: 'interface', label: 'Interface endpoint' },
]
const LINK_CHOICES: { id: Link; label: string }[] = [
  { id: 'peering', label: 'Peering mesh' },
  { id: 'tgw', label: 'Transit Gateway' },
]
const AZ_CHOICES = [
  { id: '2', label: 'Two AZs' },
  { id: '3', label: 'Three AZs' },
]

export default function VpcCostSim({ params }: { params: VpcCostParams }) {
  const [cfg, setCfg] = useState<Config>({
    azs: 3,
    nat: 'shared',
    s3: 'nat',
    dynamodb: 'nat',
    secrets: 'nat',
    secretsGb: params.traffic.secretsGb,
    vpcs: 6,
    link: 'peering',
  })
  const set = <K extends keyof Config>(key: K, value: Config[K]) => setCfg((c) => ({ ...c, [key]: value }))
  const bill = monthlyBill(params, cfg)
  const av = availability(cfg)
  const label = (id: string) => params.destinations.find((d) => d.id === id)!.label
  const rows = [
    { label: 'NAT hours', value: bill.natHours },
    { label: 'NAT data processing', value: bill.natProcessing },
    { label: 'Cross-AZ transfer', value: bill.crossAz },
    { label: 'Endpoint hours', value: bill.endpointHours },
    { label: 'Endpoint data', value: bill.endpointProcessing },
    { label: 'Transit Gateway hours', value: bill.linkHours },
    { label: 'Transit Gateway data', value: bill.linkProcessing },
  ]
  const biggest = Math.max(...rows.map((r) => r.value), 1)
  const azs = AZ_NAMES.slice(0, cfg.azs)

  return (
    <div className="space-y-6">
      <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
        <Panel title="Design the network">
          <div className="space-y-4">
            <Choice label="Availability Zones" value={String(cfg.azs)} options={AZ_CHOICES} onChange={(v) => set('azs', Number(v))} />
            <Choice label="Outbound internet" value={cfg.nat} options={NAT_CHOICES} onChange={(v) => set('nat', v)} />
            <Choice label="S3 traffic" value={cfg.s3} options={PATH2} onChange={(v) => set('s3', v)} />
            <Choice label="DynamoDB traffic" value={cfg.dynamodb} options={PATH2} onChange={(v) => set('dynamodb', v)} />
            <Choice label="Secrets Manager traffic" value={cfg.secrets} options={SECRETS} onChange={(v) => set('secrets', v)} />
            <Slider
              label="Secrets Manager traffic a month"
              value={cfg.secretsGb}
              min={0}
              max={5000}
              step={100}
              onChange={(v) => set('secretsGb', v)}
              format={(v) => `${v.toLocaleString('en-US')} GB`}
              hint="Try the interface endpoint at low and at high volume."
            />
            <Choice label="Joining the VPCs" value={cfg.link} options={LINK_CHOICES} onChange={(v) => set('link', v)} />
            <Slider label="Number of VPCs" value={cfg.vpcs} min={2} max={20} step={1} onChange={(v) => set('vpcs', v)} />
          </div>
        </Panel>

        <div className="space-y-4">
          <Panel title="Brightwater's VPC">
            <div className="grid gap-2 sm:grid-cols-[repeat(auto-fit,minmax(8rem,1fr))]">
              {azs.map((az, i) => (
                <div key={az} className="rounded border border-slate-300 p-2 text-sm">
                  <p className="font-semibold">AZ {az}</p>
                  <p className="mt-1 rounded bg-brand/10 p-1">Private app subnet</p>
                  {(cfg.nat === 'per-az' || cfg.nat === 'regional' || (cfg.nat === 'shared' && i === 0)) && (
                    <p className="mt-1 rounded border border-brand p-1">{cfg.nat === 'regional' ? 'Regional NAT (this AZ)' : 'NAT gateway'}</p>
                  )}
                  {cfg.s3 === 'endpoint' && i === 0 && <p className="mt-1 rounded border border-slate-300 p-1">S3 and DynamoDB gateway endpoints are route targets for the whole VPC</p>}
                  {cfg.secrets === 'interface' && <p className="mt-1 rounded border border-slate-300 p-1">Secrets Manager interface endpoint</p>}
                </div>
              ))}
            </div>
            {cfg.nat === 'shared' && <p className="mt-2 text-sm text-slate-600">AZ B and AZ C send NAT traffic across an AZ to the gateway in AZ A.</p>}
          </Panel>

          <Panel title="Monthly bill">
            <div className="space-y-3" aria-live="polite">
              <div className="grid grid-cols-2 gap-3">
                <Stat label="Monthly total" value={usd(bill.total)} note="illustrative" />
                <Stat label="Sent through NAT" value={`${Math.round(bill.natGb).toLocaleString('en-US')} GB`} note={`${Math.round(bill.crossAzGb).toLocaleString('en-US')} GB cross an AZ`} />
              </div>
              {rows.map((r) => (
                <Bar key={r.label} label={r.label} fraction={r.value / biggest} text={usd(r.value)} muted={r.value === 0} />
              ))}
              {bill.unreachable.length > 0 && (
                <p role="alert" className="rounded border border-red-300 bg-red-50 p-3 text-sm">
                  With no NAT gateway, private subnets can't reach: {bill.unreachable.map(label).join(', ')}.
                </p>
              )}
            </div>
          </Panel>

          <Panel title="If an AZ fails">
            <p role="status" aria-label="Availability" className="text-sm">
              {cfg.nat === 'none'
                ? 'There is no outbound internet at all, in any AZ.'
                : av.independent
                  ? `Each AZ has its own way out. If one AZ fails, the others keep their outbound internet${cfg.nat === 'regional' ? ' (the regional gateway keeps running in the zones that remain)' : ''}.`
                  : `If AZ A fails, AZ B and AZ C lose outbound internet through the shared NAT gateway${av.lost.length ? `: ${av.lost.map(label).join(', ')}` : ''}.`}
            </p>
          </Panel>

          <Panel title="Joining the VPCs">
            <p role="status" aria-label="VPC link" className="text-sm">
              {cfg.link === 'peering'
                ? `${bill.peerings} peering connections for ${cfg.vpcs} VPCs, each with its own routes. No hourly or processing fee, and no transitive routing.`
                : `${bill.attachments} Transit Gateway attachments for ${cfg.vpcs} VPCs: ${usd(bill.linkHours + bill.linkProcessing)} a month in attachment-hours and data. Routes flow through the hub.`}
            </p>
          </Panel>
        </div>
      </div>

      <Illustrative>
        Illustrative numbers: a NAT gateway at ${params.rates.natHour.toFixed(3)} an hour and ${params.rates.natGb.toFixed(3)} a GB, an interface endpoint at $
        {params.rates.interfaceEndpointHourPerAz.toFixed(2)} an hour in each AZ and ${params.rates.interfaceEndpointGb.toFixed(2)} a GB, cross-AZ transfer at $
        {params.rates.crossAzGb.toFixed(2)} a GB, a Transit Gateway attachment at ${params.rates.tgwAttachmentHour.toFixed(2)} an hour and $
        {params.rates.tgwGb.toFixed(2)} a GB. Monthly traffic is made up too: {params.traffic.s3Gb.toLocaleString('en-US')} GB to S3,{' '}
        {params.traffic.dynamodbGb.toLocaleString('en-US')} GB to DynamoDB and {params.traffic.paymentsGb} GB to the payment provider, spread evenly over the AZs. Real
        rates vary by Region; see the AWS pricing pages linked below.
      </Illustrative>

      <Placement title="Pick the network component" noun="needs" options={params.options} cards={params.needs} />
    </div>
  )
}
