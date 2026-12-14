import { Link } from 'react-router'

// One entry per Explore tool (PLAN.md §6). Add each tool here as it lands.
const TOOLS = [
  {
    to: '/explore/sims',
    title: 'Concept simulators',
    text: 'Twelve hands-on models of the big design ideas: guardrails across accounts, edge protection, keys, decoupling under a flash sale, failure and DR, storage, databases and caching, streaming, VPC cost and purchasing.',
  },
  {
    to: '/explore/compare',
    title: 'Trade-off comparators',
    text: 'Side-by-side tables of the services the exam makes you choose between, from messaging and databases to hybrid links and keys. Tick the requirements a question states to see the simplest fit.',
  },
  {
    to: '/explore/builder',
    title: 'Architecture builder',
    text: 'Read a Brightwater brief, fill a board of subnets, Availability Zones and Regions with services, and check your design against each stated requirement, with an explanation of every pass and every miss.',
  },
  {
    to: '/explore/drills',
    title: 'Service drills',
    text: 'Quick rounds that match Brightwater requirements to AWS services, sorters for confusable pairs and exam scope, and requirement-cue drills that train you to find the phrase that decides a question.',
  },
  {
    to: '/services',
    title: 'Service catalog',
    text: 'Every in-scope AWS service and the features the exam guide names, with what each is for, what it is often confused with, and where it comes up in the lessons, drills and questions.',
  },
  {
    to: '/explore/walkthroughs',
    title: 'Console walkthroughs',
    text: 'Optional step-by-step checklists for building small versions of the lesson designs in your own AWS account, each with its cost, a way to keep it cheap and a full teardown.',
  },
]

export default function ExplorePage() {
  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-bold">Explore</h1>
      <p className="text-slate-600">
        Tools that make the design trade-offs stick: simulators to try designs and break them, comparators to weigh the options side by side, an
        architecture builder to put whole designs together against a brief, drills for picking the right service and reading the requirement that
        decides it, a catalog of every service the exam covers, and optional console walkthroughs. Only the walkthroughs need an AWS account.
      </p>
      <ul className="grid gap-4 sm:grid-cols-2">
        {TOOLS.map((t) => (
          <li key={t.to} className="rounded-lg border border-slate-200 bg-white p-4">
            <h2 className="font-semibold">
              <Link to={t.to} className="text-brand-dark underline-offset-2 hover:underline">
                {t.title}
              </Link>
            </h2>
            <p className="mt-1 text-sm text-slate-600">{t.text}</p>
          </li>
        ))}
      </ul>
    </div>
  )
}
