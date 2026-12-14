import { useState } from 'react'
import { Choice, Illustrative, Panel, Placement } from '../ui'
import {
  type Attachments,
  type GuardrailsParams,
  LAYER_LABEL,
  type Node,
  type Request,
  baselineAttachments,
  chainOf,
  defaultAttachments,
  describeStatement,
  evaluate,
} from './model'

const KIND_LABEL = { root: 'root', ou: 'OU', account: 'account' } as const
const TONE: Record<string, string> = {
  info: 'text-slate-500',
  pass: 'text-green-600',
  skip: 'text-slate-500',
  allow: 'text-green-600',
  deny: 'text-red-600',
}
const MARK: Record<string, string> = { info: 'Start', pass: 'Pass', skip: 'Skipped', allow: 'Allowed', deny: 'Denied' }

export default function GuardrailsSim({ params }: { params: GuardrailsParams }) {
  const [att, setAtt] = useState<Attachments>(() => defaultAttachments(params))
  const [selected, setSelected] = useState('root')
  const first = params.actions.find((a) => a.id === 'ec2:RunInstances') ?? params.actions[0]!
  const [req, setReq] = useState<Request>({ principal: params.principals[0]!.id, action: first.id, resource: first.on[0]!, region: 'sa-east-1' })

  const toggle = (node: string, scp: string) =>
    setAtt((a) => ({ ...a, [node]: a[node]?.includes(scp) ? a[node]!.filter((s) => s !== scp) : [...(a[node] ?? []), scp] }))

  return (
    <div className="space-y-6">
      <Illustrative>
        Simplified on purpose: each policy here is a short list of plain statements (allow or deny, action patterns, sometimes a Region). Real IAM and SCP
        policies have more elements. The rules the model follows are the real ones.
      </Illustrative>
      <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
        <Panel title="Brightwater's organization">
          <TreeView params={params} att={att} selected={selected} onSelect={setSelected} />
          <div className="mt-4 flex flex-wrap gap-2">
            <button type="button" onClick={() => setAtt(baselineAttachments(params))} className="rounded border border-slate-300 px-3 py-1 text-sm">
              Load Aiko's guardrails
            </button>
            <button type="button" onClick={() => setAtt(defaultAttachments(params))} className="rounded border border-slate-300 px-3 py-1 text-sm">
              Reset to FullAWSAccess only
            </button>
          </div>
        </Panel>
        <NodePanel params={params} att={att} node={params.nodes.find((n) => n.id === selected)!} onToggle={toggle} />
      </div>

      <Evaluator params={params} att={att} req={req} setReq={setReq} />

      <Placement
        title="Which layer decides?"
        noun="requests"
        options={[
          { id: 'allowed', label: 'Allowed' },
          { id: 'scp', label: 'Denied by an SCP' },
          { id: 'boundary', label: 'Denied by the permissions boundary' },
          { id: 'identity', label: 'Denied by the identity policy' },
          { id: 'resource', label: 'Denied by the resource policy' },
        ]}
        cards={params.scenarios.map((s) => ({ id: s.id, text: s.text, answer: s.layer ?? 'allowed', why: s.why }))}
      />
    </div>
  )
}

function TreeView({ params, att, selected, onSelect }: { params: GuardrailsParams; att: Attachments; selected: string; onSelect: (id: string) => void }) {
  const render = (node: Node) => {
    const kids = params.nodes.filter((n) => n.parent === node.id)
    const count = att[node.id]?.length ?? 0
    return (
      <li key={node.id}>
        <button
          type="button"
          aria-pressed={node.id === selected}
          onClick={() => onSelect(node.id)}
          className={`my-0.5 rounded border px-2 py-1 text-left text-sm ${node.id === selected ? 'border-brand bg-brand text-chalk' : 'border-slate-300'}`}
        >
          {node.label}{' '}
          <span className="opacity-70">
            ({KIND_LABEL[node.kind]}, {count} SCP{count === 1 ? '' : 's'})
          </span>
        </button>
        {kids.length > 0 && <ul className="ml-4 border-l border-slate-200 pl-2">{kids.map(render)}</ul>}
      </li>
    )
  }
  return <ul>{render(params.nodes[0]!)}</ul>
}

