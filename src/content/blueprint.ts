// The SAA-C03 exam blueprint, verbatim from the exam guide v1.1 (2026-10-29).
// Single source of truth for domains, weights, tasks and objectives: mock-exam
// allocation, question targets and the content tests all derive from this file.
// When the guide changes, update this file first.

export const GUIDE = {
  version: '1.1',
  date: '2026-10-29',
  url: 'https://docs.aws.amazon.com/aws-certification/latest/solutions-architect-associate-03/solutions-architect-associate-03.html',
  pdfUrl: 'https://docs.aws.amazon.com/pdfs/aws-certification/latest/solutions-architect-associate-03/solutions-architect-associate-03.pdf',
  revisionsUrl: 'https://docs.aws.amazon.com/aws-certification/latest/solutions-architect-associate-03/saa-03-revisions.html',
  certificationUrl: 'https://aws.amazon.com/certification/certified-solutions-architect-associate/',
}

/** Format of the real exam (guide, plus duration from the certification page). */
export const EXAM_FORMAT = {
  items: 65,
  scoredItems: 50,
  unscoredItems: 15,
  minutes: 130,
  scaleMin: 100,
  scaleMax: 1000,
  passScore: 720,
}

/** The app's mock exam: real length and time, but every item is scored. */
export const MOCK = { items: EXAM_FORMAT.items, minutes: EXAM_FORMAT.minutes }

/** Bank-wide question target (PLAN.md §4). */
export const BANK_TARGET = 1000

/**
 * Every objective needs at least this many items. Domain 4 has 64 bullets for
 * its 20% weight, so its tasks only reach about 3.1 items per bullet.
 */
export const MIN_ITEMS_PER_OBJECTIVE = 3

export interface Domain {
  id: string
  title: string
  /** Percent of scored content. */
  weight: number
}

export interface Objective {
  /** `${taskId}.${n}`, numbered through the task's 'Knowledge of' then 'Skills in' bullets, e.g. '2.3.7'. */
  id: string
  /** Which of the guide's two bullet lists the objective comes from. */
  kind: 'knowledge' | 'skill'
  text: string
}

export interface Task {
  /** As in the guide, e.g. '3.2'. */
  id: string
  domainId: string
  title: string
  objectives: Objective[]
}

export const DOMAINS: Domain[] = [
  { id: '1', title: 'Design Secure Architectures', weight: 30 },
  { id: '2', title: 'Design Resilient Architectures', weight: 26 },
  { id: '3', title: 'Design High-Performing Architectures', weight: 24 },
  { id: '4', title: 'Design Cost-Optimized Architectures', weight: 20 },
]

const task = (id: string, title: string, knowledge: string[], skills: string[]): Task => ({
  id,
  domainId: id.split('.')[0]!,
  title,
  objectives: [
    ...knowledge.map((text) => ({ kind: 'knowledge' as const, text })),
    ...skills.map((text) => ({ kind: 'skill' as const, text })),
  ].map((o, i) => ({ id: `${id}.${i + 1}`, ...o })),
})

