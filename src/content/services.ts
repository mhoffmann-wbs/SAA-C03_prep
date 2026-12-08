// The AWS service catalog: every in-scope and out-of-scope offering listed in
// exam guide v1.1, grouped by the guide's categories and named as the guide
// names them, plus the features the task bullets name that the service list
// doesn't. Drills, flashcards, lesson service chips, the catalog browser and
// question `services[]` tags all derive from it.
// One-liners follow the AWS product pages, and the notes follow the AWS service
// lifecycle tables (checked 2026-12-08); recheck them when the guide changes.

export interface Service {
  /** Stable slug used in question `services[]`, e.g. "security-groups". */
  id: string
  name: string
  category: string
  /** Further guide categories that list the same service (Amazon Redshift is under Analytics and Database). */
  alsoIn?: string[]
  inScope: boolean
  /**
   * `service`: on the guide's in- or out-of-scope list. `feature`: a feature or
   * option the bullets or lessons name (security groups, Spot Instances…).
   * `resource`: an AWS framework or website. `related`: an AWS service on neither
   * list that the lessons need (AWS Elastic Disaster Recovery).
   */
  kind: 'service' | 'feature' | 'resource' | 'related'
  /** For features: the parent service's id, if it has one in the catalog. */
  featureOf?: string
  /** What it is for, in plain words. In-scope entries only. */
  oneLiner?: string
  url?: string
  /** Availability or naming changes learners should know, e.g. closed to new customers. */
  note?: string
  /** Entries learners often mix up with this one (derived from CONFUSABLE_GROUPS). */
  confusedWith?: string[]
}

type Entry = [id: string, name: string, oneLiner: string, url: string, extra?: Pick<Service, 'featureOf' | 'note' | 'alsoIn'>]

const inScope = (category: string, kind: Service['kind'], entries: Entry[]): Service[] =>
  entries.map(([id, name, oneLiner, url, extra]) => ({ id, name, category, inScope: true, kind, oneLiner, url, ...extra }))

const outOfScope = (category: string, names: string[]): Service[] =>
  names.map((name) => ({
    id: name
      .toLowerCase()
      .replace(/\(.*?\)/g, '')
      .replace(/^(amazon|aws)\s+/, '')
      .trim()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, ''),
    name,
    category,
    inScope: false,
    kind: 'service' as const,
  }))

