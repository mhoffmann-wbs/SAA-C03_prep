# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project status

Phases 0 and 1 are done: tooling, Pages deploy, theme, the blueprint, the service catalog, the item schema, the quality checks, the content tests and scripts, practice, the question bank browser, the mock exam, the progress store and page, and six seed items. Lessons (phase 2) are next. **`PLAN.md` is the build plan and sets the order of work.** It records the decisions made, the exam facts, the blueprint → content map, the item kinds, the Explore pillar and the phases. As each part gets built, describe it here (commands, file layout, gotchas), and mark its phase done in `PLAN.md` §8 with the date.

## Purpose

**SAA-C03_prep** is a self-study web app for the **AWS Certified Solutions Architect – Associate (SAA-C03)** exam, written in English for learners at Cloud Practitioner level who have little hands-on architecture experience. It has three pillars:
- **Learn**: one lesson per task statement (14), plus a cheat sheet and an exam-day guide.
- **Check**: practice, the question bank (about 1,000 items), a mock exam of 65 items in 130 minutes (all scored, pass at 720), and flashcards.
- **Explore**: concept simulators, trade-off comparators, an architecture builder, service drills (including a requirement-cue drill), a service catalog browser and optional console walkthroughs.

Every scenario uses one invented company, **Brightwater Outfitters**, an online outdoor-gear retailer with flash-sale traffic spikes, card payments, warehouses and a data lake. It is moving to a multi-account, multi-AZ design with DR. The recurring people are Noor Haddad (CTO), Jonas Feld (platform and SRE lead), Aiko Tanaka (security lead), Rafael Ortiz (data engineering lead) and Bea Kowalski (FinOps analyst). The learner plays the new solutions architect. Avoid gendered pronouns for the characters.

## Sister apps: port, don't rewrite

This app joins a family that shares one structure, stack and set of conventions:
- `../CLF-C02` (repo and Pages path `CLF-C02_prep`) is **the template**: the newest sibling and the closest one (an AWS exam with a service catalog). Copy its tooling, quiz engine (`src/quiz/`), progress store, pages, drills, flashcards, sims registry, service catalog browser, walkthroughs, guides and content scripts, then adapt them. Its `CLAUDE.md` describes each piece and its gotchas. Read it before porting a module.
- `../AIF-C01` is the original template that CLF-C02 was ported from. `../DP-900_prep` and `../LE-010_prep` follow the same conventions.

When a convention here is unclear, follow what CLF-C02 does. Don't mention the sibling apps in user-facing content.

## Authoritative sources

- Exam guide v1.1 (2026-10-29): https://docs.aws.amazon.com/aws-certification/latest/solutions-architect-associate-03/solutions-architect-associate-03.html, plus its domain, service-list and revisions subpages (listed in `PLAN.md`). It is the single source of truth for domains, weights, tasks, bullets and the in/out-of-scope service lists. When it changes, update `blueprint.ts` and `services.ts` first; the content tests then show what has to follow. Check the revisions page and the guide index (for an SAA-C04 announcement) before each content phase. If a guide page renders empty to a fetcher, use its `.md` twin.
- Certification page: https://aws.amazon.com/certification/certified-solutions-architect-associate/ (65 questions, 130 minutes, 150 USD, languages, validity).
- The footer and README say "Not affiliated with or endorsed by Amazon Web Services."

## Architecture

Each part below was ported from CLF-C02; only the SAA differences are spelled out here. CLF-C02's `CLAUDE.md` has the details.

