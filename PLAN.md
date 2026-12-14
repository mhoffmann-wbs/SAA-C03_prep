# Build Plan — SAA-C03_prep

An interactive self-study web app for the **AWS Certified Solutions Architect – Associate (SAA-C03)** exam.
The footer and README say: "Not affiliated with or endorsed by Amazon Web Services. AWS and AWS Certified are trademarks of Amazon.com, Inc. or its affiliates."

Authoritative sources (where they disagree with this plan, they win):
- Exam guide (v1.1, 2026-10-29): https://docs.aws.amazon.com/aws-certification/latest/solutions-architect-associate-03/solutions-architect-associate-03.html, with one subpage per domain (`solutions-architect-associate-03-domain1.html` … `-domain4.html`), the in-scope and out-of-scope service lists (`saa-03-in-scope-services.html`, `saa-03-out-of-scope-services.html`), the technologies and concepts page (`saa-technologies-concepts.html`), the service mentions page (`saa-service-mentions.html`) and the revision history (`saa-03-revisions.html`).
- Exam guides index: https://docs.aws.amazon.com/aws-certification/latest/examguides/aws-certification-exam-guides.html
- Certification page (duration, price, languages, official prep links): https://aws.amazon.com/certification/certified-solutions-architect-associate/
- Skill Builder exam prep plan: https://skillbuilder.aws/category/exam-prep/solutions-architect-associate-SAA-C03

AWS publishes guide updates "approximately one month before updates will be reflected on your exam". Recheck the revision history before every content phase, and check the guide index for an announced successor exam (none as of 2026-12-08). If a guide page renders empty to a fetcher, try its `.md` twin (the same URL ending in `.md`).

---

## 1. Decisions so far

| Topic | Decision |
|---|---|
| Name | **SAA-C03_prep**: `github.com/mhoffmann-wbs/SAA-C03_prep` → `https://mhoffmann-wbs.github.io/SAA-C03_prep/`. The local folder is `SAA-C03_prep`. |
| Template | `../CLF-C02` (repo `CLF-C02_prep`) is the template. It is the newest sibling, already ported from `../AIF-C01`, and has the same stack, structure, quiz engine, progress store, drills, flashcards, sims registry, service catalog browser, walkthroughs, guides and content scripts. **Port its code, then adapt it**; don't rewrite. |
| Audience | English-speaking learners at **CLF-C02 level**: they know the core services, IAM, the shared responsibility model and VPC basics, but have little or no hands-on architecture experience. The guide's target candidate has a year of hands-on design experience; the app makes up that gap by explaining every trade-off, not by assuming it. Lessons start from the CLF baseline and don't re-teach it beyond a one-line reminder. |
| Theme | One invented company, **Brightwater Outfitters**, an online outdoor-gear retailer selling in North America, Europe and Asia-Pacific. It runs flash sales with traffic spikes, has a mobile app, card payments (PCI scope), warehouses that send stock events, a product-image and video catalogue, a recommendations model and a growing data lake. It is moving from a single-Region, single-AZ setup to a multi-account, multi-AZ design with a disaster-recovery plan. Every person, product, figure and hostname is invented (`brightwater.example`, documentation IP ranges). |
| Characters | **Noor Haddad**, CTO (business requirements, RTO/RPO, budget sign-off); **Jonas Feld**, platform and SRE lead (compute, networking, scaling, DR); **Aiko Tanaka**, security lead (accounts, IAM, encryption, compliance); **Rafael Ortiz**, data engineering lead (ingestion, streaming, analytics, databases); **Bea Kowalski**, FinOps analyst (cost optimization). The learner plays the newly hired solutions architect. Refer to the characters by name or role and avoid gendered pronouns. Questions stay standalone and readable without them. |
| Pillars | **Learn** (lessons, guides), **Check** (practice, question bank, mock exam, flashcards) and **Explore** (concept simulators, trade-off comparators, an architecture builder, service drills with a new requirement-cue drill, the service catalog browser and optional console walkthroughs; see §6). |
| Granularity | One lesson per **task statement** (14). Questions carry a task id and the objective bullet(s) they test, so coverage is checked per bullet. |
| Item kinds | All five ported kinds. Multiple choice and multiple response are the core (~85%); ordering, matching and case study (~15%) are practice-only extras behind learner toggles (§4). |
| Bank size | About **1,000 items** (§4). |
| Mock exam | Sampled fresh each time: 65 items in 130 minutes, **all scored** (the real exam has 50 scored and 15 unscored). The report shows a scaled-score estimate against 720. |
| Stack | As in CLF-C02: Vite + React + TypeScript + Tailwind v4 + React Router + Zod + MDX + Vitest/RTL + oxlint. A static SPA with no backend: progress lives in `localStorage` and can be exported and imported. |
| AWS account | Never needed. The console walkthroughs are optional and never count toward readiness. The app never calls AWS and never stores credentials. |
| Workflow | Build sequentially, phase by phase. Commit after each finished green step. Ask before fanning out parallel agents (for example for question authoring). |