const IN_SCOPE: Service[] = [
  ...inScope('Analytics', 'service', [
    ['athena', 'Amazon Athena', 'Run SQL queries directly on data stored in Amazon S3, with no servers or data warehouse to manage.', 'https://aws.amazon.com/athena/'],
    ['data-exchange', 'AWS Data Exchange', 'Find, subscribe to and use third-party datasets and data APIs in the AWS Cloud.', 'https://aws.amazon.com/data-exchange/'],
    [
      'data-pipeline',
      'AWS Data Pipeline',
      'Schedule and run data movement and processing jobs between AWS services and on-premises sources.',
      'https://docs.aws.amazon.com/datapipeline/latest/DeveloperGuide/what-is-datapipeline.html',
      { note: 'No longer open to new customers (in maintenance); its product page now points to AWS Glue.' },
    ],
    ['emr', 'Amazon EMR', 'Run big-data frameworks such as Apache Spark and Hadoop on managed clusters.', 'https://aws.amazon.com/emr/'],
    ['glue', 'AWS Glue', 'Serverless data integration: discover, catalog, clean and transform data (extract, transform, load: ETL).', 'https://aws.amazon.com/glue/'],
    [
      'kinesis',
      'Amazon Kinesis',
      'Collect and process streaming data, such as clickstreams, logs and video, in real time.',
      'https://aws.amazon.com/kinesis/',
      { note: 'Kinesis Data Firehose is now Amazon Data Firehose, and Kinesis Data Analytics is now Amazon Managed Service for Apache Flink.' },
    ],
    ['lake-formation', 'AWS Lake Formation', 'Build a data lake on Amazon S3 and manage fine-grained access to its data in one place.', 'https://aws.amazon.com/lake-formation/'],
    ['msk', 'Amazon Managed Streaming for Apache Kafka (Amazon MSK)', 'Run Apache Kafka for streaming data without managing the Kafka servers.', 'https://aws.amazon.com/msk/'],
    ['opensearch', 'Amazon OpenSearch Service', 'Managed search and log analytics: full-text search, dashboards and observability.', 'https://aws.amazon.com/opensearch-service/'],
    [
      'quick',
      'Amazon Quick',
      'An AI workspace for business users, with BI dashboards (Quick Sight), research and automation over company data.',
      'https://aws.amazon.com/quick/',
      { note: 'AWS pages now say "AWS Quick"; Amazon QuickSight continues inside it as Quick Sight.' },
    ],
    [
      'redshift',
      'Amazon Redshift',
      'Managed cloud data warehouse for fast SQL analytics over large amounts of structured data.',
      'https://aws.amazon.com/redshift/',
      { alsoIn: ['Database'] },
    ],
  ]),
  ...inScope('Application Integration', 'service', [
    ['appflow', 'Amazon AppFlow', 'Move data between SaaS applications (such as Salesforce) and AWS services without writing code.', 'https://aws.amazon.com/appflow/'],
    ['eventbridge', 'Amazon EventBridge', 'A serverless event bus that routes events from AWS services, your apps and SaaS apps to targets, including on a schedule.', 'https://aws.amazon.com/eventbridge/'],
    ['mq', 'Amazon MQ', 'Managed Apache ActiveMQ and RabbitMQ message brokers, for apps that already use those protocols.', 'https://aws.amazon.com/amazon-mq/'],
    ['sns', 'Amazon SNS', 'Publish/subscribe messaging: push one message to many subscribers, or to people by SMS, mobile push or email.', 'https://aws.amazon.com/sns/'],
    ['sqs', 'Amazon SQS', 'Managed message queues that decouple parts of an application, so a slow consumer never loses work.', 'https://aws.amazon.com/sqs/'],
    ['step-functions', 'AWS Step Functions', 'Orchestrate several AWS services into a visual, serverless workflow with steps, branches and retries.', 'https://aws.amazon.com/step-functions/'],
  ]),
  ...inScope('AWS Cost Management', 'service', [
    ['budgets', 'AWS Budgets', 'Set cost or usage budgets and get alerts when spending exceeds, or is forecast to exceed, them.', 'https://aws.amazon.com/aws-cost-management/aws-budgets/'],
    [
      'cur',
      'AWS Cost and Usage Report',
      'The most detailed record of your AWS costs and usage, delivered as files to S3, including cost allocation tags.',
      'https://aws.amazon.com/aws-cost-management/aws-cost-and-usage-reporting/',
      { note: 'AWS now recommends CUR 2.0 through AWS Data Exports and calls the original reports legacy.' },
    ],
    ['cost-explorer', 'AWS Cost Explorer', 'Visualize, filter and analyze your past AWS costs and usage, and forecast future spending.', 'https://aws.amazon.com/aws-cost-management/aws-cost-explorer/'],
    ['savings-plans', 'Savings Plans', 'A discount for committing to a steady amount of compute spend per hour for 1 or 3 years.', 'https://aws.amazon.com/savingsplans/'],
  ]),
  ...inScope('Compute', 'service', [
    ['batch', 'AWS Batch', 'Run large numbers of batch computing jobs; AWS provisions and scales the compute for you.', 'https://aws.amazon.com/batch/'],
    ['ec2', 'Amazon EC2', 'Resizable virtual servers (instances) in the cloud, with a wide choice of instance types and purchase options.', 'https://aws.amazon.com/ec2/'],
    ['ec2-auto-scaling', 'Amazon EC2 Auto Scaling', 'Keep the right number of EC2 instances running: replace unhealthy ones and add or remove instances with demand.', 'https://aws.amazon.com/ec2/autoscaling/'],
    ['elastic-beanstalk', 'AWS Elastic Beanstalk', 'Upload your web application code and Beanstalk handles capacity, load balancing, scaling and health monitoring.', 'https://aws.amazon.com/elasticbeanstalk/'],
    ['outposts', 'AWS Outposts', 'AWS-managed racks and servers installed in your own data centre, for low latency or local data processing.', 'https://aws.amazon.com/outposts/'],
    ['serverless-application-repository', 'AWS Serverless Application Repository', 'Find, share and deploy ready-made serverless applications.', 'https://aws.amazon.com/serverless/serverlessrepo/'],
    [
      'vmware-cloud',
      'VMware Cloud on AWS',
      'Run VMware vSphere workloads on dedicated AWS infrastructure, with the same VMware tools as on premises.',
      'https://aws.amazon.com/vmware/',
      { note: 'Now sold by Broadcom; AWS stopped reselling it on 2024-04-30. Amazon Elastic VMware Service (EVS) is the AWS-native alternative.' },
    ],
    ['wavelength', 'AWS Wavelength', 'Run compute and storage inside telecom 5G networks, for single-digit-millisecond latency to mobile devices.', 'https://aws.amazon.com/wavelength/'],
  ]),
  ...inScope('Containers', 'service', [
    ['ecr', 'Amazon ECR', 'A managed registry to store, share and deploy container images.', 'https://aws.amazon.com/ecr/'],
    ['ecs', 'Amazon ECS', 'AWS’s own fully managed service to run and scale containers.', 'https://aws.amazon.com/ecs/'],
    ['ecs-anywhere', 'Amazon ECS Anywhere', 'Run and manage containers on your own servers with the same Amazon ECS control plane.', 'https://aws.amazon.com/ecs/anywhere/'],
    ['eks', 'Amazon EKS', 'Managed Kubernetes for running containers on AWS.', 'https://aws.amazon.com/eks/'],
    ['eks-anywhere', 'Amazon EKS Anywhere', 'Create and operate Kubernetes clusters on your own infrastructure, with AWS support.', 'https://aws.amazon.com/eks/eks-anywhere/'],
    ['eks-distro', 'Amazon EKS Distro', 'The Kubernetes distribution that Amazon EKS uses, free to run anywhere yourself.', 'https://aws.amazon.com/eks/eks-distro/'],
  ]),
  ...inScope('Database', 'service', [
    ['aurora', 'Amazon Aurora', 'AWS’s cloud-built relational database, compatible with MySQL and PostgreSQL, with storage replicated across three Availability Zones.', 'https://aws.amazon.com/rds/aurora/'],
    [
      'aurora-serverless',
      'Amazon Aurora Serverless',
      'An Aurora configuration that scales database capacity up and down automatically with demand.',
      'https://aws.amazon.com/rds/aurora/serverless/',
      { note: 'Only Aurora Serverless v2 is offered now; v1 reached end of life in 2025.' },
    ],
    ['documentdb', 'Amazon DocumentDB', 'Managed JSON document database, compatible with the MongoDB API.', 'https://aws.amazon.com/documentdb/'],
    ['dynamodb', 'Amazon DynamoDB', 'Serverless key-value NoSQL database with single-digit-millisecond performance at any scale.', 'https://aws.amazon.com/dynamodb/'],
    ['elasticache', 'Amazon ElastiCache', 'Managed in-memory cache (Valkey, Memcached, Redis OSS) for microsecond reads.', 'https://aws.amazon.com/elasticache/'],
    ['keyspaces', 'Amazon Keyspaces', 'Serverless, managed database compatible with Apache Cassandra.', 'https://aws.amazon.com/keyspaces/'],
    ['neptune', 'Amazon Neptune', 'Managed graph database for highly connected data, such as recommendations or fraud rings.', 'https://aws.amazon.com/neptune/'],
    ['rds', 'Amazon RDS', 'Managed relational databases (such as MySQL, PostgreSQL, SQL Server, Oracle); AWS handles patching and backups.', 'https://aws.amazon.com/rds/'],
  ]),
  ...inScope('Developer Tools', 'service', [
    ['x-ray', 'AWS X-Ray', 'Trace requests as they travel through an application to find errors and slow spots.', 'https://docs.aws.amazon.com/xray/latest/devguide/aws-xray.html'],
  ]),
  ...inScope('Front-End Web and Mobile', 'service', [
    ['amplify', 'AWS Amplify', 'Build, deploy and host full-stack web and mobile apps quickly.', 'https://aws.amazon.com/amplify/'],
    ['api-gateway', 'Amazon API Gateway', 'Create, publish, secure and monitor APIs (REST, HTTP and WebSocket) at any scale.', 'https://aws.amazon.com/api-gateway/'],
    ['device-farm', 'AWS Device Farm', 'Test web and mobile apps on real phones, tablets and browsers hosted by AWS.', 'https://aws.amazon.com/device-farm/'],
  ]),
  ...inScope('Machine Learning', 'service', [
    ['comprehend', 'Amazon Comprehend', 'Natural language processing: find sentiment, key phrases, entities and PII in text.', 'https://aws.amazon.com/comprehend/'],
    ['lex', 'Amazon Lex', 'Build chatbots and voice bots with conversational interfaces.', 'https://aws.amazon.com/lex/'],
    ['polly', 'Amazon Polly', 'Turn text into lifelike speech.', 'https://aws.amazon.com/polly/'],
    ['rekognition', 'Amazon Rekognition', 'Analyze images and videos: objects, faces, text and unsafe content.', 'https://aws.amazon.com/rekognition/'],
    ['sagemaker-ai', 'Amazon SageMaker AI', 'Build, train and deploy your own machine learning models on managed infrastructure.', 'https://aws.amazon.com/sagemaker/ai/'],
    ['textract', 'Amazon Textract', 'Extract printed text, handwriting, forms and tables from scanned documents.', 'https://aws.amazon.com/textract/'],
    ['transcribe', 'Amazon Transcribe', 'Convert speech to text (automatic speech recognition).', 'https://aws.amazon.com/transcribe/'],
    ['translate', 'Amazon Translate', 'Translate text between languages with neural machine translation.', 'https://aws.amazon.com/translate/'],
  ]),
  ...inScope('Management and Governance', 'service', [
    ['auto-scaling', 'AWS Auto Scaling', 'Set up scaling for several resource types at once (EC2, ECS tasks, DynamoDB, Aurora replicas) from scaling plans.', 'https://aws.amazon.com/autoscaling/'],
    ['cli', 'AWS CLI', 'Control AWS services from a command line and automate them with scripts.', 'https://aws.amazon.com/cli/'],
    ['cloudformation', 'AWS CloudFormation', 'Infrastructure as code: describe resources in a template and AWS creates them the same way every time.', 'https://aws.amazon.com/cloudformation/'],
    ['cloudtrail', 'AWS CloudTrail', 'Records who did what in your account: a log of API calls and console actions, for auditing.', 'https://aws.amazon.com/cloudtrail/'],
    ['cloudwatch', 'Amazon CloudWatch', 'Monitor resources and applications with metrics, logs, dashboards and alarms.', 'https://aws.amazon.com/cloudwatch/'],
    ['compute-optimizer', 'AWS Compute Optimizer', 'Recommends better-sized compute resources from your usage, to cut cost and improve performance.', 'https://aws.amazon.com/compute-optimizer/'],
    ['config', 'AWS Config', 'Records how your resources are configured over time and checks them against rules.', 'https://aws.amazon.com/config/'],
    ['control-tower', 'AWS Control Tower', 'Set up and govern a secure multi-account AWS environment (a landing zone) with preconfigured controls.', 'https://aws.amazon.com/controltower/'],
    ['health-dashboard', 'AWS Health Dashboard', 'Shows AWS service events and planned changes that affect your own resources, at no extra cost.', 'https://aws.amazon.com/premiumsupport/technology/aws-health/'],
    ['license-manager', 'AWS License Manager', 'Track and manage software licences (Microsoft, Oracle…) across AWS and on premises.', 'https://aws.amazon.com/license-manager/'],
    ['managed-grafana', 'Amazon Managed Grafana', 'Managed Grafana dashboards to visualize metrics, logs and traces from many data sources.', 'https://aws.amazon.com/grafana/'],
    ['managed-prometheus', 'Amazon Managed Service for Prometheus', 'Prometheus-compatible monitoring for container metrics, without running Prometheus servers.', 'https://aws.amazon.com/prometheus/'],
    ['management-console', 'AWS Management Console', 'The web interface for using and managing AWS services.', 'https://aws.amazon.com/console/'],
    ['organizations', 'AWS Organizations', 'Manage many AWS accounts centrally, with consolidated billing and policies (such as SCPs) across them.', 'https://aws.amazon.com/organizations/'],
    [
      'proton',
      'AWS Proton',
      'Let platform teams publish standard templates that developers use to deploy containers and serverless apps.',
      'https://aws.amazon.com/proton/',
      { note: 'AWS ended support for Proton on 2026-10-07.' },
    ],
    ['service-catalog', 'AWS Service Catalog', 'Publish a catalog of approved infrastructure templates that teams can launch themselves.', 'https://aws.amazon.com/servicecatalog/'],
    ['systems-manager', 'AWS Systems Manager', 'Operate servers and resources at scale: patching, commands, inventory, and Parameter Store for configuration data.', 'https://aws.amazon.com/systems-manager/'],
    ['well-architected-tool', 'AWS Well-Architected Tool', 'Review a workload against the Well-Architected Framework and track fixes over time.', 'https://aws.amazon.com/well-architected-tool/'],
  ]),
  ...inScope('Media Services', 'service', [
    ['kinesis-video-streams', 'Amazon Kinesis Video Streams', 'Stream video from cameras and devices to AWS for playback, storage and analysis.', 'https://aws.amazon.com/kinesis/video-streams/'],
  ]),
  ...inScope('Migration and Transfer', 'service', [
    [
      'application-discovery',
      'AWS Application Discovery Service',
      'Collect data about on-premises servers and databases to plan a migration.',
      'https://docs.aws.amazon.com/application-discovery/latest/userguide/what-is-appdiscovery.html',
      { note: 'No longer open to new customers since 2025-11-07; AWS points to AWS Transform for similar capabilities.' },
    ],
    [
      'application-migration',
      'AWS Application Migration Service',
      'Lift-and-shift (rehost) servers to AWS with continuous replication and minimal downtime.',
      'https://aws.amazon.com/application-migration-service/',
      { note: 'AWS now calls it AWS Transform MGN; the exam guide uses the old name.' },
    ],
    ['datasync', 'AWS DataSync', 'Copy large amounts of file and object data online between on-premises storage and AWS storage services, fast and on a schedule.', 'https://aws.amazon.com/datasync/'],
    ['dms', 'AWS DMS', 'Migrate databases to AWS while the source stays in use, between the same or different engines.', 'https://aws.amazon.com/dms/'],
    [
      'snow-family',
      'AWS Snow Family',
      'Rugged devices AWS ships to you to move large amounts of data offline, or to compute at the edge.',
      'https://aws.amazon.com/snowball/',
      { note: 'Snowball Edge is closed to new customers, and AWS ends support for Snowball devices in commercial Regions on 2026-12-31.' },
    ],
    ['transfer-family', 'AWS Transfer Family', 'Managed SFTP, FTPS, FTP and AS2 endpoints that store files directly in Amazon S3 or Amazon EFS.', 'https://aws.amazon.com/aws-transfer-family/'],
  ]),
  ...inScope('Networking and Content Delivery', 'service', [
    ['client-vpn', 'AWS Client VPN', 'Lets individual remote workers connect securely to AWS and on-premises networks from their devices.', 'https://aws.amazon.com/vpn/client-vpn/'],
    ['cloudfront', 'Amazon CloudFront', 'A content delivery network (CDN) that caches content at edge locations close to users.', 'https://aws.amazon.com/cloudfront/'],
    ['direct-connect', 'AWS Direct Connect', 'A dedicated private network link from your premises to AWS, for consistent, low-latency performance.', 'https://aws.amazon.com/directconnect/'],
    ['elb', 'Elastic Load Balancing (ELB)', 'Spreads incoming traffic across healthy targets in several Availability Zones: Application, Network and Gateway Load Balancers.', 'https://aws.amazon.com/elasticloadbalancing/'],
    ['global-accelerator', 'AWS Global Accelerator', 'Routes user traffic over the AWS global network to the nearest healthy endpoint, through fixed IP addresses.', 'https://aws.amazon.com/global-accelerator/'],
    ['privatelink', 'AWS PrivateLink', 'Reach AWS services and services in other VPCs privately through interface endpoints, without the public internet.', 'https://aws.amazon.com/privatelink/'],
    ['route-53', 'Amazon Route 53', 'A highly available DNS service with domain registration, health checks and routing policies.', 'https://aws.amazon.com/route53/'],
    ['site-to-site-vpn', 'AWS Site-to-Site VPN', 'An encrypted tunnel over the internet between your data centre or branch office and AWS.', 'https://aws.amazon.com/vpn/site-to-site-vpn/'],
    ['transit-gateway', 'AWS Transit Gateway', 'A central hub that connects many VPCs and on-premises networks.', 'https://aws.amazon.com/transit-gateway/'],
    ['vpc', 'Amazon VPC', 'Your own logically isolated virtual network in AWS, with subnets, route tables and gateways.', 'https://aws.amazon.com/vpc/'],
  ]),
  ...inScope('Security, Identity, and Compliance', 'service', [
    ['artifact', 'AWS Artifact', 'Download AWS compliance reports (such as SOC and ISO) and accept agreements, on demand.', 'https://aws.amazon.com/artifact/'],
    ['acm', 'AWS Certificate Manager (ACM)', 'Provision, manage and automatically renew SSL/TLS certificates for encryption in transit.', 'https://aws.amazon.com/certificate-manager/'],
    ['cloudhsm', 'AWS CloudHSM', 'Dedicated hardware security modules (HSMs) in the cloud, where you alone control the encryption keys.', 'https://aws.amazon.com/cloudhsm/'],
    ['cognito', 'Amazon Cognito', 'Sign-up, sign-in and access control for the customers of your web and mobile apps.', 'https://aws.amazon.com/cognito/'],
    ['detective', 'Amazon Detective', 'Investigate security findings and find their root cause by analyzing related activity.', 'https://aws.amazon.com/detective/'],
    [
      'directory-service',
      'AWS Directory Service',
      'Managed Microsoft Active Directory in AWS, or a connection (AD Connector) to your existing on-premises directory.',
      'https://aws.amazon.com/directoryservice/',
      { note: 'The Simple AD directory type is closed to new customers since 2026-07-30; Managed Microsoft AD and AD Connector are unchanged.' },
    ],
    ['firewall-manager', 'AWS Firewall Manager', 'Centrally manage firewall rules (such as AWS WAF and security groups) across the accounts in an organization.', 'https://aws.amazon.com/firewall-manager/'],
    ['guardduty', 'Amazon GuardDuty', 'Threat detection that continuously monitors accounts and workloads for malicious or unusual activity.', 'https://aws.amazon.com/guardduty/'],
    ['iam-identity-center', 'AWS IAM Identity Center', 'Manage workforce sign-in (single sign-on) and access across many AWS accounts and applications.', 'https://aws.amazon.com/iam/identity-center/'],
    ['inspector', 'Amazon Inspector', 'Automatically scans EC2 instances, container images and Lambda functions for software vulnerabilities and network exposure.', 'https://aws.amazon.com/inspector/'],
    ['kms', 'AWS KMS', 'Create and control encryption keys used to encrypt your data, with every key use logged.', 'https://aws.amazon.com/kms/'],
    ['macie', 'Amazon Macie', 'Discovers sensitive data, such as personal information, in Amazon S3 using machine learning and pattern matching.', 'https://aws.amazon.com/macie/'],
    ['network-firewall', 'AWS Network Firewall', 'A managed, stateful network firewall and intrusion prevention for traffic entering and leaving your VPCs.', 'https://aws.amazon.com/network-firewall/'],
    ['ram', 'AWS Resource Access Manager (AWS RAM)', 'Share AWS resources, such as subnets or Transit Gateways, securely with other AWS accounts.', 'https://aws.amazon.com/ram/'],
    ['secrets-manager', 'AWS Secrets Manager', 'Store, automatically rotate and retrieve secrets such as database passwords and API keys.', 'https://aws.amazon.com/secrets-manager/'],
    [
      'security-hub',
      'AWS Security Hub',
      'One place that gathers and prioritizes security findings and checks against best practices across accounts.',
      'https://aws.amazon.com/security-hub/',
      { note: 'The best-practice checks are now a separate service, AWS Security Hub CSPM.' },
    ],
    ['shield', 'AWS Shield', 'Protection against distributed denial of service (DDoS) attacks; Standard is automatic, Advanced adds more.', 'https://aws.amazon.com/shield/'],
    ['waf', 'AWS WAF', 'A web application firewall that filters web requests, such as SQL injection or bad bots, by rules you set.', 'https://aws.amazon.com/waf/'],
    ['iam', 'IAM', 'Control who can access which AWS resources: users, groups, roles and permission policies.', 'https://aws.amazon.com/iam/'],
  ]),
  ...inScope('Serverless', 'service', [
    ['fargate', 'AWS Fargate', 'Serverless compute for containers: run ECS or EKS containers without managing servers.', 'https://aws.amazon.com/fargate/'],
    ['lambda', 'AWS Lambda', 'Run code in response to events without managing servers; pay only for the compute time used.', 'https://aws.amazon.com/lambda/'],
  ]),
  ...inScope('Storage', 'service', [
    ['backup', 'AWS Backup', 'Centrally manage and automate backups across AWS services with backup plans, including cross-Region and cross-account copies.', 'https://aws.amazon.com/backup/'],
    ['ebs', 'Amazon EBS', 'Block storage volumes that attach to EC2 instances, like a network hard drive that persists.', 'https://aws.amazon.com/ebs/'],
    ['efs', 'Amazon EFS', 'A shared, elastic file system (NFS) that many Linux instances can use at once, across Availability Zones.', 'https://aws.amazon.com/efs/'],
    ['fsx', 'Amazon FSx (for all types)', 'Fully managed file systems on popular engines: Windows File Server, Lustre, NetApp ONTAP and OpenZFS.', 'https://aws.amazon.com/fsx/'],
    ['s3', 'Amazon S3', 'Object storage for any amount of data, with very high durability and a range of storage classes.', 'https://aws.amazon.com/s3/'],
    [
      's3-glacier',
      'Amazon S3 Glacier',
      'Low-cost S3 storage classes for archiving data you rarely need, with retrieval from milliseconds to hours.',
      'https://aws.amazon.com/s3/storage-classes/glacier/',
      { note: 'The original vault-based Amazon Glacier service is closed to new customers; the S3 Glacier storage classes are unchanged.' },
    ],
    ['storage-gateway', 'AWS Storage Gateway', 'Hybrid storage that gives on-premises applications access to cloud storage, with a local cache.', 'https://aws.amazon.com/storagegateway/'],
  ]),
]