export const TASKS: Task[] = [
  task('1.1', 'Design secure access to AWS resources', [
    'Access controls and management across multiple accounts',
    'AWS federated access and identity services (for example, IAM, AWS IAM Identity Center)',
    'AWS global infrastructure (for example, Availability Zones, AWS Regions)',
    'AWS security best practices (for example, the principle of least privilege)',
    'The AWS shared responsibility model',
  ], [
    'Applying AWS security best practices to IAM users and root users (for example, multi-factor authentication [MFA])',
    'Designing a flexible authorization model that includes IAM users, groups, roles, and policies',
    'Designing a role-based access control strategy (for example, AWS STS, role switching, cross-account access)',
    'Designing a security strategy for multiple AWS accounts (for example, AWS Control Tower, service control policies [SCPs])',
    'Determining the appropriate use of resource policies for AWS services',
    'Determining when to federate a directory service with IAM roles',
  ]),
  task('1.2', 'Design secure workloads and applications', [
    'Application configuration and credentials security',
    'AWS service endpoints',
    'Control ports, protocols, and network traffic on AWS',
    'Secure application access',
    'Security services with appropriate use cases (for example, Amazon Cognito, Amazon GuardDuty, Amazon Macie)',
    'Threat vectors external to AWS (for example, DDoS, SQL injection)',
  ], [
    'Designing VPC architectures with security components (for example, security groups, route tables, network ACLs, NAT gateways)',
    'Determining network segmentation strategies (for example, using public subnets and private subnets)',
    'Integrating AWS services to secure applications (for example, AWS Shield, AWS WAF, IAM Identity Center, AWS Secrets Manager)',
    'Securing external network connections to and from the AWS Cloud (for example, VPN, AWS Direct Connect)',
  ]),
  task('1.3', 'Determine appropriate data security controls', [
    'Data access and governance',
    'Data recovery',
    'Data retention and classification',
    'Encryption and appropriate key management',
  ], [
    'Aligning AWS technologies to meet compliance requirements',
    'Encrypting data at rest (for example, AWS KMS)',
    'Encrypting data in transit (for example, AWS Certificate Manager [ACM] using TLS)',
    'Implementing access policies for encryption keys',
    'Implementing data backups and replications',
    'Implementing policies for data access, lifecycle, and protection',
    'Rotating encryption keys and renewing certificates',
  ]),
  task('2.1', 'Design scalable and loosely coupled architectures', [
    'API creation and management (for example, Amazon API Gateway, REST API)',
    'AWS managed services with appropriate use cases (for example, AWS Transfer Family, Amazon SQS, AWS Secrets Manager)',
    'Caching strategies',
    'Design principles for microservices (for example, stateless workloads compared with stateful workloads)',
    'Event-driven architectures',
    'Horizontal scaling and vertical scaling',
    'How to appropriately use edge accelerators (for example, content delivery network [CDN])',
    'How to migrate applications into containers',
    'Load balancing concepts (for example, Application Load Balancer [ALB])',
    'Multi-tier architectures',
    'Queuing and messaging concepts (for example, publish/subscribe)',
    'Serverless technologies and patterns (for example, AWS Fargate, AWS Lambda)',
    'Storage types with associated characteristics (for example, object, file, block)',
    'The orchestration of containers (for example, Amazon ECS, Amazon EKS)',
    'When to use read replicas',
    'Workflow orchestration (for example, AWS Step Functions)',
  ], [
    'Designing event-driven, microservice, and/or multi-tier architectures based on requirements',
    'Determining scaling strategies for components used in an architecture design',
    'Determining the AWS services required to achieve loose coupling based on requirements',
    'Determining when to use containers',
    'Determining when to use serverless technologies and patterns',
    'Recommending appropriate compute, storage, networking, and database technologies based on requirements',
    'Using purpose-built AWS services for workloads',
  ]),
  task('2.2', 'Design highly available and/or fault-tolerant architectures', [
    'AWS global infrastructure (for example, Availability Zones, AWS Regions, Amazon Route 53)',
    'AWS managed services with appropriate use cases (for example, Amazon Comprehend, Amazon Polly)',
    'Basic networking concepts (for example, route tables)',
    'Disaster recovery (DR) strategies (for example, backup and restore, pilot light, warm standby, active-active failover, recovery point objective [RPO], recovery time objective [RTO])',
    'Distributed design patterns',
    'Failover strategies',
    'Immutable infrastructure',
    'Load balancing concepts (for example, ALB)',
    'Proxy concepts (for example, Amazon RDS Proxy)',
    'Service quotas and throttling (for example, how to configure the service quotas for a workload in a standby environment)',
    'Storage options and characteristics (for example, durability, replication)',
    'Workload visibility (for example, AWS X-Ray)',
  ], [
    'Determining automation strategies to ensure infrastructure integrity',
    'Determining the AWS services required to provide a highly available and/or fault-tolerant architecture across AWS Regions or Availability Zones',
    'Identifying metrics based on business requirements to deliver a highly available solution',
    'Implementing designs to mitigate single points of failure',
    'Implementing strategies to ensure the durability and availability of data (for example, backups)',
    'Selecting an appropriate DR strategy to meet business requirements',
    'Using AWS services that improve the reliability of legacy applications and applications not built for the cloud (for example, when application changes are not possible)',
    'Using purpose-built AWS services for workloads',
  ]),
  task('3.1', 'Determine high-performing and/or scalable storage solutions', [
    'Hybrid storage solutions to meet business requirements',
    'Storage services with appropriate use cases (for example, Amazon S3, Amazon EFS, Amazon EBS)',
    'Storage types with associated characteristics (for example, object, file, block)',
  ], [
    'Determining storage services and configurations that meet performance demands',
    'Determining storage services that can scale to accommodate future needs',
  ]),
  task('3.2', 'Design high-performing and elastic compute solutions', [
    'AWS compute services with appropriate use cases (for example, AWS Batch, Amazon EMR, AWS Fargate)',
    'Distributed computing concepts supported by AWS global infrastructure and edge services',
    'Queuing and messaging concepts (for example, publish/subscribe)',
    'Scalability capabilities with appropriate use cases (for example, Amazon EC2 Auto Scaling, AWS Auto Scaling)',
    'Serverless technologies and patterns (for example, AWS Lambda, Fargate)',
    'The orchestration of containers (for example, Amazon ECS, Amazon EKS)',
  ], [
    'Decoupling workloads so that components can scale independently',
    'Identifying metrics and conditions to perform scaling actions',
    'Selecting the appropriate compute options and features (for example, EC2 instance types) to meet business requirements',
    'Selecting the appropriate resource type and size (for example, the amount of Lambda memory) to meet business requirements',
  ]),
  task('3.3', 'Determine high-performing database solutions', [
    'AWS global infrastructure (for example, Availability Zones, AWS Regions)',
    'Caching strategies and services (for example, Amazon ElastiCache)',
    'Data access patterns (for example, read-intensive compared with write-intensive)',
    'Database capacity planning (for example, capacity units, instance types, Provisioned IOPS)',
    'Database connections and proxies',
    'Database engines with appropriate use cases (for example, heterogeneous migrations, homogeneous migrations)',
    'Database replication (for example, read replicas)',
    'Database types and services (for example, serverless, relational compared with non-relational, in-memory)',
  ], [
    'Configuring read replicas to meet business requirements',
    'Designing database architectures',
    'Determining an appropriate database engine (for example, MySQL compared with PostgreSQL)',
    'Determining an appropriate database type (for example, Amazon Aurora, Amazon DynamoDB)',
    'Integrating caching to meet business requirements',
  ]),
  task('3.4', 'Determine high-performing and/or scalable network architectures', [
    'Edge networking services with appropriate use cases (for example, Amazon CloudFront, AWS Global Accelerator)',
    'How to design network architecture (for example, subnet tiers, routing, IP addressing)',
    'Load balancing concepts (for example, Application Load Balancer [ALB])',
    'Network connection options (for example, AWS VPN, AWS Direct Connect, AWS PrivateLink)',
  ], [
    'Creating a network topology for various architectures (for example, global, hybrid, multi-tier)',
    'Determining network configurations that can scale to accommodate future needs',
    'Determining the appropriate placement of resources to meet business requirements',
    'Selecting the appropriate load balancing strategy',
  ]),
  task('3.5', 'Determine high-performing data ingestion and transformation solutions', [
    'Data analytics and visualization services with appropriate use cases (for example, Amazon Athena, AWS Lake Formation, Amazon Quick)',
    'Data ingestion patterns (for example, frequency)',
    'Data transfer services with appropriate use cases (for example, AWS DataSync, AWS Storage Gateway)',
    'Data transformation services with appropriate use cases (for example, AWS Glue)',
    'Secure access to ingestion access points',
    'Sizes and speeds needed to meet business requirements',
    'Streaming data services with appropriate use cases (for example, Amazon Kinesis)',
  ], [
    'Building and securing data lakes',
    'Designing data streaming architectures',
    'Designing data transfer solutions',
    'Implementing visualization strategies',
    'Selecting appropriate compute options for data processing (for example, Amazon EMR)',
    'Selecting appropriate configurations for ingestion',
    'Transforming data between formats (for example, .csv to .parquet)',
  ]),
  task('4.1', 'Design cost-optimized storage solutions', [
    'Access options (for example, an S3 bucket with Requester Pays object storage)',
    'AWS cost management service features (for example, cost allocation tags, multi-account billing)',
    'AWS cost management tools with appropriate use cases (for example, AWS Cost Explorer, AWS Budgets, AWS Cost and Usage Report)',
    'AWS storage services with appropriate use cases (for example, Amazon FSx, Amazon EFS, Amazon S3, Amazon EBS)',
    'Backup strategies',
    'Block storage options (for example, hard disk drive [HDD] volume types, solid state drive [SSD] volume types)',
    'Data lifecycles',
    'Hybrid storage options (for example, AWS DataSync, AWS Transfer Family, AWS Storage Gateway)',
    'Storage access patterns',
    'Storage tiering (for example, cold tiering for object storage)',
    'Storage types with associated characteristics (for example, object, file, block)',
  ], [
    'Designing appropriate storage strategies (for example, batch uploads to Amazon S3 compared with individual uploads)',
    'Determining the correct storage size for a workload',
    'Determining the lowest cost method of transferring data for a workload to AWS storage',
    'Determining when storage auto scaling is required',
    'Managing S3 object lifecycles',
    'Selecting the appropriate backup and/or archival solution',
    'Selecting the appropriate service for data migration to storage services',
    'Selecting the appropriate storage tier',
    'Selecting the correct data lifecycle for storage',
    'Selecting the most cost-effective storage service for a workload',
  ]),
  task('4.2', 'Design cost-optimized compute solutions', [
    'AWS cost management service features (for example, cost allocation tags, multi-account billing)',
    'AWS cost management tools with appropriate use cases (for example, AWS Cost Explorer, AWS Budgets, AWS Cost and Usage Report)',
    'AWS global infrastructure (for example, Availability Zones, AWS Regions)',
    'AWS purchasing options (for example, Spot Instances, Reserved Instances, Savings Plans)',
    'Distributed compute strategies (for example, edge processing)',
    'Hybrid compute options (for example, AWS Outposts)',
    'Instance types, families, and sizes (for example, memory optimized, compute optimized, virtualization)',
    'Optimization of compute utilization (for example, containers, serverless computing, microservices)',
    'Scaling strategies (for example, auto scaling, hibernation)',
  ], [
    'Determining an appropriate load balancing strategy (for example, Application Load Balancer [Layer 7] compared with Network Load Balancer [Layer 4] compared with Gateway Load Balancer)',
    'Determining appropriate scaling methods and strategies for elastic workloads (for example, horizontal compared with vertical, EC2 hibernation)',
    'Determining cost-effective AWS compute services with appropriate use cases (for example, AWS Lambda, Amazon EC2, AWS Fargate)',
    'Determining the required availability for different classes of workloads (for example, production workloads, non-production workloads)',
    'Selecting the appropriate instance family for a workload',
    'Selecting the appropriate instance size for a workload',
  ]),
  task('4.3', 'Design cost-optimized database solutions', [
    'AWS cost management service features (for example, cost allocation tags, multi-account billing)',
    'AWS cost management tools with appropriate use cases (for example, AWS Cost Explorer, AWS Budgets, AWS Cost and Usage Report)',
    'Caching strategies',
    'Data retention policies',
    'Database capacity planning (for example, capacity units)',
    'Database connections and proxies',
    'Database engines with appropriate use cases (for example, heterogeneous migrations, homogeneous migrations)',
    'Database replication (for example, read replicas)',
    'Database types and services (for example, relational compared with non-relational, Amazon Aurora, Amazon DynamoDB)',
  ], [
    'Designing appropriate backup and retention policies (for example, snapshot frequency)',
    'Determining an appropriate database engine (for example, MySQL compared with PostgreSQL)',
    'Determining cost-effective AWS database services with appropriate use cases (for example, DynamoDB compared with Amazon RDS, serverless)',
    'Determining cost-effective AWS database types (for example, time series format, columnar format)',
    'Migrating database schemas and data to different locations and/or different database engines',
  ]),
  task('4.4', 'Design cost-optimized network architectures', [
    'AWS cost management service features (for example, cost allocation tags, multi-account billing)',
    'AWS cost management tools with appropriate use cases (for example, AWS Cost Explorer, AWS Budgets, AWS Cost and Usage Report)',
    'Load balancing concepts (for example, ALB)',
    'NAT gateways (for example, NAT instance costs compared with NAT gateway costs)',
    'Network connectivity (for example, private lines, dedicated lines, VPNs)',
    'Network routing, topology, and peering (for example, AWS Transit Gateway, VPC peering)',
    'Network services with appropriate use cases (for example, DNS)',
  ], [
    'Configuring appropriate NAT gateway types for a network (for example, a single shared NAT gateway compared with NAT gateways for each Availability Zone)',
    'Configuring appropriate network connections (for example, AWS Direct Connect compared with VPN compared with internet)',
    'Configuring appropriate network routes to minimize network transfer costs (for example, Region to Region, Availability Zone to Availability Zone, private to public, AWS Global Accelerator, VPC endpoints)',
    'Determining strategic needs for content delivery networks (CDNs) and edge caching',
    'Reviewing existing workloads for network optimizations',
    'Selecting an appropriate throttling strategy',
    'Selecting the appropriate bandwidth allocation for a network device (for example, a single VPN compared with multiple VPNs, Direct Connect speed)',
  ]),
]