## 2. Exam facts the app must mirror

| Fact | Value | App consequence |
|---|---|---|
| Items | 65 (50 scored + 15 unscored, not identified) | The mock has 65 items, all scored, allocated by domain weight: **19 · 17 · 16 · 13** (largest remainder over 30/26/24/20%). |
| Time | 130 min | A countdown, flag for review and a review screen. The exam-day guide covers pacing (about 2 minutes per item, and SAA stems are long). |
| Score | Scaled 100–1,000, pass at **720**, compensatory (no per-section pass) | The scaled score is a linear estimate from percent correct, always labelled "estimate". The report shows pass/fail plus percent per domain and per task. |
| Guessing | Unanswered counts as wrong; no penalty for guessing | The mock warns about unanswered items on the review screen. |
| Item kinds (guide v1.1) | Multiple choice (1 of 4), multiple response (2+ of 5+) | The core of the bank and the only kinds in the mock by default. |
| Extended kinds | Ordering, matching and case study are **not** in the SAA-C03 guide or on its certification page | Built (ported) as practice extras. `extendedInPractice` is on by default and `extendedInMock` is **off** by default (CLF has both on), so the default mock mirrors the real format. |
| Price, delivery, validity | 150 USD; Pearson VUE test centre or online proctored; valid 3 years; recertify by passing the current SAA exam or SAP | Exam-day guide, with the source link. The Italian-language exam is retired after 2026-12-31. The exam uses short names for some services (listed under the in-exam Help button); the exam-day guide mentions it. |

## 3. Blueprint → content map

`blueprint.ts` holds the domains, tasks and bullets **verbatim** from guide v1.1, generated by script from the guide's `.md` pages. Task ids follow the guide (`"2.1"`). Objective ids are `<taskId>.<n>`, numbered through the "Knowledge of" and then the "Skills in" bullets, and each objective records `kind: 'knowledge' | 'skill'`.

| Domain | Weight | Mock items | Tasks (K + S bullets) |
|---|---|---|---|
| 1 Design Secure Architectures | 30% | 19 | 1.1 secure access to AWS resources (5 + 6) · 1.2 secure workloads and applications (6 + 4) · 1.3 data security controls (4 + 7) |
| 2 Design Resilient Architectures | 26% | 17 | 2.1 scalable and loosely coupled architectures (16 + 7) · 2.2 highly available and/or fault-tolerant architectures (12 + 8) |
| 3 Design High-Performing Architectures | 24% | 16 | 3.1 storage (3 + 2) · 3.2 elastic compute (6 + 4) · 3.3 databases (8 + 5) · 3.4 network architectures (4 + 4) · 3.5 data ingestion and transformation (7 + 7) |
| 4 Design Cost-Optimized Architectures | 20% | 13 | 4.1 storage (11 + 10) · 4.2 compute (9 + 6) · 4.3 databases (9 + 5) · 4.4 network architectures (7 + 7) |

Totals: 4 domains, 14 tasks, 189 bullets (107 knowledge, 82 skill). Tasks 2.1 (23 bullets) and 4.1 (21) are large. Their lessons will be long, so they get a table of contents (see §5).

The blueprint also holds:
- **The service catalog** (`services.ts`): the 118 unique in-scope services in 16 categories (Amazon Redshift is listed under both Analytics and Database; it gets one entry with both categories) and the 35 named out-of-scope services (plus "IoT: all services"). Each entry has a one-line "what it is for", a docs link and `confusedWith` ids. Features the bullets name but the service list doesn't get `kind: 'feature'` with `featureOf`. Examples: SCPs, permission boundaries, security groups and NACLs, NAT gateways and instances, VPC endpoints (gateway and interface), Transit Gateway attachments, ALB/NLB/GWLB, S3 storage classes and Lifecycle, EBS volume types, RDS Multi-AZ, read replicas and RDS Proxy, Aurora Global Database and Serverless, DynamoDB capacity modes and DAX, Lambda memory and concurrency, the EC2 purchasing options, and placement groups. They stay out of `IN_SCOPE_SERVICES`, so the in/out-of-scope sorter stays faithful to the guide. Revisions: Elastic Transcoder was removed from in-scope; DeepComposer, DevOps Guru, Elastic Inference, Managed Blockchain and Sumerian were removed from out-of-scope.
- **`TECHNOLOGIES_AND_CONCEPTS`** and the service mentions page, both fetched in phase 0.
- **Renamed or closed services**: carry over the `note`s from CLF-C02's catalog for services on both lists, and check every SAA-only service's product page in phase 0.