/** Features and options the task bullets name that the guide's service list doesn't. */
const FEATURES: Service[] = [
  ...inScope('Compute', 'feature', [
    ['graviton', 'AWS Graviton', 'AWS-designed Arm processors behind instance families with a "g" in the name, for better price performance on compatible software.', 'https://aws.amazon.com/ec2/graviton/', { featureOf: 'ec2' }],
    ['ec2-instance-types', 'EC2 instance types', 'Families of instance sizes tuned for a purpose: general purpose, compute, memory, storage optimized or accelerated.', 'https://aws.amazon.com/ec2/instance-types/', { featureOf: 'ec2' }],
    ['instance-store', 'EC2 instance store', 'Temporary block storage physically attached to the host; its data is lost when the instance stops.', 'https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/InstanceStorage.html', { featureOf: 'ec2' }],
    ['ec2-hibernation', 'EC2 hibernation', 'Stop an instance with its memory saved to its EBS root volume, so it resumes quickly where it left off.', 'https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/Hibernate.html', { featureOf: 'ec2' }],
    ['placement-groups', 'EC2 placement groups', 'Place instances close together for low network latency (cluster) or apart to reduce correlated failures (spread, partition).', 'https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/placement-groups.html', { featureOf: 'ec2' }],
    ['on-demand-instances', 'On-Demand Instances', 'Pay for compute by the second or hour with no commitment.', 'https://aws.amazon.com/ec2/pricing/on-demand/', { featureOf: 'ec2' }],
    ['reserved-instances', 'Reserved Instances', 'A discount for committing to a specific instance configuration for 1 or 3 years.', 'https://aws.amazon.com/ec2/pricing/reserved-instances/', { featureOf: 'ec2' }],
    ['spot-instances', 'Spot Instances', 'Spare EC2 capacity at a steep discount that AWS can reclaim with a two-minute warning.', 'https://aws.amazon.com/ec2/spot/', { featureOf: 'ec2' }],
    ['dedicated-hosts', 'Dedicated Hosts', 'A whole physical server for your use, which helps with per-socket or per-core software licences.', 'https://aws.amazon.com/ec2/dedicated-hosts/', { featureOf: 'ec2' }],
    ['capacity-reservations', 'On-Demand Capacity Reservations', 'Reserve EC2 capacity in a specific Availability Zone, so it is there when you need it.', 'https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/ec2-capacity-reservations.html', { featureOf: 'ec2' }],
  ]),
  ...inScope('Networking and Content Delivery', 'feature', [
    ['alb', 'Application Load Balancer', 'A layer 7 load balancer that routes HTTP and HTTPS requests by path, host name or header.', 'https://aws.amazon.com/elasticloadbalancing/application-load-balancer/', { featureOf: 'elb' }],
    ['nlb', 'Network Load Balancer', 'A layer 4 load balancer for TCP, UDP and TLS traffic, with very high throughput and static IP addresses.', 'https://aws.amazon.com/elasticloadbalancing/network-load-balancer/', { featureOf: 'elb' }],
    ['gwlb', 'Gateway Load Balancer', 'Sends traffic through a fleet of third-party virtual appliances, such as firewalls, and scales them.', 'https://aws.amazon.com/elasticloadbalancing/gateway-load-balancer/', { featureOf: 'elb' }],
    ['subnets', 'Subnets', 'A range of IP addresses in a VPC, inside one Availability Zone; public or private.', 'https://docs.aws.amazon.com/vpc/latest/userguide/configure-subnets.html', { featureOf: 'vpc' }],
    ['route-tables', 'Route tables', 'Rules that decide where network traffic from a subnet or gateway is sent.', 'https://docs.aws.amazon.com/vpc/latest/userguide/VPC_Route_Tables.html', { featureOf: 'vpc' }],
    ['internet-gateway', 'Internet gateway', 'Connects a VPC to the internet, so resources in public subnets can be reached.', 'https://docs.aws.amazon.com/vpc/latest/userguide/VPC_Internet_Gateway.html', { featureOf: 'vpc' }],
    ['nat-gateway', 'NAT gateway', 'A managed service that lets resources in private subnets reach the internet without being reachable from it.', 'https://docs.aws.amazon.com/vpc/latest/userguide/vpc-nat-gateway.html', { featureOf: 'vpc' }],
    ['nat-instance', 'NAT instance', 'An EC2 instance you configure and manage yourself to do network address translation for private subnets.', 'https://docs.aws.amazon.com/vpc/latest/userguide/VPC_NAT_Instance.html', { featureOf: 'vpc' }],
    ['security-groups', 'Security groups', 'Stateful virtual firewalls at the instance level that allow traffic by rule.', 'https://docs.aws.amazon.com/vpc/latest/userguide/vpc-security-groups.html', { featureOf: 'vpc' }],
    ['network-acls', 'Network ACLs', 'Stateless firewalls at the subnet level, with allow and deny rules.', 'https://docs.aws.amazon.com/vpc/latest/userguide/vpc-network-acls.html', { featureOf: 'vpc' }],
    ['vpc-endpoints', 'VPC endpoints', 'Private connections from a VPC to AWS services: gateway endpoints (S3, DynamoDB) or interface endpoints (PrivateLink).', 'https://docs.aws.amazon.com/vpc/latest/privatelink/concepts.html', { featureOf: 'vpc' }],
    ['vpc-peering', 'VPC peering', 'A private network connection between two VPCs, which doesn’t pass traffic on to third networks.', 'https://docs.aws.amazon.com/vpc/latest/peering/what-is-vpc-peering.html', { featureOf: 'vpc' }],
    ['route-53-routing-policies', 'Route 53 routing policies', 'How Route 53 answers DNS queries: simple, failover, weighted, latency, geolocation and more.', 'https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/routing-policy.html', { featureOf: 'route-53' }],
  ]),
  ...inScope('Security, Identity, and Compliance', 'feature', [
    ['access-analyzer', 'IAM Access Analyzer', 'Finds resources shared outside your account or organization, and helps build least-privilege policies from activity.', 'https://aws.amazon.com/iam/access-analyzer/', { featureOf: 'iam' }],
    ['rcps', 'Resource control policies (RCPs)', 'Organization policies that set the most permissions on resources in your accounts, including for principals outside the organization.', 'https://docs.aws.amazon.com/organizations/latest/userguide/orgs_manage_policies_rcps.html', { featureOf: 'organizations' }],
    ['root-user', 'AWS account root user', 'The identity created with the account, with full access; protect it with MFA and use it only for root-only tasks.', 'https://docs.aws.amazon.com/IAM/latest/UserGuide/id_root-user.html', { featureOf: 'iam' }],
    ['mfa', 'Multi-factor authentication (MFA)', 'A second sign-in factor, such as a passkey or authenticator app, on top of the password.', 'https://docs.aws.amazon.com/IAM/latest/UserGuide/id_credentials_mfa.html', { featureOf: 'iam' }],
    ['sts', 'AWS Security Token Service (AWS STS)', 'Issues temporary credentials when someone assumes an IAM role, including across accounts.', 'https://docs.aws.amazon.com/STS/latest/APIReference/welcome.html', { featureOf: 'iam' }],
    ['resource-policies', 'Resource-based policies', 'Permission policies attached to a resource, such as an S3 bucket policy, that say who may use it, including other accounts.', 'https://docs.aws.amazon.com/IAM/latest/UserGuide/access_policies_identity-vs-resource.html', { featureOf: 'iam' }],
    ['permissions-boundaries', 'Permissions boundaries', 'A policy that sets the most permissions an IAM user or role can ever have, whatever its other policies grant.', 'https://docs.aws.amazon.com/IAM/latest/UserGuide/access_policies_boundaries.html', { featureOf: 'iam' }],
    ['scps', 'Service control policies (SCPs)', 'Organization policies that set the most permissions accounts in an OU can use; they never grant access by themselves.', 'https://docs.aws.amazon.com/organizations/latest/userguide/orgs_manage_policies_scps.html', { featureOf: 'organizations' }],
  ]),
  ...inScope('Storage', 'feature', [
    ['s3-replication', 'S3 Replication', 'Copies objects automatically and asynchronously to another bucket in the same Region (SRR) or another Region (CRR).', 'https://docs.aws.amazon.com/AmazonS3/latest/userguide/replication.html', { featureOf: 's3' }],
    ['s3-object-lock', 'S3 Object Lock', 'Write-once-read-many (WORM) protection that stops object versions being deleted or overwritten for a set time.', 'https://docs.aws.amazon.com/AmazonS3/latest/userguide/object-lock.html', { featureOf: 's3' }],
    ['ebs-volume-types', 'EBS volume types', 'SSD types (gp3, io2) for IOPS-heavy work and HDD types (st1, sc1) for low-cost throughput.', 'https://aws.amazon.com/ebs/volume-types/', { featureOf: 'ebs' }],
    ['s3-storage-classes', 'S3 storage classes', 'Price tiers for S3 objects, from frequent access (S3 Standard) to archive (S3 Glacier Deep Archive).', 'https://aws.amazon.com/s3/storage-classes/', { featureOf: 's3' }],
    ['s3-lifecycle', 'S3 Lifecycle', 'Rules that move objects to cheaper storage classes or delete them after a set time.', 'https://docs.aws.amazon.com/AmazonS3/latest/userguide/object-lifecycle-mgmt.html', { featureOf: 's3' }],
    ['s3-requester-pays', 'S3 Requester Pays', 'A bucket setting that makes whoever downloads the data pay for the request and transfer costs.', 'https://docs.aws.amazon.com/AmazonS3/latest/userguide/RequesterPaysBuckets.html', { featureOf: 's3' }],
  ]),
  ...inScope('Database', 'feature', [
    ['aurora-global-database', 'Aurora Global Database', 'One Aurora database spanning several Regions, with fast storage-level replication to read-only secondary Regions for DR and local reads.', 'https://docs.aws.amazon.com/AmazonRDS/latest/AuroraUserGuide/aurora-global-database.html', { featureOf: 'aurora' }],
    ['dax', 'DynamoDB Accelerator (DAX)', 'An in-memory cache in front of DynamoDB that cuts read latency from milliseconds to microseconds without changing the data model.', 'https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/DAX.html', { featureOf: 'dynamodb' }],
    ['rds-multi-az', 'RDS Multi-AZ deployments', 'A standby copy of an RDS database in another Availability Zone, with automatic failover.', 'https://aws.amazon.com/rds/features/multi-az/', { featureOf: 'rds' }],
    ['read-replicas', 'RDS read replicas', 'Read-only copies of an RDS database, in the same or another Region, that take read traffic off the primary.', 'https://aws.amazon.com/rds/features/read-replicas/', { featureOf: 'rds' }],
    ['rds-proxy', 'Amazon RDS Proxy', 'A managed database proxy that pools connections, so many short-lived clients (such as Lambda) don’t overwhelm the database.', 'https://aws.amazon.com/rds/proxy/', { featureOf: 'rds' }],
    ['dynamodb-capacity-modes', 'DynamoDB capacity modes', 'On-demand (pay per request) or provisioned (set read and write capacity units, optionally with auto scaling).', 'https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/capacity-mode.html', { featureOf: 'dynamodb' }],
  ]),
  ...inScope('AWS Cost Management', 'feature', [
    ['data-exports', 'AWS Data Exports', 'Export billing and cost data, including Cost and Usage Report 2.0, to Amazon S3 on a schedule.', 'https://docs.aws.amazon.com/cur/latest/userguide/what-is-data-exports.html', { featureOf: 'cur' }],
    ['cost-allocation-tags', 'Cost allocation tags', 'Tags (AWS-generated or user-defined) that you activate to break down costs by project, team or customer.', 'https://docs.aws.amazon.com/awsaccountbilling/latest/aboutv2/cost-alloc-tags.html'],
    ['consolidated-billing', 'Consolidated billing', 'One bill for all accounts in an organization, with combined usage counting toward volume discounts.', 'https://docs.aws.amazon.com/awsaccountbilling/latest/aboutv2/consolidated-billing.html', { featureOf: 'organizations' }],
  ]),
  ...inScope('Management and Governance', 'feature', [
    ['service-quotas', 'Service Quotas', 'View your AWS service limits (quotas) in one place and request increases.', 'https://docs.aws.amazon.com/servicequotas/latest/userguide/intro.html'],
    ['parameter-store', 'Parameter Store', 'Store configuration values and secrets as plain or encrypted parameters, part of AWS Systems Manager.', 'https://docs.aws.amazon.com/systems-manager/latest/userguide/systems-manager-parameter-store.html', { featureOf: 'systems-manager' }],
  ]),
]

