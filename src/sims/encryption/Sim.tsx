import { useState } from "react";
import { Illustrative, Panel, Placement, Stat } from "../ui";
import {
  type EncryptionParams,
  type Place,
  type Trait,
  kmsRequests,
  recommend,
  viewStep,
} from "./model";

const PLACE_LABEL: Record<Place, string> = {
  kms: "Inside KMS",
  memory: "The app's memory",
  storage: "Storage (S3)",
};

export default function EncryptionSim({
  params,
}: {
  params: EncryptionParams;
}) {
  return (
    <div className="space-y-6">
      <Walkthrough params={params} />
      <BucketKeys params={params} />
      <Picker params={params} />
      <Placement
        title="Place Brightwater's key needs"
        noun="needs"
        options={params.options}
        cards={params.needs}
      />
    </div>
  );
}

function Walkthrough({ params }: { params: EncryptionParams }) {
  const [index, setIndex] = useState(0);
  const [allowed, setAllowed] = useState(true);
  const step = params.steps[index]!;
  const view = viewStep(step, allowed);
  const label = (id: string) => params.items.find((i) => i.id === id)!.label;

  return (
    <Panel title="Envelope encryption, step by step">
      <label className="mb-3 flex items-start gap-2 text-sm">
        <input
          type="checkbox"
          checked={!allowed}
          onChange={(e) => setAllowed(!e.target.checked)}
          className="mt-1 accent-brand"
        />
        <span>The reading role has no kms:Decrypt permission on the key</span>
      </label>
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={index === 0}
          onClick={() => setIndex(index - 1)}
          className="rounded border border-slate-300 px-3 py-1 text-sm disabled:opacity-40"
        >
          Back
        </button>
        <button
          type="button"
          disabled={index === params.steps.length - 1}
          onClick={() => setIndex(index + 1)}
          className="rounded border border-brand bg-brand px-3 py-1 text-sm text-chalk disabled:opacity-40"
        >
          Next
        </button>
        <p className="text-sm text-slate-600">
          Step {index + 1} of {params.steps.length} (
          {step.phase === "encrypt" ? "writing" : "reading"})
        </p>
      </div>
      <div aria-live="polite" className="mt-3 space-y-3">
        <p className="font-semibold">{step.title}</p>
        <p>{view.text}</p>
        <div className="grid gap-3 md:grid-cols-3">
          {(["kms", "memory", "storage"] as const).map((place) => (
            <div
              key={place}
              className="rounded border border-slate-200 p-3 text-sm"
            >
              <p className="mb-1 text-xs uppercase tracking-wide text-slate-500">
                {PLACE_LABEL[place]}
              </p>
              <ul
                aria-label={`${PLACE_LABEL[place]} holds`}
                className="space-y-1"
              >
                {view.holds[place].length === 0 && (
                  <li className="text-slate-400">Nothing</li>
                )}
                {view.holds[place].map((i) => (
                  <li key={i}>{label(i)}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <p className="text-sm">
          <span className="text-slate-500">CloudTrail records:</span>{" "}
          {view.calls.length === 0
            ? "no KMS call at this step"
            : view.calls
                .map(
                  (c) =>
                    `${c.name} (${c.outcome === "ok" ? "allowed" : "AccessDenied"})`,
                )
                .join(", ")}
        </p>
      </div>
    </Panel>
  );
}

function BucketKeys({ params }: { params: EncryptionParams }) {
  const [on, setOn] = useState(false);
  const b = params.bucketKeys;
  return (
    <Panel title="Too many KMS requests? S3 Bucket Keys">
      <p className="mb-3 text-sm text-slate-600">
        With SSE-KMS, S3 normally asks KMS for a data key for each object. With
        a Bucket Key, S3 gets a short-lived bucket-level key from KMS and makes
        the data keys for new objects itself. The application doesn't change.
      </p>
      <label className="flex items-start gap-2">
        <input
          type="checkbox"
          checked={on}
          onChange={(e) => setOn(e.target.checked)}
          className="mt-1 accent-brand"
        />
        <span>Turn on the S3 Bucket Key</span>
      </label>
      <div className="mt-3 grid grid-cols-2 gap-3" aria-live="polite">
        <Stat
          label="Uploads a month"
          value={b.uploads.toLocaleString("en-US")}
        />
        <Stat
          label="KMS requests"
          value={kmsRequests(b, on).toLocaleString("en-US")}
        />
      </div>
      <div className="mt-3">
        <Illustrative>
          Illustrative numbers: the lesson says Bucket Keys can cut KMS request
          costs by up to {Math.round(b.reduction * 100)} percent. Your saving
          depends on the workload. Bucket Keys aren't supported for DSSE-KMS.
        </Illustrative>
      </div>
    </Panel>
  );
}

function Picker({ params }: { params: EncryptionParams }) {
  const [traits, setTraits] = useState<Trait[]>([]);
  const rec = recommend(traits);
  const toggle = (id: Trait) =>
    setTraits((t) => (t.includes(id) ? t.filter((x) => x !== id) : [...t, id]));
  return (
    <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
      <Panel title="What must the key do?">
        <fieldset className="space-y-3">
          <legend className="sr-only">Key requirements</legend>
          {params.traits.map((t) => (
            <label key={t.id} className="flex items-start gap-2">
              <input
                type="checkbox"
                checked={traits.includes(t.id)}
                onChange={() => toggle(t.id)}
                className="mt-1 accent-brand"
              />
              <span>{t.label}</span>
            </label>
          ))}
        </fieldset>
        <p
          role="status"
          className="mt-4 rounded border border-brand bg-brand/10 p-3"
        >
          Best fit:{" "}
          <strong>{params.options.find((o) => o.id === rec)!.label}</strong>
        </p>
      </Panel>
      <Panel title="The key types">
        <ul className="space-y-2">
          {params.options.map((o) => (
            <li
              key={o.id}
              aria-current={o.id === rec ? "true" : undefined}
              className={`rounded border p-3 text-sm ${o.id === rec ? "border-brand bg-brand/10" : "border-slate-200"}`}
            >
              <p className="font-semibold">{o.label}</p>
              <p>{o.gets}</p>
            </li>
          ))}
        </ul>
      </Panel>
    </div>
  );
}