Facts that change fast and must be checked against AWS pages, never written from memory: service quotas and limits (Lambda timeout and memory, SQS message size and retention, Kinesis shard throughput, EBS volume limits, S3 request rates), the storage class names and minimum durations, the Savings Plans types and the Reserved Instance rules, NAT gateway pricing behaviour (including regional NAT gateways), data transfer pricing rules, Aurora and RDS feature availability (I/O-Optimized, Serverless v2, Limitless), DynamoDB capacity and pricing modes, the Global Accelerator vs. CloudFront feature split, and KMS key types and rotation rules.

## 4. Question bank

**Targets.** 1,000 items, split by domain weight (300 · 260 · 240 · 200) and then by each task's bullet count (largest remainder; `questionTarget()` is authoritative and breaks ties):

| Task | 1.1 | 1.2 | 1.3 | 2.1 | 2.2 | 3.1 | 3.2 | 3.3 | 3.4 | 3.5 | 4.1 | 4.2 | 4.3 | 4.4 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Items | 103 | 94 | 103 | 139 | 121 | 24 | 48 | 63 | 38 | 67 | 65 | 47 | 44 | 44 |

That gives about 9.4 items per bullet in domain 1, 6 in domain 2, 4.8 in domain 3 and 3.1 in domain 4, because domain 4 has many bullets for its weight. The floor is **at least 3 items per bullet**, and **every in-scope service appears in at least one item** (`services[]`). `npm run content:status` shows progress against the targets and lists uncovered services; tests don't enforce the targets.

**Kind mix** (bank-wide): about 85% `single` and `multi`, roughly 2 single for every multi. About 15% extended kinds: around 45 `order`, 65 `match` and 15 `case` sets of 3–4 sub-items. Case sets suit SAA well: one Brightwater scenario with a security, a resilience, a performance and a cost question.

**Item kinds.** The Zod discriminated union on `kind`, ported unchanged. Every item has `id` (`<taskId>-NNN`), `taskId`, `objectives[]`, optional `services[]`, `sourceLinks[]`, `stem` and `explanation`.

| `kind` | Interaction | Grading |
|---|---|---|
| `single` | Pick 1 of 4. | exact |
| `multi` | Pick N of 5+. The stem says "(Select TWO.)" or "(Select THREE.)". | all-or-nothing |
| `order` | Arrange 3–5 steps (for example a DR failover runbook, an S3 lifecycle, encrypting an existing unencrypted RDS database, migrating to a multi-account landing zone). Drag, or ↑/↓ buttons. | exact sequence |
| `match` | Match 3–5 prompts to responses from a list that may contain extras (for example requirement → DR strategy, workload → EBS volume type, traffic → load balancer). Dropdowns. | all pairs correct |
| `case` | A shared Brightwater scenario with 2–4 sub-items, each `single` or `multi`. | each sub-item scored separately |

**Authoring rules** (tests enforce the ones marked ✓):
- Stems use the exam's style: a scenario, one or two hard constraints, and a qualifier such as "MOST cost-effectively", "with the LEAST operational overhead", "MOST highly available" or "with the LOWEST latency". Every stem states the constraint that decides it, and the explanation names that constraint first. One defensible answer; distractors are real AWS designs that work but miss a stated constraint (more overhead, more cost, a single point of failure, the wrong layer), never jokes.
- SAA stems are longer than CLF's (often 60–120 words), but every sentence must matter. No filler sentences that exist only to pad the stem.
- ✓ For `single` items, no key letter is used more than 40% of the time; the key is the longest option at most 40% and at least 15% of the time (SAA options are whole designs, so long keys are a real risk); there are no duplicate stems; and explanations never mention option letters.
- ✓ `multi`: `correct.length === select`, at least 5 options. `match`: every prompt has exactly one response. `order`: no duplicate steps.
- ✓ Every `objectives[]` id exists and belongs to the item's `taskId`; every `services[]` id is in the catalog.
- Explanations say why the key fits the stated constraint, then why each distractor misses it, without option letters.
- Every item is written for this app. Never reproduce live exam content (candidates are under NDA) or third-party dumps.
- Any item that states a quota, price, limit or feature detail cites a source in `sourceLinks`.

## 5. Learn: lessons

There are 14 MDX lessons, one per task, at `lessons/<taskId>.mdx`, with the CLF section order:
1. `## Big idea`: what the task is really about, in plain language, starting from what a CLF-level learner already knows.
2. `## Key concepts`: at least one `###` per objective bullet (a knowledge bullet and its matching skill bullet may share a heading), with comparison tables and the deciding constraint for each choice. For example: EBS gp3 vs. io2 vs. st1 vs. sc1, SQS standard vs. FIFO, the four DR strategies by RTO/RPO and cost, ALB vs. NLB vs. GWLB, and gateway vs. interface endpoints.
3. `## At Brightwater`: the task applied to the running company and its people, usually as a before/after architecture.
4. `## AWS services`: service cards from `meta.services`.
5. `## Exam traps`: confusable pairs and qualifier traps. Examples: SQS vs. SNS vs. EventBridge vs. Kinesis; CloudFront vs. Global Accelerator; RDS Multi-AZ vs. read replicas; Aurora Global Database vs. cross-Region read replicas; KMS vs. CloudHSM; Secrets Manager vs. Parameter Store; Storage Gateway vs. DataSync vs. Transfer Family vs. Snow; NAT gateway vs. VPC endpoints for S3 traffic; SCPs vs. IAM policies vs. permission boundaries; Shield vs. WAF vs. Firewall Manager.