/** Parts of the Kinesis family that the guide lists only as "Amazon Kinesis". */
const KINESIS_FEATURES: Service[] = inScope('Analytics', 'feature', [
  ['firehose', 'Amazon Data Firehose', 'Delivers streaming data to S3, Redshift, OpenSearch and other destinations, with buffering and format conversion (formerly Kinesis Data Firehose).', 'https://aws.amazon.com/firehose/', { featureOf: 'kinesis' }],
  ['managed-flink', 'Amazon Managed Service for Apache Flink', 'Runs Apache Flink applications that process and analyze streams in real time (formerly Kinesis Data Analytics).', 'https://aws.amazon.com/managed-service-apache-flink/', { featureOf: 'kinesis' }],
])

/** AWS services on neither of the guide's lists that the lessons need. */
const RELATED: Service[] = inScope('Storage', 'related', [
  ['elastic-disaster-recovery', 'AWS Elastic Disaster Recovery', 'Continuously replicates servers into a low-cost staging area in AWS and launches recovery instances in minutes when needed.', 'https://aws.amazon.com/disaster-recovery/'],
])

/** AWS frameworks the guide builds on. */
const RESOURCES: Service[] = inScope('AWS Resources', 'resource', [
  ['well-architected-framework', 'AWS Well-Architected Framework', 'AWS’s best practices for cloud workloads, organized in six pillars.', 'https://aws.amazon.com/architecture/well-architected/'],
])

