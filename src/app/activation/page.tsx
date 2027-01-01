import type { Metadata } from "next";
import Link from "next/link";
import { Breadcrumbs, PageHeader } from "@/components/PageHeader";
import { BIP54 } from "@/lib/bip54";
import { absoluteUrl } from "@/lib/site";

const title = "BIP54 activation status: signaling, timeline and pool readiness";
const description =
  "Where Bitcoin's Consensus Cleanup soft fork stands: activation method, signaling status, which mining pools already produce BIP54-compatible blocks, and the road to activation.";

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: "/activation" },
  openGraph: {
    type: "article",
    url: absoluteUrl("/activation"),
    title,
    description,
    modifiedTime: BIP54.poolReadiness.asOf,
  },
  twitter: { title, description },
};

const { activation, poolReadiness, milestones } = BIP54;
const pools = [...poolReadiness.pools].sort(
  (a, b) => b.compatibleBlocks - a.compatibleBlocks,
);

const jsonLd = {
  "@context": "https://schema.org",
  "@type": "TechArticle",
  "@id": absoluteUrl("/activation#article"),
  url: absoluteUrl("/activation"),
  headline: title,
  description,
  inLanguage: "en",
  dateModified: poolReadiness.asOf,
  isPartOf: { "@id": absoluteUrl("/#website") },
  about: {
    "@type": "Thing",
    name: BIP54.title,
    sameAs: "https://github.com/bitcoin/bips/blob/master/bip-0054.md",
  },
};

const steps = [
  {
    label: "Specification",
    state: "done",
    detail: `BIP54 merged into bitcoin/bips (2025) and marked ${BIP54.status}.`,
  },
  {
    label: "Implementation",
    state: "progress",
    detail:
      "Bitcoin Core #35793 (rules on regtest, no mainnet activation) is under review. The miner-side rule (#35949) was merged in Sept 2026, and BIP54 runs on signet via Bitcoin Inquisition.",
  },
  {
    label: "Miner readiness",
    state: "progress",
    detail: `~${poolReadiness.weekSharePct}% of blocks already use BIP54-compatible coinbases (7-day average).`,
  },
  {
    label: "Activation method",
    state: "todo",
    detail: activation.method + ". Community discussion ongoing.",
  },
  {
    label: "Signaling",
    state: "todo",
    detail: `${activation.signaling}. Threshold: ${activation.threshold}.`,
  },
  {
    label: "Enforcement",
    state: "todo",
    detail: "Rules enforced on mainnet after a successful activation.",
  },
] as const;

const stateStyle = {
  done: { dot: "bg-success", text: "text-success", label: "Done" },
  progress: { dot: "bg-warning", text: "text-warning", label: "In progress" },
  todo: { dot: "bg-fg-subtle", text: "text-fg-subtle", label: "Not started" },
} as const;

