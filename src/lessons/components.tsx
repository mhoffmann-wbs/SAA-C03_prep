import type { MDXComponents } from 'mdx/types'
import { Children, Fragment, type ComponentProps, type ReactNode } from 'react'
import { Link } from 'react-router'
import { SERVICE_BY_ID } from '../content/services'

/** Catalog cards for the AWS services a lesson covers: name (linking to its catalog page) and one-liner. */
export function Services({ ids }: { ids: string[] }) {
  return (
    <ul className="not-prose my-4 grid gap-3 sm:grid-cols-2">
      {ids.map((id) => {
        const s = SERVICE_BY_ID.get(id)
        if (!s) throw new Error(`Unknown service id "${id}"`)
        return (
          <li key={id} className="rounded-lg border border-slate-200 bg-white p-3">
            <Link to={`/services/${id}`} className="font-semibold text-brand-dark hover:underline">
              {s.name}
            </Link>
            <p className="mt-1 text-sm text-slate-600">{s.oneLiner}</p>
          </li>
        )
      })}
    </ul>
  )
}

/** A highlighted box for an exam trap or a key takeaway. */
export function Callout({ title, children }: { title: string; children: ReactNode }) {
  return (
    <aside className="not-prose my-4 rounded-lg border-l-4 border-accent bg-white p-4">
      <p className="font-semibold">{title}</p>
      <div className="mt-1 space-y-2 text-slate-700">{children}</div>
    </aside>
  )
}

// Architecture diagrams are nested HTML boxes rather than drawn SVG, so they
// reflow on phones, follow dark mode and stay readable by screen readers:
// <Diagram caption="…"><Zone kind="region" label="…"><Flow><Node id="alb" />…</Flow></Zone></Diagram>

/** A figure with a caption that wraps one architecture diagram. */
export function Diagram({ caption, children }: { caption: string; children: ReactNode }) {
  return (
    <figure className="not-prose my-6">
      <div className="space-y-3 rounded-lg border border-slate-200 bg-white p-3 text-sm">{children}</div>
      <figcaption className="mt-2 text-sm text-slate-600">{caption}</figcaption>
    </figure>
  )
}

const ZONE_STYLE = {
  account: 'border-slate-400 border-solid',
  region: 'border-brand border-solid',
  az: 'border-brand border-dashed',
  vpc: 'border-slate-500 border-solid',
  public: 'border-green-600 border-dashed bg-green-50',
  private: 'border-slate-400 border-dashed bg-slate-50',
  onprem: 'border-amber-300 border-solid bg-amber-50',
  edge: 'border-accent border-dotted',
} as const

/** A labelled boundary: an account, Region, Availability Zone, VPC, subnet, on-premises site or the edge. */
export function Zone({ kind, label, children }: { kind: keyof typeof ZONE_STYLE; label: string; children: ReactNode }) {
  return (
    <div role="group" aria-label={label} className={`min-w-0 flex-1 space-y-2 rounded-lg border-2 p-2 ${ZONE_STYLE[kind]}`}>
      <p className="text-xs font-semibold uppercase tracking-wide text-slate-600">{label}</p>
      {children}
    </div>
  )
}

/** Side-by-side boxes (stacked on phones), e.g. two Availability Zones. */
export function Row({ children }: { children: ReactNode }) {
  return <div className="flex flex-col gap-2 sm:flex-row">{children}</div>
}

/** Boxes in data-flow order, with an arrow between each pair (down on phones, right on wider screens). */
export function Flow({ children }: { children: ReactNode }) {
  const items = Children.toArray(children)
  return (
    <div className="flex flex-col items-stretch gap-1 sm:flex-row sm:items-center">
      {items.map((child, i) => (
        <Fragment key={i}>
          {i > 0 && (
            <span aria-hidden="true" className="self-center text-slate-500">
              <span className="sm:hidden">↓</span>
              <span className="hidden sm:inline">→</span>
            </span>
          )}
          {child}
        </Fragment>
      ))}
    </div>
  )
}

/** One component: a catalog service or feature by `id`, or a free `label` (users, an app server…). */
export function Node({ id, label, note }: { id?: string; label?: string; note?: string }) {
  const name = label ?? (id ? SERVICE_BY_ID.get(id)?.name : undefined)
  if (!name) throw new Error(`Node needs a label or a known service id (got "${id}")`)
  return (
    <div className="min-w-0 flex-1 rounded border border-slate-300 bg-white px-2 py-1 text-center">
      <span className="font-medium">{name}</span>
      {note && <span className="block text-xs text-slate-500">{note}</span>}
    </div>
  )
}

/** Heading ids for the lesson's "On this page" list. */
export const slug = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')

const textOf = (node: ReactNode): string =>
  Children.toArray(node)
    .map((c) => (typeof c === 'string' || typeof c === 'number' ? String(c) : typeof c === 'object' && 'props' in c ? textOf((c.props as { children?: ReactNode }).children) : ''))
    .join('')

const H2 = (props: ComponentProps<'h2'>) => <h2 id={slug(textOf(props.children))} className="scroll-mt-4" {...props} />
const H3 = (props: ComponentProps<'h3'>) => <h3 id={slug(textOf(props.children))} className="scroll-mt-4" {...props} />

/** Links starting with / go through the router (so the Pages base path applies); others open in a new tab. */
function A({ href = '', ...props }: ComponentProps<'a'>) {
  if (href.startsWith('/')) return <Link to={href} {...props} />
  return <a href={href} target="_blank" rel="noreferrer" {...props} />
}

/**
 * Tables and code blocks scroll sideways on phones (see index.css), so they take
 * keyboard focus: a keyboard user can then scroll them with the arrow keys.
 */
const Table = (props: ComponentProps<'table'>) => <table tabIndex={0} {...props} />
const Pre = (props: ComponentProps<'pre'>) => <pre tabIndex={0} {...props} />

export const lessonComponents: MDXComponents = { Services, Callout, Diagram, Zone, Row, Flow, Node, a: A, h2: H2, h3: H3, table: Table, pre: Pre }