const OUT_OF_SCOPE: Service[] = [
  ...outOfScope('Application Integration', ['Amazon Managed Workflows for Apache Airflow (Amazon MWAA)']),
  ...outOfScope('Compute', ['Amazon Lightsail']),
  ...outOfScope('Database', ['Amazon RDS on VMware']),
  ...outOfScope('Developer Tools', [
    'AWS CDK',
    'AWS CloudShell',
    'AWS CodeArtifact',
    'AWS CodeBuild',
    'AWS CodeCommit',
    'AWS CodeDeploy',
    'Amazon Corretto',
    'AWS Fault Injection Service (AWS FIS)',
    'AWS Tools and SDKs',
  ]),
  ...outOfScope('Front-End Web and Mobile', ['Amazon Location Service']),
  ...outOfScope('Game Tech', ['Amazon GameLift']),
  ...outOfScope('Internet of Things', ['All Internet of Things services']),
  ...outOfScope('Machine Learning', [
    'Apache MXNet on AWS',
    'AWS Deep Learning AMIs (DLAMI)',
    'AWS Deep Learning Containers',
    'Amazon HealthLake',
    'AWS Inferentia',
    'Amazon Personalize',
    'PyTorch on AWS',
    'TensorFlow on AWS',
  ]),
  ...outOfScope('Management and Governance', ['AWS Console Mobile Application', 'AWS Distro for OpenTelemetry']),
  ...outOfScope('Media Services', [
    'AWS Elemental Appliances and Software',
    'AWS Elemental MediaConnect',
    'AWS Elemental MediaConvert',
    'AWS Elemental MediaLive',
    'AWS Elemental MediaPackage',
    'AWS Elemental MediaTailor',
    'Amazon Interactive Video Service (Amazon IVS)',
  ]),
  ...outOfScope('Migration and Transfer', ['Migration Evaluator']),
  ...outOfScope('Networking and Content Delivery', ['AWS Cloud Map']),
  ...outOfScope('Quantum Technologies', ['Amazon Braket']),
  ...outOfScope('Satellite', ['AWS Ground Station']),
]

