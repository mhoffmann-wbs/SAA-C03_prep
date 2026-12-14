// Encryption and keys: a step-by-step walkthrough of envelope encryption with
// AWS KMS (where each item lives at each step), an illustrative S3 Bucket Key
// request count, and a rule that maps requirement traits to a key type.
import { z } from "zod";

const nonEmpty = z.string().trim().min(1);
const id = z.string().regex(/^[a-z][a-z0-9-]*$/);

export const ITEMS = [
  "kms-key",
  "plaintext-key",
  "encrypted-key",
  "plaintext-data",
  "encrypted-data",
] as const;
export type Item = (typeof ITEMS)[number];

export const PLACES = ["kms", "memory", "storage"] as const;
export type Place = (typeof PLACES)[number];

export const OPTIONS = [
  "aws-owned",
  "aws-managed",
  "customer-managed",
  "multi-region",
  "custom-key-store",
  "cloudhsm",
] as const;
export type Option = (typeof OPTIONS)[number];

export const TRAITS = [
  "audit",
  "policy",
  "rotation",
  "share",
  "cross-region",
  "hsm",
  "kms-api",
] as const;
export type Trait = (typeof TRAITS)[number];

const holds = z.object({
  kms: z.array(z.enum(ITEMS)),
  memory: z.array(z.enum(ITEMS)),
  storage: z.array(z.enum(ITEMS)),
});
export type Holds = z.infer<typeof holds>;

export const paramsSchema = z.object({
  items: z
    .array(z.object({ id: z.enum(ITEMS), label: nonEmpty }))
    .length(ITEMS.length),
  steps: z
    .array(
      z.object({
        id,
        phase: z.enum(["encrypt", "decrypt"]),
        title: nonEmpty,
        text: nonEmpty,
        /** KMS API calls that CloudTrail records at this step. */
        calls: z.array(nonEmpty),
        holds,
        /** What happens instead when the caller is not allowed kms:Decrypt. */
        denied: z.object({ text: nonEmpty, holds }).optional(),
      }),
    )
    .min(6),
  /** Illustrative: uploads in a month and the most the request count can drop with Bucket Keys. */
  bucketKeys: z.object({
    uploads: z.number().int().positive(),
    reduction: z.number().gt(0).lt(1),
  }),
  options: z
    .array(z.object({ id: z.enum(OPTIONS), label: nonEmpty, gets: nonEmpty }))
    .length(OPTIONS.length),
  traits: z
    .array(z.object({ id: z.enum(TRAITS), label: nonEmpty }))
    .length(TRAITS.length),
  needs: z
    .array(
      z.object({
        id,
        text: nonEmpty,
        traits: z.array(z.enum(TRAITS)),
        answer: z.enum(OPTIONS),
        why: nonEmpty,
      }),
    )
    .min(8),
});

export type EncryptionParams = z.infer<typeof paramsSchema>;
export type Step = EncryptionParams["steps"][number];

/** What the learner sees at a step: where items are, the text, and the KMS outcome. */
export function viewStep(
  step: Step,
  decryptAllowed: boolean,
): {
  text: string;
  holds: Holds;
  calls: { name: string; outcome: "ok" | "denied" }[];
} {
  const denied = !decryptAllowed && step.denied !== undefined;
  return {
    text: denied ? step.denied!.text : step.text,
    holds: denied ? step.denied!.holds : step.holds,
    calls: step.calls.map((name) => ({
      name,
      outcome: !decryptAllowed && name === "Decrypt" ? "denied" : "ok",
    })),
  };
}

/** KMS requests for a month of S3 uploads, with and without a Bucket Key (illustrative). */
export function kmsRequests(
  p: EncryptionParams["bucketKeys"],
  bucketKey: boolean,
): number {
  return bucketKey ? Math.ceil(p.uploads * (1 - p.reduction)) : p.uploads;
}

/**
 * The key type a set of requirements points to. Needing HSMs you administer
 * means CloudHSM, or a KMS custom key store when AWS services must keep using
 * the KMS API. A second Region that must decrypt locally needs a Multi-Region
 * key. Control of the key policy, a rotation schedule or another account's use
 * needs a customer managed key. Seeing and auditing a key with no control is an
 * AWS managed key. With no requirements, the AWS owned key is enough.
 */
export function recommend(traits: readonly Trait[]): Option {
  const has = (t: Trait) => traits.includes(t);
  if (has("hsm")) return has("kms-api") ? "custom-key-store" : "cloudhsm";
  if (has("cross-region")) return "multi-region";
  if (has("policy") || has("rotation") || has("share"))
    return "customer-managed";
  if (has("audit")) return "aws-managed";
  return "aws-owned";
}
