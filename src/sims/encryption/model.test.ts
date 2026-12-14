import { describe, expect, it } from "vitest";
import data from "../../content/sims/encryption.json";
import {
  OPTIONS,
  PLACES,
  TRAITS,
  kmsRequests,
  paramsSchema,
  recommend,
  viewStep,
} from "./model";

const params = paramsSchema.parse(data.params);

describe("envelope encryption walkthrough", () => {
  it.each([true, false])(
    "never stores the plaintext data key, and the KMS key never leaves KMS (decrypt allowed: %s)",
    (allowed) => {
      for (const step of params.steps) {
        const v = viewStep(step, allowed);
        expect(v.holds.storage, step.id).not.toContain("plaintext-key");
        expect(v.holds.storage, step.id).not.toContain("plaintext-data");
        expect(v.holds.memory, step.id).not.toContain("kms-key");
        expect(v.holds.storage, step.id).not.toContain("kms-key");
        expect(v.holds.kms, step.id).toEqual(["kms-key"]);
      }
    },
  );

  it("ends encryption with only the encrypted key and encrypted data in storage, and no plaintext key left", () => {
    const last = viewStep(
      params.steps.filter((s) => s.phase === "encrypt").at(-1)!,
      true,
    );
    expect([...last.holds.storage].sort()).toEqual([
      "encrypted-data",
      "encrypted-key",
    ]);
    expect(last.holds.memory).not.toContain("plaintext-key");
  });

  it("gets the plaintext key only from a Decrypt call, and discards it at the end", () => {
    const dec = params.steps.filter((s) => s.phase === "decrypt");
    const first = dec.findIndex((s) =>
      viewStep(s, true).holds.memory.includes("plaintext-key"),
    );
    expect(dec[first]!.calls).toContain("Decrypt");
    expect(viewStep(dec.at(-1)!, true).holds.memory).not.toContain(
      "plaintext-key",
    );
  });

  it("creates the data key only through GenerateDataKey", () => {
    const enc = params.steps.filter((s) => s.phase === "encrypt");
    const first = enc.findIndex((s) =>
      s.holds.memory.includes("plaintext-key"),
    );
    expect(enc[first]!.calls).toEqual(["GenerateDataKey"]);
    expect(params.steps.flatMap((s) => s.calls).sort()).toEqual([
      "Decrypt",
      "GenerateDataKey",
    ]);
  });

  it("keeps the data unreadable and the key out of reach when kms:Decrypt is denied", () => {
    const dec = params.steps.filter((s) => s.phase === "decrypt");
    for (const s of dec) {
      const v = viewStep(s, false);
      expect(v.holds.memory, s.id).not.toContain("plaintext-key");
      expect(v.holds.memory, s.id).not.toContain("plaintext-data");
    }
    expect(
      viewStep(
        dec.find((s) => s.calls.includes("Decrypt"))!,
        false,
      ).calls,
    ).toEqual([{ name: "Decrypt", outcome: "denied" }]);
  });

  it("uses only known places and lets every item appear somewhere", () => {
    expect(PLACES).toEqual(["kms", "memory", "storage"]);
    const seen = new Set(
      params.steps.flatMap((s) => Object.values(s.holds).flat()),
    );
    expect(seen.size).toBe(5);
  });

  it("cuts KMS requests with a Bucket Key", () => {
    expect(kmsRequests(params.bucketKeys, true)).toBeLessThan(
      kmsRequests(params.bucketKeys, false) / 50,
    );
  });
});

describe("key type picker", () => {
  it("follows the lesson", () => {
    expect(recommend([])).toBe("aws-owned");
    expect(recommend(["audit"])).toBe("aws-managed");
    for (const t of ["policy", "rotation", "share"] as const)
      expect(recommend(["audit", t])).toBe("customer-managed");
    expect(recommend(["cross-region", "policy"])).toBe("multi-region");
    expect(recommend(["hsm"])).toBe("cloudhsm");
    expect(recommend(["hsm", "kms-api", "policy"])).toBe("custom-key-store");
  });

  it("gives every need the option its traits lead to, and uses every option", () => {
    expect(
      params.needs
        .filter((n) => recommend(n.traits) !== n.answer)
        .map((n) => n.id),
    ).toEqual([]);
    expect(new Set(params.needs.map((n) => n.answer)).size).toBe(
      OPTIONS.length,
    );
  });

  it("lists options and traits in the model order", () => {
    expect(params.options.map((o) => o.id)).toEqual([...OPTIONS]);
    expect(params.traits.map((t) => t.id)).toEqual([...TRAITS]);
  });

  it("states the rotation facts in the data", () => {
    const text = JSON.stringify(params.options);
    expect(text).toContain("yearly");
    expect(text).toContain("90 to 2,560 days");
  });
});