/** Sets of entries the exam asks learners to tell apart. Every id must be in scope. */
export const CONFUSABLE_GROUPS: string[][] = [
  // Security and identity
  ['iam', 'iam-identity-center', 'cognito', 'directory-service'],
  ['scps', 'rcps', 'permissions-boundaries', 'resource-policies'],
  ['organizations', 'control-tower'],
  ['kms', 'cloudhsm', 'acm'],
  ['secrets-manager', 'parameter-store'],
  ['guardduty', 'inspector', 'macie', 'detective', 'security-hub'],
  ['shield', 'waf', 'firewall-manager', 'network-firewall'],
  ['security-groups', 'network-acls', 'network-firewall'],
  ['cloudtrail', 'config', 'cloudwatch'],
  ['x-ray', 'cloudwatch'],
  // Networking
  ['nat-gateway', 'nat-instance', 'internet-gateway', 'vpc-endpoints'],
  ['vpc-endpoints', 'privatelink'],
  ['vpc-peering', 'transit-gateway', 'privatelink'],
  ['direct-connect', 'site-to-site-vpn', 'client-vpn'],
  ['cloudfront', 'global-accelerator', 'route-53'],
  ['alb', 'nlb', 'gwlb'],
  // Integration
  ['sqs', 'sns', 'eventbridge', 'mq'],
  ['kinesis', 'msk', 'sqs'],
  ['step-functions', 'eventbridge'],
  ['api-gateway', 'alb'],
  ['appflow', 'datasync', 'transfer-family'],
  // Compute and containers
  ['ec2-auto-scaling', 'auto-scaling'],
  ['ecs', 'eks', 'fargate', 'lambda'],
  ['ecs-anywhere', 'eks-anywhere', 'eks-distro', 'outposts'],
  ['batch', 'emr', 'lambda'],
  ['elastic-beanstalk', 'cloudformation', 'proton', 'service-catalog'],
  ['outposts', 'wavelength', 'vmware-cloud'],
  ['on-demand-instances', 'reserved-instances', 'savings-plans', 'spot-instances'],
  ['dedicated-hosts', 'capacity-reservations'],
  // Storage
  ['ebs', 'efs', 'fsx', 's3', 'instance-store'],
  ['s3-storage-classes', 's3-glacier', 's3-lifecycle'],
  ['storage-gateway', 'datasync', 'transfer-family', 'snow-family'],
  ['backup', 's3-lifecycle'],
  ['backup', 'elastic-disaster-recovery', 's3-replication'],
  // Databases
  ['rds', 'aurora', 'aurora-serverless', 'dynamodb'],
  ['rds-multi-az', 'read-replicas', 'rds-proxy'],
  ['dynamodb', 'documentdb', 'keyspaces', 'neptune'],
  ['elasticache', 'dax'],
  ['aurora-global-database', 'read-replicas'],
  ['redshift', 'athena', 'emr', 'opensearch'],
  // Analytics and migration
  ['glue', 'lake-formation', 'data-pipeline'],
  ['athena', 'quick'],
  ['kinesis', 'kinesis-video-streams'],
  ['firehose', 'managed-flink', 'glue'],
  ['application-migration', 'dms', 'application-discovery'],
  // Cost and operations
  ['budgets', 'cost-explorer', 'cur'],
  ['compute-optimizer', 'cost-explorer'],
  ['managed-grafana', 'managed-prometheus', 'cloudwatch'],
  ['comprehend', 'textract', 'transcribe', 'translate', 'polly', 'lex', 'rekognition'],
]

const confusedWith = (id: string) => [...new Set(CONFUSABLE_GROUPS.filter((g) => g.includes(id)).flat())].filter((x) => x !== id)

export const SERVICES: Service[] = [...IN_SCOPE, ...FEATURES, ...KINESIS_FEATURES, ...RESOURCES, ...RELATED, ...OUT_OF_SCOPE].map((s) => {
  const others = confusedWith(s.id)
  return others.length ? { ...s, confusedWith: others } : s
})
export const SERVICE_BY_ID = new Map(SERVICES.map((s) => [s.id, s]))
/** Services the guide lists as in scope (features and resources excluded). */
export const IN_SCOPE_SERVICES = SERVICES.filter((s) => s.inScope && s.kind === 'service')
export const OUT_OF_SCOPE_SERVICES = SERVICES.filter((s) => !s.inScope)