- **Stack**: Vite 8, React 19, TypeScript 7, Tailwind v4, React Router 8 (imported from `react-router`), Zod 4, MDX (wired up for phase 2), Vitest 5 with RTL, and oxlint. A static SPA.
- **Deploy**: `.github/workflows/deploy.yml` lints, tests, builds with `BASE_PATH=/SAA-C03_prep/`, copies `index.html` to `404.html` for deep links, and publishes to GitHub Pages on every push to `main` (the repo's Pages source must be "GitHub Actions"). The router takes `basename={import.meta.env.BASE_URL}`.
- **Pages** are lazy-loaded in `src/app/routes.tsx`; keep content imports out of `routes.tsx`, `Layout.tsx` and `main.tsx`. Routed so far: home, `/practice`, `/questions`, `/questions/:itemId`, `/mock`, `/progress`. `NAV_GROUPS` in `Layout.tsx` has only the Quiz group (practice, questions, mock) plus Progress; add Learn and Explore groups as their pages land. Every page needs an `h1`.
- **Theme**: tokens in `src/index.css` via `@theme`: plum `brand` `#7b2d5f`, `brand-dark` `#5a1f45`, amber `accent` `#f2b134`, plum-tinted `page` and `header`. Dark mode remaps the tokens and the slate scale once (`brand` `#a3508a`, `brand-dark` `#eeb3d9`), so components don't use `dark:` variants.
- **`src/content/blueprint.ts`**: the verbatim domains (30/26/24/20), 14 tasks and 189 objectives from guide v1.1 (ids `<taskId>.<n>`, knowledge bullets first, each with `kind`); `GUIDE`, `EXAM_FORMAT` (65 items, 130 minutes, pass 720), `MOCK`, `TECHNOLOGIES_AND_CONCEPTS`; `allocateItems()` (mock: 19 · 17 · 16 · 13), `questionTarget()` (1,000 split by domain weight, then by objective count), `MIN_ITEMS_PER_OBJECTIVE` (3) and `estimateScaledScore()`. The bullets were generated from the guide's `.md` domain pages; regenerate rather than hand-edit if the guide changes.
- **`src/content/services.ts`**: the 118 in-scope services under the guide's 16 categories, named as the guide names them (short names: "Amazon SNS", "AWS DMS", "IAM"); Redshift has `alsoIn: ['Database']`. Plus `kind: 'feature'` entries the bullets name (ALB/NLB/GWLB under `elb`, VPC parts, SCPs, permissions boundaries, STS, EBS volume types, RDS Multi-AZ, read replicas, RDS Proxy, DynamoDB capacity modes, Parameter Store, purchasing options…), the Well-Architected Framework as a `resource`, and the 35 out-of-scope services plus "All Internet of Things services". `IN_SCOPE_SERVICES` holds only the guide's services. `note` records renames, closures and ends of support (see `PLAN.md` §8, phase 0). `CONFUSABLE_GROUPS` generates `confusedWith`.
- **`src/content/schema.ts`**, **`quality.ts`**: as in CLF; the id patterns accept task ids `1.1`–`4.5`, and the bank test checks each id against the blueprint's 14 tasks.
- **Questions**: `src/content/questions/<taskId>.json`, loaded by `import.meta.glob` in `bank.ts`. The six seed items (`1.1-001` single, `1.3-001` order, `2.2-001` multi, `4.1-001` match, `4.2-001` case, `4.4-001` single) are answered by option text in `pages.test.tsx`, so keep those texts or update the tests. `bank.test.ts` skips its full-mock test until the bank holds half of `BANK_TARGET`.
- **Quiz engine** (`src/quiz/`) and **quiz pages**: ported unchanged; the mock samples 19 · 17 · 16 · 13 and `scoreMock` passes at 720.
- **Progress** (`src/progress/store.ts`, key `saac03:progress`, version 1, export `app: 'saa-c03-prep'`): CLF's full shape (items, mocks, lessons, drills, flashcards, walkthroughs, toggles). `extendedInPractice` starts on and **`extendedInMock` starts off**. The phase 6 builder adds a field: bump `VERSION` then, unless no release has shipped.
- **Tests**: run in Node; component tests start with `// @vitest-environment jsdom`. `src/test/fixtures.ts` has one valid Brightwater item per kind. `src/pages/pages.test.tsx` renders the real routes and waits for each lazy page's `h1`.

## Rules that span the codebase

These carry over from CLF-C02. The SAA-specific parts are noted.

- **Content is data.** Lessons, guides, questions, flashcards, drills, comparators, builder scenarios, walkthroughs and the service catalog are files under `src/content/`, validated with Zod and rendered generically. Simulators and the builder have an interactive component, but their copy, parameters and rules are data, and a model test checks that the data agrees with the rule.
- **AWS facts are never written from memory.** SAA leans on quotas, limits and feature details that change often (Lambda limits, SQS/Kinesis limits, EBS types, S3 storage class minimums, Aurora and DynamoDB modes, NAT gateway types, Savings Plans types). Check them against AWS pages, cite the source, and run `npm run content:links`. Simulator prices are illustrative and labelled as such. Where AWS has changed a fact since older study material, questions must follow the lessons, not the folklore; record each such fact here when it is found.
- SAA questions are scenario + constraint + qualifier ("MOST cost-effective", "LEAST operational overhead"). The explanation names the deciding constraint first, then says why each distractor (a real design that works) misses it.
- Write every question for this app. Never reproduce live exam content (candidates are under NDA) or third-party dumps. Explanations never use option letters. Match pairs must not be swappable, and distractors are plausible, never jokes.
- The mock contains only multiple choice and multiple response by default (`extendedInMock` off), because the SAA-C03 guide lists only those kinds; ordering, matching and case study are practice extras.
- The app is static: no backend, no AWS calls, no credentials. Console walkthroughs are optional, run in the learner's own account, state their cost, prefer free or cheap equivalents (for example an S3 gateway endpoint instead of a NAT gateway), and end with teardown steps.
- `src/progress/store.ts` is the only module that touches `localStorage` (key `saac03:progress`). On an unknown version it discards stored data, so when the shape changes, bump `VERSION`, add a migration in `load()` and `importProgress()`, and keep the Zod `ProgressSchema` in step.
- Question, flashcard, drill card and walkthrough step ids are stored in progress: never renumber, reorder or reuse them.
- Router `Link`s only, never root-relative `<a href="/…">`: the app is served under `/SAA-C03_prep/`.

## Workflow

Build phases sequentially. Commit after each finished step once lint, typecheck and tests pass. Ask before fanning out parallel agents (for example for lesson, question or flashcard authoring).

## Commands

```bash
npm run dev               # Vite dev server
npm run build             # tsc -b + production build (BASE_PATH=/SAA-C03_prep/ for Pages)
npm run lint              # oxlint
npm run typecheck         # tsc -b
npm test                  # Vitest, run once; npm run test:watch for watch mode
npx vitest run src/content/schema.test.ts   # single file
npx vitest run -t "allocates"               # single test by name
npm run content:status    # items per task vs. target, thin objectives, untagged in-scope services, kind mix
npm run content:quality [-- <file.json> ...]  # anti-giveaway checks, whole bank or given files
npm run content:links     # fetch every cited URL (needs network; not part of npm test)
```

The scripts run TypeScript directly with Node, so imports in `scripts/` use `.ts` extensions. Vitest caches `import.meta.glob` results: if a new content file doesn't show up in tests, run `npx vitest --clearCache`.
