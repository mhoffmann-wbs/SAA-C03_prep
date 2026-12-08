// One valid item per kind, for schema, quality and engine tests.
import type { Item } from '../content/schema'

const opt = (text: string, correct = false) => ({ text, correct, rationale: `Why "${text}" ${correct ? 'fits' : 'misses'}.` })

export const SINGLE: Extract<Item, { kind: 'single' }> = {
  id: '2.1-001',
  taskId: '2.1',
  kind: 'single',
  objectives: ['2.1.11', '2.1.19'],
  services: ['sqs', 'sns', 'ec2'],
  stem: 'During flash sales, the Brightwater Outfitters web tier calls its order service directly, and orders are lost when the order service falls behind. Which change prevents lost orders with the LEAST operational overhead?',
  options: [
    opt('Place an Amazon SQS queue between the web tier and the order service', true),
    opt('Publish each order to an Amazon SNS topic that the order service subscribes to'),
    opt('Move the order service to a larger EC2 instance type'),
    opt('Add a read replica to the orders database'),
  ],
  explanation: 'A queue stores every order until the order service can process it, so a spike no longer drops work and the two tiers scale independently.',
}

export const MULTI: Extract<Item, { kind: 'multi' }> = {
  id: '2.2-001',
  taskId: '2.2',
  kind: 'multi',
  objectives: ['2.2.14', '2.2.16'],
  services: ['ec2', 'auto-scaling', 'rds'],
  stem: 'The Brightwater storefront runs on EC2 instances in one Availability Zone with a Single-AZ Amazon RDS database. Which changes remove its single points of failure? (Select TWO.)',
  select: 2,
  options: [
    opt('Run the instances in an Auto Scaling group across two Availability Zones behind an Application Load Balancer', true),
    opt('Convert the database to an RDS Multi-AZ deployment', true),
    opt('Move the instances to a larger instance type'),
    opt('Add a read replica in the same Availability Zone'),
    opt('Take a database snapshot every night'),
  ],
  explanation: 'Spreading instances across Availability Zones and adding a Multi-AZ standby means that losing one zone no longer takes the storefront down.',
}

export const ORDER: Extract<Item, { kind: 'order' }> = {
  id: '1.3-001',
  taskId: '1.3',
  kind: 'order',
  objectives: ['1.3.6'],
  services: ['rds', 'kms'],
  stem: 'Put the steps for moving an unencrypted Amazon RDS DB instance to encrypted storage in order.',
  steps: [
    'Take a snapshot of the DB instance',
    'Copy the snapshot with encryption turned on, using an AWS KMS key',
    'Restore a new DB instance from the encrypted snapshot',
    'Point the application at the new DB instance',
  ],
  explanation: 'Encryption can’t be turned on for an existing DB instance, so you encrypt a copy of a snapshot and restore from it.',
}

export const MATCH: Extract<Item, { kind: 'match' }> = {
  id: '4.1-001',
  taskId: '4.1',
  kind: 'match',
  objectives: ['4.1.6'],
  services: ['ebs'],
  stem: 'Match each Brightwater workload to the most cost-effective Amazon EBS volume type.',
  pairs: [
    { prompt: 'Boot volumes for the web servers', answer: 'General Purpose SSD (gp3)' },
    { prompt: 'A database that needs sustained high IOPS with low latency', answer: 'Provisioned IOPS SSD (io2)' },
    { prompt: 'Large clickstream logs read sequentially by a nightly job', answer: 'Throughput Optimized HDD (st1)' },
  ],
  distractors: ['Cold HDD (sc1)'],
  explanation: 'gp3 suits most boot and general volumes, io2 is for IOPS-heavy databases, and st1 is low-cost throughput for large sequential reads.',
}

export const CASE: Extract<Item, { kind: 'case' }> = {
  id: '4.2-001',
  taskId: '4.2',
  kind: 'case',
  scenario:
    'Brightwater Outfitters runs a nightly image-resizing job that can stop and restart at any time, and a steady order API on EC2 around the clock. Bea Kowalski, the FinOps analyst, wants to cut compute costs.',
  parts: [
    {
      kind: 'single',
      objectives: ['4.2.4'],
      stem: 'Which purchasing option runs the nightly job MOST cost-effectively?',
      options: [opt('Spot Instances', true), opt('On-Demand Instances'), opt('Dedicated Hosts'), opt('A 3-year Standard Reserved Instance')],
      explanation: 'An interruptible, restartable job is the classic fit for Spot capacity, which costs much less than On-Demand.',
    },
    {
      kind: 'multi',
      objectives: ['4.2.4', '4.2.15'],
      select: 2,
      stem: 'Which actions lower the cost of the order API? (Select TWO.)',
      options: [
        opt('Buy a Compute Savings Plan for its steady baseline usage', true),
        opt('Rightsize the instances using AWS Compute Optimizer recommendations', true),
        opt('Run the API only on Spot Instances'),
        opt('Move the API to Dedicated Hosts'),
        opt('Turn off Auto Scaling and keep peak capacity running'),
      ],
      explanation: 'A Savings Plan discounts steady usage, and rightsizing stops paying for capacity the API doesn’t use.',
    },
  ],
}

export const FIXTURES: Item[] = [SINGLE, MULTI, ORDER, MATCH, CASE]