export const DOMAIN_BY_ID = new Map(DOMAINS.map((d) => [d.id, d]))
export const TASK_BY_ID = new Map(TASKS.map((t) => [t.id, t]))
export const OBJECTIVE_BY_ID = new Map(TASKS.flatMap((t) => t.objectives.map((o) => [o.id, o] as const)))

export const tasksOf = (domainId: string) => TASKS.filter((t) => t.domainId === domainId)

/** The guide's 'Technologies and Concepts' list: things that might appear on the exam, in the guide's order. */
export const TECHNOLOGIES_AND_CONCEPTS = [
  'Compute',
  'Cost management',
  'Database',
  'Disaster recovery',
  'High performance',
  'Management and governance',
  'Microservices and component delivery',
  'Migration and data transfer',
  'Networking, connectivity, and content delivery',
  'Resiliency',
  'Security',
  'Serverless and event-driven design principles',
  'Storage',
]

/**
 * Largest-remainder split of `total` by `weights`. Ties go to the earlier entry,
 * so the result is deterministic.
 */
export function largestRemainder(total: number, weights: number[]): number[] {
  const sum = weights.reduce((a, b) => a + b, 0)
  const exact = weights.map((w) => (total * w) / sum)
  const counts = exact.map(Math.floor)
  let left = total - counts.reduce((a, b) => a + b, 0)
  const order = exact.map((x, i) => [x - Math.floor(x), i] as const).sort((a, b) => b[0] - a[0] || a[1] - b[1])
  for (const [, i] of order) {
    if (left-- <= 0) break
    counts[i]!++
  }
  return counts
}

/** Mock-exam items per domain (19 · 17 · 16 · 13). */
export function allocateItems(total = MOCK.items): Map<string, number> {
  const counts = largestRemainder(total, DOMAINS.map((d) => d.weight))
  return new Map(DOMAINS.map((d, i) => [d.id, counts[i]!]))
}

/**
 * Question target per task: the bank split by domain weight, then within each
 * domain by the tasks' objective counts (PLAN.md §4).
 */
export const QUESTION_TARGETS: Map<string, number> = new Map(
  [...allocateItems(BANK_TARGET)].flatMap(([domainId, n]) => {
    const tasks = tasksOf(domainId)
    const counts = largestRemainder(n, tasks.map((t) => t.objectives.length))
    return tasks.map((t, i) => [t.id, counts[i]!] as const)
  }),
)

export const questionTarget = (taskId: string) => QUESTION_TARGETS.get(taskId) ?? 0

/** Linear estimate of the scaled score from percent correct. Always label it an estimate. */
export const estimateScaledScore = (fraction: number) =>
  Math.round(EXAM_FORMAT.scaleMin + fraction * (EXAM_FORMAT.scaleMax - EXAM_FORMAT.scaleMin))