Lessons will run about 3,000–6,000 words each (about 65,000 in all). Lessons for tasks with many bullets (2.1, 2.2, 4.1) get an on-page table of contents generated from their `###` headings. Each lesson may include one or two **inline SVG architecture diagrams** as MDX components (light and dark safe, with alt text). Links to matching simulators, comparators, builder scenarios, drills, flashcards and walkthroughs are generated from their data, not written into the MDX. `meta`: `taskId`, `updated`, `tldr`, `objectivesCovered` (a test checks every bullet is covered), `services`, `links`.

Domain 4 overlaps domains 1–3 by service (storage, compute, databases and networks again, now for cost). Lessons 4.x link back to the matching 3.x lesson instead of repeating it, and focus on the cost lever.

## 6. Explore

### 6a. Concept simulators (`/explore/sims/:simId`)
These use the ported registry: copy and parameters are data, and each interactive part is a component folder. Each sim ends with 2–3 "now you try" bank questions. Prices and rates are **illustrative and labelled as such**, with a link to the AWS pricing page. Only the rules (for example "Spot can be interrupted with a two-minute notice" or "gateway endpoints for S3 have no hourly charge") are AWS facts, and those are cited.

| Sim | What the learner does | Tasks |
|---|---|---|
| Multi-account guardrails | Builds an OU tree, attaches SCPs, then evaluates requests against SCP, permission boundary, identity and resource policies (explicit deny wins; SCPs never grant). | 1.1 |
| Edge protection | Routes attacks (SQL injection, layer 7 floods, volumetric DDoS, bad bots, leaked origin) to WAF, Shield Standard/Advanced, CloudFront with origin access control, or security groups. | 1.2 |
| Encryption and keys | Walks envelope encryption with KMS, then picks the key type (AWS owned, AWS managed, customer managed, CloudHSM) for given control and audit needs. | 1.3 |
| Decoupling under load | Sends a flash-sale spike through a direct call vs. an SQS buffer with consumers and auto scaling; shows dropped orders, queue depth, the dead-letter queue and visibility timeouts. | 2.1, 3.2 |
| Failure map | Places the shop in one AZ, multi-AZ or multi-Region, then breaks an instance, an AZ or a Region and sees what stays up (ALB health checks, RDS Multi-AZ failover, Route 53 failover). | 2.2 |
| DR strategy picker | Sets RTO, RPO and budget, then compares backup and restore, pilot light, warm standby and active-active on recovery time, data loss and illustrative monthly cost. | 2.2, 4.3 |
| Storage chooser | Picks S3, EBS (volume types), EFS or FSx flavours, or instance store for workloads by access pattern, IOPS, throughput, sharing and protocol. | 3.1, 4.1 |
| Database and caching | Chooses an engine (RDS, Aurora, DynamoDB, ElastiCache, Redshift, and others) per access pattern, then adds read replicas or a cache and watches the read latency and hit rate change. | 3.3, 4.3 |
| Streaming ingestion | Sizes a Kinesis stream for an event rate (illustrative shard maths), then routes to Firehose, Lambda or Managed Flink and an S3 data lake with Glue and Athena. | 3.5 |
| VPC and network cost | Builds subnets across AZs and picks NAT gateways (one shared vs. one per AZ), gateway or interface endpoints, and Transit Gateway vs. peering; sees availability and illustrative transfer costs together. | 3.4, 4.4 |
| Compute purchasing | Places workloads on On-Demand, Savings Plans, Reserved Instances, Spot, or Lambda/Fargate; includes rightsizing and Graviton choices. | 4.2 |
| S3 lifecycle and transfer | Builds a lifecycle rule along a timeline (storage class minimums, retrieval tiers), then picks the cheapest transfer path for a data size and deadline (DataSync, Snowball, Direct Connect, Transfer Acceleration). | 4.1 |

No live AWS calls: every output is computed from data in the app.

### 6b. Trade-off comparators (`/explore/compare/:id`, new)
These are side-by-side reference tables that the learner can filter by requirement. Each has a "pick for me" round that reuses the shared `Placement` control. Cells are data (`src/content/compare/<id>.json`), every row cites a source, and a model test checks that each placement card agrees with the comparator's `recommend()` rule.