function NodePanel({ params, att, node, onToggle }: { params: GuardrailsParams; att: Attachments; node: Node; onToggle: (node: string, scp: string) => void }) {
  const attached = att[node.id] ?? []
  const grants = attached.some((sid) => params.scps.find((s) => s.id === sid)!.statements.some((s) => s.effect === 'allow'))
  const above = chainOf(params, node.id).slice(0, -1)
  const inherited = above.flatMap((n) => (att[n] ?? []).map((sid) => `${params.scps.find((s) => s.id === sid)!.label} (from ${params.nodes.find((x) => x.id === n)!.label})`))
  return (
    <Panel title={`SCPs on ${node.label}`}>
      <fieldset className="space-y-3">
        <legend className="sr-only">SCPs attached to {node.label}</legend>
        {params.scps.map((scp) => (
          <label key={scp.id} className="flex items-start gap-2 text-sm">
            <input type="checkbox" checked={attached.includes(scp.id)} onChange={() => onToggle(node.id, scp.id)} className="mt-1 accent-brand" />
            <span>
              <strong>{scp.label}</strong>
              <br />
              {scp.plain}
              <br />
              <span className="font-mono text-xs text-slate-500">{scp.statements.map((s) => describeStatement(s, params.regions)).join('; ')}</span>
            </span>
          </label>
        ))}
      </fieldset>
      {node.management && (
        <p className="mt-3 rounded border border-slate-200 p-2 text-sm">SCPs never limit the management account, so nothing attached here changes what its roles can do.</p>
      )}
      {!node.management && node.kind !== 'root' && inherited.length > 0 && <p className="mt-3 text-sm text-slate-600">Also applies from above: {inherited.join(', ')}.</p>}
      {!grants && (
        <p role="alert" className="mt-3 rounded border border-red-300 bg-red-50 p-2 text-sm">
          Nothing attached here allows anything. Every request from {node.kind === 'account' ? 'this account' : 'the accounts below'} fails, because an SCP allow is
          needed at every level.
        </p>
      )}
    </Panel>
  )
}

function Evaluator({ params, att, req, setReq }: { params: GuardrailsParams; att: Attachments; req: Request; setReq: (r: Request) => void }) {
  const action = params.actions.find((a) => a.id === req.action)!
  const principal = params.principals.find((p) => p.id === req.principal)!
  const resource = params.resources.find((r) => r.id === req.resource)!
  const decision = evaluate(params, att, req)
  const fmt = (list: readonly Parameters<typeof describeStatement>[0][]) => list.map((s) => describeStatement(s, params.regions)).join('; ')

  return (
    <Panel title="Evaluate a request">
      <div className="grid gap-4 md:grid-cols-2">
        <div className="space-y-4">
          <Choice label="Who is asking?" value={req.principal} options={params.principals} onChange={(p) => setReq({ ...req, principal: p })} />
          <Choice
            label="What do they want to do?"
            value={req.action}
            options={params.actions.map((a) => ({ id: a.id, label: `${a.say} (${a.id})` }))}
            onChange={(aid) => {
              const a = params.actions.find((x) => x.id === aid)!
              setReq({ ...req, action: aid, resource: a.on.includes(req.resource) ? req.resource : a.on[0]! })
            }}
          />
          <Choice
            label="On which resource?"
            value={req.resource}
            options={params.resources.filter((r) => action.on.includes(r.id))}
            onChange={(r) => setReq({ ...req, resource: r })}
          />
          <Choice label="In which Region?" value={req.region} options={params.regions} onChange={(r) => setReq({ ...req, region: r })} />
          <div className="rounded border border-slate-200 p-3 text-sm">
            <p className="font-semibold">The policies in play</p>
            <p>
              <span className="text-slate-500">Identity policy:</span> {fmt(principal.identity)}
            </p>
            <p>
              <span className="text-slate-500">Permissions boundary:</span> {principal.boundary ? fmt(principal.boundary) : 'none'}
            </p>
            <p>
              <span className="text-slate-500">Resource policy:</span> {resource.policy ? fmt(resource.policy) : 'none'}
            </p>
          </div>
        </div>
        <div aria-live="polite" role="status">
          <p className={`rounded border p-3 font-semibold ${decision.allowed ? 'border-green-600 bg-green-50' : 'border-red-600 bg-red-50'}`}>
            {decision.allowed ? 'Allowed' : `Denied by ${LAYER_LABEL[decision.layer!]}`}
          </p>
          <ol className="mt-3 space-y-2 text-sm">
            {decision.steps.map((s, i) => (
              <li key={i}>
                <strong className={TONE[s.verdict]}>{MARK[s.verdict]}.</strong> {s.text}
              </li>
            ))}
          </ol>
        </div>
      </div>
    </Panel>
  )
}