export default function ActivationPage() {
  return (
    <div className="mx-auto max-w-7xl px-5 pt-10 sm:px-8 sm:pt-14">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <Breadcrumbs items={[{ name: "Activation", href: "/activation" }]} />
      <PageHeader
        eyebrow={`Status as of ${poolReadiness.asOf}`}
        title="BIP54 activation status"
        lead="BIP54 is fully specified and implemented, but not yet scheduled for activation on mainnet. No version bit has been assigned and signaling hasn't started. Meanwhile, a large share of miners already produce blocks compatible with its new coinbase rule."
      />

      <dl className="mb-20 flex flex-wrap gap-x-14 gap-y-6">
        <div>
          <dt className="text-[15px] text-fg-subtle">Proposal status</dt>
          <dd className="mt-0.5 font-display text-2xl font-bold">{BIP54.status}</dd>
        </div>
        <div>
          <dt className="text-[15px] text-fg-subtle">Formal signaling</dt>
          <dd className="mt-0.5 font-display text-2xl font-bold text-warning">
            {activation.signaling}
          </dd>
        </div>
        <div>
          <dt className="text-[15px] text-fg-subtle">Compatible blocks, 7-day average</dt>
          <dd className="mt-0.5 font-display text-2xl font-bold text-success">
            ~{poolReadiness.weekSharePct}%
          </dd>
        </div>
      </dl>

      <section className="mb-20 max-w-[50rem]">
        <h2 className="mb-4 font-display text-3xl font-bold">Road to activation</h2>
        <ol className="mt-6 grid">
          {steps.map((step, i) => {
            const s = stateStyle[step.state];
            return (
              <li key={step.label} className="flex gap-5 border-t border-border py-5">
                <span className="w-5 shrink-0 font-display text-lg font-bold text-fg-subtle">{i + 1}</span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span className="text-lg font-semibold text-fg">{step.label}</span>
                    <span className={`flex items-center gap-2 text-[15px] ${s.text}`}>
                      <span className={`h-2 w-2 ${s.dot}`} />
                      {s.label}
                    </span>
                  </div>
                  <p className="mt-1 text-fg-muted">{step.detail}</p>
                </div>
              </li>
            );
          })}
        </ol>
        <p className="mt-5 leading-relaxed text-fg-muted">{activation.note}</p>
      </section>

      <section className="mb-20 max-w-[60rem]">
        <h2 className="font-display text-3xl font-bold">
          Which mining pools are BIP54-ready?
        </h2>
        <p className="mt-2 mb-5 max-w-3xl text-fg-muted">
          These pools have mined coinbases with nLockTime = height − 1, the one
          BIP54 rule that needs miners to change their software. This shows
          readiness, not a vote. Snapshot from {poolReadiness.sourceLabel}; the{" "}
          <Link href="/" className="link">
            dashboard
          </Link>{" "}
          has the live figures.
        </p>
        <div className="scroller overflow-x-auto">
          <table className="w-full min-w-[520px] text-left">
            <thead className="text-[15px] text-fg-subtle">
              <tr className="border-b border-border">
                <th className="py-3.5 pr-4 font-medium">Pool</th>
                <th className="py-3.5 pr-4 font-medium">First compatible block</th>
                <th className="py-3.5 pr-4 text-right font-medium">Compatible blocks</th>
              </tr>
            </thead>
            <tbody>
              {pools.map((pool) => (
                <tr key={pool.name} className="border-b border-border last:border-0">
                  <td className="py-3.5 pr-4 font-medium text-fg">{pool.name}</td>
                  <td className="py-3.5 pr-4 text-fg-muted">
                    <span className="tabular-nums">{pool.firstHeight.toLocaleString("en-US")}</span>{" "}
                    · {pool.firstDate}
                  </td>
                  <td className="py-3.5 pr-4 text-right tabular-nums text-fg">
                    {pool.compatibleBlocks.toLocaleString("en-US")}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="mb-20 max-w-[50rem]">
        <h2 className="mb-4 font-display text-3xl font-bold">History</h2>
        <ol className="mt-6 grid gap-7 border-l-2 border-border-strong pl-6">
          {milestones.map((m) => (
            <li key={m.year}>
              <p className="text-[15px] text-accent-text">{m.year}</p>
              <p className="text-lg font-semibold text-fg">{m.label}</p>
              <p className="mt-1 text-fg-muted">{m.detail}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="max-w-[50rem]">
        <h2 className="mb-3 font-display text-3xl font-bold">How activation could work</h2>
        <p className="mb-4 text-lg leading-[1.7] text-fg-muted">
          Earlier Bitcoin soft forks such as SegWit and Taproot were activated
          with version-bit signaling: miners set a bit in the block header, and
          once enough blocks in a 2,016-block period signal (90–95% in past
          deployments), the new rules lock in and are enforced after a grace
          period. BIP54 will probably follow a similar route, but the exact
          parameters, and whether to use BIP9, BIP8 or a variant like Speedy
          Trial, are still being discussed.
        </p>
        <p className="text-lg leading-[1.7] text-fg-muted">
          Common questions about timing and who must upgrade are answered in
          the{" "}
          <Link href="/faq" className="link">
            BIP54 FAQ
          </Link>
          .
        </p>
      </section>
    </div>
  );
}