1. Messaging: SQS (standard/FIFO), SNS, EventBridge, Kinesis Data Streams, Amazon MQ.
2. Relational and NoSQL databases: RDS, Aurora (provisioned/Serverless v2/Global), DynamoDB, DocumentDB, Neptune, Keyspaces, Redshift.
3. Storage: S3 classes, EBS types, EFS classes, FSx (Windows, Lustre, NetApp ONTAP, OpenZFS), instance store.
4. Load balancing and edge: ALB, NLB, GWLB, CloudFront, Global Accelerator, Route 53 routing policies.
5. Hybrid connectivity: Site-to-Site VPN, Client VPN, Direct Connect (with and without VPN), PrivateLink, Transit Gateway, VPC peering.
6. Compute: EC2, Auto Scaling, ECS/EKS on EC2 vs. Fargate, Lambda, Batch, Elastic Beanstalk, App Runner.
7. Disaster recovery: the four strategies plus AWS Backup, Elastic Disaster Recovery and Aurora Global Database.
8. Secrets and keys: KMS key types, CloudHSM, Secrets Manager, Parameter Store, ACM.

### 6c. Architecture builder (`/explore/builder/:scenarioId`, new)
The learner reads a Brightwater brief with 3–6 stated requirements (for example "survive the loss of one AZ", "no public IPs on app servers", "LEAST operational overhead" or "cut S3 transfer cost"). They then fill a fixed **slot board**: edge, public subnet, private subnet, data tier and async, across two AZs and optionally a second Region. Each slot is filled from a palette of catalog services and features. **Check** evaluates rule-based requirement checks and explains every pass and every miss.
- It is a slot board, not a free-form canvas, so it works with a keyboard and on a 360 px phone (choose a slot, then choose a service).
- Scenarios are data (`src/content/builder/<id>.json`): slots, palette, requirements, and each requirement's rule as a small declarative predicate (`slotHas`, `slotHasAnyOf`, `notIn`, `spansAZs`, `countAtMost`, and so on). One reference solution per scenario must pass every rule, and a test enforces that. Distractor-only boards must fail at least one rule.
- About 10 scenarios across the four domains, each linked from its lessons, ending with 2–3 bank items.
- Completed scenarios are stored in progress (a new `builder` field, so `VERSION` goes 1 → 2 with a migration, or it ships in version 1 if this phase lands before release).

### 6d. Service drills (`/explore/drills`)
- **Which service?**: ported. About 9 decks (one per main category group, about 160 cards) of scenario → pick from 4 catalog services; every in-scope service is the answer of at least one card.
- **Sorters**: ported. Examples are stateful vs. stateless (security groups vs. NACLs), synchronous vs. asynchronous, scale up vs. scale out, and the generated in/out-of-scope sorter.
- **Requirement cues** (new deck kind `cue`): the learner reads a short stem and first picks the phrase that decides it ("LEAST operational overhead", "within 15 minutes", "without managing servers"), then picks the design pattern it points to (managed or serverless, Multi-AZ, caching, Spot, a gateway endpoint…). It teaches learners to read the qualifier before the options. A cue card stores its stem, the deciding span, the pattern id and 3 distractor patterns; a test checks the span occurs in the stem.
- Per-deck best score and streak are kept in progress, and missed cards feed the weak-spot drill.

### 6e. Flashcards (`/flashcards`, in the Quiz nav)
Ported Leitner boxes 0–5 (0/1/3/7/16/35 days). About 650 written cards (at least 3 per bullet) plus service cards generated from the catalog. Learners can make and share their own decks; review state is never shared.

### 6f. Service catalog browser (`/services`, `/services/:serviceId`)
Ported from CLF-C02 unchanged, apart from the categories. It also links each entry to the comparators and builder scenarios that use it.

### 6g. Console walkthroughs (`/explore/walkthroughs/:id`, optional)
About 6 MDX checklists, each with `meta.steps`, an estimated cost, a "stay cheap" note and a mandatory `## Teardown`. They never count toward readiness. SAA walkthroughs cost more than CLF's: avoid NAT gateways, Multi-AZ databases and anything billed hourly where a cheaper equivalent shows the idea. Check the current Free Tier and account plan rules (Free vs. Paid plan; an Organization ends Free plan credits) before writing them.
1. A two-tier VPC across two AZs with public and private subnets, plus an S3 gateway endpoint instead of a NAT gateway.
2. A static site: S3 with Block Public Access on, CloudFront with origin access control, and an ACM certificate (optional).
3. An Auto Scaling group behind an ALB across two AZs; terminate an instance and watch it get replaced; then tear it down.
4. Decoupling: SQS → Lambda with a dead-letter queue; send a poison message.
5. Encryption: a customer managed KMS key, S3 SSE-KMS with a bucket key, and the KMS calls in CloudTrail.
6. Backup and DR: an AWS Backup plan for a DynamoDB table (or EBS volume), a restore, then cleanup.

## 7. Architecture

Ported from CLF-C02 (see its CLAUDE.md): Vite's `base` and the router's `basename` come from `BASE_PATH` (`/SAA-C03_prep/`), and the deploy copies `index.html` to `404.html`. App features: the versioned `localStorage` progress store with export/import (key `saac03:progress`, export `app: 'saa-c03-prep'`), readiness per task (coverage × accuracy), `masteryOf()`, practice by task, domain, weighted mix, least-mastered or weak spots, session review, the question bank browser, keyboard shortcuts, lazy pages, and print-ready guides (cheat sheet, exam-day guide). Tooling: content tests, `content:status`, `content:quality` and `content:links`. New colour tokens give the app its own look: **plum** `brand` (`#7b2d5f`, `brand-dark` `#5a1f45`) and an **amber** `accent` (`#f2b134`). The siblings already use blue, green, teal, steel blue and indigo, and red would compete with wrong-answer feedback. Keep the shared `chalk` and `code` tokens and the dark-mode remap; derive `page` and `header` from the plum; check WCAG AA contrast for white on `brand` and for the dark-mode `brand` and `brand-dark` in phase 0.

New modules: `src/compare/` (comparator page and model tests), `src/builder/` (slot board, rule engine and scenario tests) and the `cue` deck kind in `src/drills/`. Each follows the sims pattern: content is data, the interactive part is a component, and a model test checks that the data tells its story.

## 8. Phases

0. **Scaffold** (done 2026-12-08): port the tooling, deploy workflow, `Layout.tsx`, theme (new colour tokens) and non-affiliation footer from CLF-C02; `git init` and create the GitHub repo. Write `blueprint.ts` (generated verbatim from guide v1.1: 14 tasks, 189 bullets, knowledge/skill flag; mock 19 · 17 · 16 · 13; pass 720; 130 minutes), `services.ts` (118 in-scope, 35 out-of-scope, plus features with `confusedWith` and rename `note`s), the schema (task ids `1.1`–`4.4`), content tests and the three content scripts. Set the extended-kinds defaults (practice on, mock off). Confirm the format on the certification page.
   - The task bullets were generated by script from the guide's `.md` domain pages, so they are verbatim (the SAA guide's task titles have no closing period). The guide has no out-of-scope job-task list, so `OUT_OF_SCOPE_TASKS` was dropped. The mock allocation is 19 · 17 · 16 · 13; an earlier draft of this plan said 20 · 17 · 15 · 13, a rounding slip that the blueprint test caught.
   - The catalog names services as the guide does (short names such as "Amazon SNS", "AWS DMS", "IAM"). A script diff against the guide's service pages matches all 119 in-scope listings (Redshift has `alsoIn: ['Database']`) and the 35 out-of-scope services plus an "All Internet of Things services" entry. It adds 40 features (load balancer types, VPC parts, SCPs, permissions boundaries, STS, EBS volume types, RDS Multi-AZ, read replicas, RDS Proxy, DynamoDB capacity modes, Parameter Store…) and the Well-Architected Framework as a resource. All 170 URLs pass `content:links`.
   - Found while checking the AWS lifecycle tables (2026-12-08): Data Pipeline is closed to new customers (its page now points to Glue); AWS Proton reached end of support on 2026-10-07; Snowball Edge is closed to new customers and support for Snowball devices in commercial Regions ends on 2026-12-31 (the Full Shutdown table says 2025-11-12, which conflicts with the product page; the catalog cites the product page); the original vault-based Glacier service is closed to new customers (the S3 Glacier storage classes are unchanged); Aurora Serverless v1 reached end of life in 2025; VMware Cloud on AWS is sold by Broadcom; the Simple AD type of Directory Service is closed to new customers; Kinesis Data Firehose and Kinesis Data Analytics are now Amazon Data Firehose and Amazon Managed Service for Apache Flink. Application Migration Service (now AWS Transform MGN) is renamed, not closed. These are `note`s in the catalog.
   - Theme: plum `brand` `#7b2d5f` and amber `accent` `#f2b134`. White on `brand` is 8.3:1 in light mode and 4.85:1 on the dark-mode `brand` `#a3508a`.
1. **Quiz engine** (done 2026-12-08): port grading, practice, the question bank, the mock exam with the toggles, the scaled-score report (against 720), and the progress store and page. Seed items, at least one of each kind.
   - Built together with phase 0 from CLF-C02's current code, not its phase-1 snapshot, so it already has later fixes (`h1`s on running sessions, the `?service=` filter in the question bank). Routes and nav are trimmed to home, practice, questions, mock and progress.
   - Changed from CLF: `extendedInMock` starts off, the toggle copy says the exam uses only multiple choice and multiple response, the mock passes at 720 in 130 minutes, and the bank test that fills complete mocks is skipped until the bank holds half its target.
   - 6 seed items in 1.1, 1.3, 2.2, 4.1, 4.2 and 4.4, one of each kind plus a second single; the page tests answer them.
2. **Lessons** (done 2026-12-08): 14 lessons with diagrams. Every AWS fact is checked against AWS pages, and each lesson cites its sources.
   - About 77,000 words. Lesson 3.1 was written first as the model, with diagram components (nested zones, rows, flows and nodes in HTML, so they reflow on phones and follow dark mode) instead of hand-drawn SVG. The other 13 were drafted by five agents (domain 1, task 2.1, task 2.2, tasks 3.2–3.5, domain 4) from a shared brief, then reviewed: 43 "-ise" spellings normalized to the CLF-C02 convention, flagged facts spot-checked (Shield Response Team plan requirement, among others), and every lesson rendered in a test with exactly one diagram. All 508 cited links pass `content:links`.
   - 2.1 and 2.2 run to about 8,000 words each (23 and 20 objectives), over the plan's 6,000 upper bound; they have the "On this page" list, shown on every lesson with six or more headings.
   - Many facts differ from older study material (Lambda's 30-minute timeout, 1 MiB SQS messages, gp3 limits, KMS rotation, ACM certificate lifetimes, RCPs, regional NAT gateways, four Savings Plans types…); CLAUDE.md lists them, and questions and flashcards must follow them.
   - The catalog gained 11 features and one related service the lessons needed (see CLAUDE.md). The service catalog browser (phase 4) was ported now, because lesson service cards link to it.
3. **Question bank** (done 2026-12-09): 1,000 items at the §4 targets, every bullet at 3 or more, every in-scope service tagged; then a rationale polish pass.
   - 598 single, 263 multi, 47 order, 68 match and 24 case sets (14% extended). Single-select keys are A 166, B 164, C 163 and D 161; the key is the strictly longest option in under 40% of questions in every file.
   - Written by agents from a shared brief, at most two at a time (at the user's request), in nine batches: 1.1, 1.2, 1.3, 2.1, 2.2, 3.1 + 3.2 + 3.4, 3.3 + 3.5, 4.1 + 4.2 and 4.3 + 4.4. Each batch had its own list of must-tag services, so all 118 were covered. The last batch stopped at the organization's monthly spend limit one item short; the final 4.4 case study (load balancer consolidation, Route 53 alias records, Direct Connect) was written by hand.
   - Review: spot-checked items in every batch. Replaced weak distractors (2.1-053). Re-keyed items that hinged on a service's status (2.2-041 Proton, 1.3-070 Glacier Vault Lock). Verified flagged facts against AWS docs (SQS delay queues, Vault Lock's two-step locking, Route 53 alias query charges). Shortened seven 4.4 keys to bring that file's longest-key share under 40%.
   - **Snow Family policy** (decided with the user): teach the exam answer. Guide v1.1 still lists the Snow Family, so lessons 3.5 and 4.1 present its classic case (huge data, and a link that can't carry it in time), with the closure as a side note. 3.5-044 is now that classic item with Snowball as the key. Seven items that rejected Snowball on status alone now reject it on the scenario's facts, or were re-keyed.
   - Rationale polish pass (done 2026-12-14): the 178 option rationales under seven words (case-study parts included) were rewritten to state the deciding reason in the scenario's terms, for example "SCPs only set a ceiling and never grant permissions, so the cross-account read would still be denied." instead of "SCPs never grant permissions.", and recognition items now say what the named service does instead of only naming it. No option text, key or explanation changed, and no new facts were added beyond the item and its lesson.
4. **Explore I** (done 2026-12-14): ported drills and sorters, the new requirement-cue drill, flashcards, and the service catalog browser.
   - Code ported from CLF-C02, plus the `cue` deck kind (schema, round and two-step runner). The service catalog moved to a new Explore nav group, flashcards joined Quiz, and `/explore` is the hub.
   - Content: 10 "Which service?" decks (169 cards, every in-scope service an answer), 4 sorters (58 items), 4 cue decks (46 cards) and 715 flashcards (3–5 per objective). One model file of each kind was written by hand, then agents wrote the rest from a shared brief, at most two at a time, in four batches (drills, then flashcards by domain). Each batch was reviewed against the lessons before commit.
   - Review fixes: lesson 3.4 still said CloudFront IPs always change and that NAT gateways go one per zone; it now covers CloudFront Anycast static IPs and regional NAT gateways, with sources. Several cards were reworded where they went beyond the lessons (Parameter Store hierarchies, Redshift "needs a cluster") or were muddled.
5. **Explore II** (done 2026-12-14): the 12 concept simulators and the 8 trade-off comparators.
   - Sims: CLF's registry, page and controls, ported unchanged. `purchasing` was written by hand as the model; Sonnet agents wrote the other 11 two at a time from a shared brief (facts and URLs only from the lessons, numbers labelled illustrative, a model test that the data agrees with the rule, a jsdom interaction test), and each batch was reviewed against the lessons before commit.
   - Comparators: new and data-only. One generic rule (the first row, simplest or cheapest first, that meets every ticked requirement) serves all eight, so a comparator is one JSON file. `messaging` was written by hand; agents wrote the other seven. The test checks every card against the rule and that every row can be picked. Elastic Beanstalk and App Runner have no row, because no lesson teaches them.
   - Review fixes: lesson 2.1 said a Kinesis shard takes 10 MiB per second of writes; the quotas page says 1 MB or 1,000 records per second (10 MiB is the largest record). Lesson 2.1, the 3.4 exam-trap callout and flashcard 2.1-c77 still read "static IP" as Global Accelerator alone; they now say CloudFront can also give Anycast static IPs, so the protocol or the caching need decides it. Placeholder copy in `storage`, `databases` cells that talked about "the lessons", and an unreachable FSx for NetApp ONTAP row were fixed.
6. **Explore III** (done 2026-12-14): the architecture builder and 10 scenarios.
   - New and data-only: a scenario is one JSON file (brief, slots, palette, requirements with declarative rules, a reference board, traps), rendered by one page. Rules are `has`, `none`, `spansAZs` and `count` over a slot selector, combined with `all`, `any` and `not`. A `vpc` zone was added for VPC-wide parts (regional NAT gateways and gateway endpoints sit in no subnet), and optional `alternatives` record other passing boards.
   - The test is the story check: the reference and alternatives pass, each trap fails exactly the requirements it names, every requirement is missed by some trap, and a board of distractors alone fails. It caught a rule that rejected NAT instances under outbound access, where they work and only the overhead qualifier rules them out.
   - Progress went to version 2 (a `builder` field), because version 1 had already shipped; version 1 data migrates by filling it in.
   - Scenarios: `multi-az-storefront` (2.2, the hand-written model), `org-guardrails` (1.1), `edge-protection` (1.2), `payment-data-protection` (1.3), `flash-sale-orders` (2.1, 3.2), `pilot-light-dr` (2.2, the one board with a second Region), `fast-catalog` (3.1, 3.3), `clickstream-lake` (3.5), `network-cost` (3.4, 4.4) and `cost-compute-storage` (4.1, 4.2). Sonnet agents wrote nine, two at a time, from a shared brief, and each batch was reviewed against the lessons.
   - Review fixes: claims the lessons don't support were removed (a private ALB that CloudFront "can't reach", Redshift that "must load files first", EBS that "belongs to one instance"), pilot light no longer requires a pre-built load balancer in the recovery Region, and a NAT-instance trap that failed the wrong requirement was dropped.
7. **Walkthroughs and guides** (done 2026-12-14): six console walkthroughs, the cheat sheet, the exam-day guide (with a qualifier → pattern table for SAA stems), and a mobile (360 px) and accessibility pass.
   - Guides and walkthroughs (done 2026-12-14): ported CLF's guide and walkthrough pages, registries and tests. The cheat sheet condenses the lessons' exam traps into tables per domain; the exam-day guide adds the qualifier → pattern table and pacing for 2 minutes per question. The six walkthroughs follow §6g; each costs nothing to a few cents except `auto-scaling` (about 0.10–0.15 USD for an hour, for the ALB). Facts were checked against AWS pages on 2026-12-14 (see CLAUDE.md); where a page didn't settle a fact (the default Lambda timeout, Block Public Access with OAC), a second page was read rather than writing it from memory.
   - Mobile and accessibility pass (done 2026-12-14): a production build was checked with headless Chromium and axe-core (WCAG 2.1 A and AA) at 360 × 800 px, in light and dark mode: every route, every lesson, simulator, comparator, scenario, drill deck, walkthrough and guide, plus running practice, mock, flashcard review, answered practice, drill and cue-drill cards, a comparator with requirements ticked, an open builder slot and the open phone menu (about 200 states). No page was wider than the screen, and every state had one `h1`. Fixes:
     - Contrast: Tailwind's `slate-500` was 4.0–4.4:1 on the plum-tinted page, so light mode now overrides `slate-500`, `green-600` and `red-600`; text in `slate-400` became `slate-500`; dark-mode `red-600` was lightened; two `bg-brand-dark` buttons (pale pink in dark mode) became `bg-brand`; and a faded label in the guardrails sim lost its opacity.
     - Keyboard: scrollable lesson, guide and walkthrough tables and code blocks now take focus.
     - Builder slot buttons had an `aria-label` that didn't contain their visible text; the visible text (with a hidden ": ") is now the name.
