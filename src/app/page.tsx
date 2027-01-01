import Link from "next/link";
import { AttackTheater } from "@/components/AttackTheater";
import { BlockChainStrip } from "@/components/BlockChainStrip";
import { ChainProvider } from "@/components/ChainProvider";
import { HeroChain, HeroCount } from "@/components/HeroChain";
import { LivePoolReadiness } from "@/components/LivePoolReadiness";
import { BIP54 } from "@/lib/bip54";
import { POOL_READINESS_FALLBACK } from "@/lib/pool-readiness";
import { TOPICS } from "@/lib/topics";
import { absoluteUrl } from "@/lib/site";

const jsonLd = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "TechArticle",
      "@id": absoluteUrl("/#article"),
      url: absoluteUrl("/"),
      headline: "BIP54 Consensus Cleanup: status, readiness and what it fixes",
      description:
        "Overview of BIP54, the four consensus weaknesses it fixes, its activation status, and how many mainnet blocks already carry BIP54-compatible coinbases.",
      inLanguage: "en",
      dateModified: BIP54.poolReadiness.asOf,
      about: {
        "@type": "Thing",
        name: BIP54.title,
        sameAs: "https://github.com/bitcoin/bips/blob/master/bip-0054.md",
      },
      citation: BIP54.resources.map((resource) => ({
        "@type": "CreativeWork",
        name: resource.title,
        url: resource.href,
      })),
    },
    {
      "@type": "Dataset",
      "@id": absoluteUrl("/#pool-readiness"),
      name: "Mining pools with BIP54-compatible coinbases",
      description:
        "Per-pool first block height, date and all-time count of mainnet coinbase transactions with nLockTime = height − 1, plus the share of recent blocks.",
      inLanguage: "en",
      temporalCoverage: `2026-02-19/${BIP54.poolReadiness.asOf}`,
      dateModified: BIP54.poolReadiness.asOf,
      isAccessibleForFree: true,
      license: "https://opensource.org/licenses/MIT",
      sameAs: BIP54.poolReadiness.chartHref,
      creator: {
        "@type": "Organization",
        name: BIP54.poolReadiness.sourceLabel,
        url: BIP54.poolReadiness.sourceHref,
      },
      distribution: [
        {
          "@type": "DataDownload",
          encodingFormat: "text/csv",
          contentUrl: BIP54.poolReadiness.poolsHref,
        },
      ],
    },
  ],
};

export default function DashboardPage() {
  return (
    <ChainProvider>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      <section className="relative overflow-hidden bg-stage lg:min-h-[calc(100svh-4rem)]">
        <div className="absolute inset-x-0 bottom-0 h-[46svh] lg:inset-0 lg:h-full">
          <HeroChain />
        </div>
        <div className="pointer-events-none relative mx-auto flex max-w-7xl flex-col justify-center px-5 pb-[46svh] pt-14 sm:px-8 lg:min-h-[calc(100svh-4rem)] lg:py-20">
          <div className="max-w-[38rem]">
            <h1 className="text-balance font-display text-[2.9rem] font-extrabold leading-[0.98] sm:text-7xl">
              BIP54 closes four old holes in Bitcoin
            </h1>
            <p className="mt-7 max-w-[34rem] text-lg leading-relaxed text-fg-muted sm:text-xl sm:leading-relaxed">
              They have been in the consensus rules for years. The Consensus
              Cleanup is a soft fork proposal that fixes them together. Watch
              each attack happen in 3D, then watch it fail.
            </p>
            <div className="pointer-events-auto mt-9 flex flex-wrap gap-3">
              <a href="#attacks" className="btn-primary">
                Watch the attacks
              </a>
              <a
                href="https://github.com/bitcoin/bips/blob/master/bip-0054.md"
                target="_blank"
                rel="noopener noreferrer"
                className="btn-quiet"
              >
                Read the BIP
              </a>
            </div>
            <p className="mt-10 max-w-md text-[15px] leading-relaxed text-success">
              <HeroCount />
            </p>
          </div>
        </div>
      </section>

      <section id="attacks" className="pt-20 sm:pt-28">
        <div className="mx-auto mb-10 max-w-7xl px-5 sm:px-8">
          <h2 className="max-w-3xl text-balance font-display text-4xl font-extrabold leading-[1.05] sm:text-5xl">
            Same attack, two sets of rules
          </h2>
          <p className="mt-4 max-w-[62ch] text-lg text-fg-muted">
            Both sides run the same moment. One follows today&apos;s rules, the
            other has BIP54 switched on.
          </p>
        </div>
        <AttackTheater />
      </section>

      <div className="mx-auto max-w-7xl px-5 sm:px-8">
        <LivePoolReadiness initial={POOL_READINESS_FALLBACK} />
        <BlockChainStrip />

        <section className="pt-24 sm:pt-32">
          <h2 className="font-display text-4xl font-extrabold sm:text-5xl">
            The four fixes
          </h2>
          <div className="mt-10">
            {BIP54.fixes.map((fix) => {
              const topic = TOPICS.find((t) => t.fixId === fix.id);
              return (
                <article
                  key={fix.id}
                  className="grid gap-x-12 gap-y-5 border-t border-border py-9 lg:grid-cols-[1fr_1fr_1fr]"
                >
                  <div>
                    <h3 className="font-display text-2xl font-bold">
                      {fix.name}
                    </h3>
                    <p className="mt-4 flex flex-wrap gap-x-5 gap-y-1">
                      {topic ? (
                        <Link href={`/${topic.slug}`} className="link">
                          Full explanation
                        </Link>
                      ) : null}
                      <Link
                        href={`/simulator?scenario=${fix.id}`}
                        className="link"
                      >
                        Simulate it
                      </Link>
                    </p>
                  </div>
                  <div>
                    <p className="mb-1 font-semibold text-danger">The risk</p>
                    <p className="text-fg-muted">{fix.impact}</p>
                  </div>
                  <div>
                    <p className="mb-1 font-semibold text-success">
                      BIP54&apos;s rule
                    </p>
                    <p className="text-fg-muted">{fix.fix}</p>
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        <section className="pt-24 sm:pt-32">
          <h2 className="font-display text-4xl font-extrabold sm:text-5xl">
            How it got here
          </h2>
          <ol
            tabIndex={0}
            aria-label="Timeline"
            className="scroller -mx-5 mt-10 flex snap-x scroll-px-5 overflow-x-auto px-5 pb-6 sm:-mx-8 sm:scroll-px-8 sm:px-8"
          >
            {BIP54.milestones.map((m, i) => {
              const last = i === BIP54.milestones.length - 1;
              return (
                <li
                  key={m.year}
                  className="w-[17.5rem] shrink-0 snap-start pr-8"
                >
                  <div className="relative mb-5 h-3">
                    <span
                      aria-hidden
                      className={`absolute left-0 top-[5px] h-0.5 bg-border-strong ${last ? "w-3" : "-right-8"}`}
                    />
                    <span
                      aria-hidden
                      className={`absolute left-0 top-0 h-3 w-3 ${last ? "bg-accent" : "bg-fg-subtle"}`}
                    />
                  </div>
                  <p className="text-[15px] text-accent-text">{m.year}</p>
                  <p className="mt-1 text-lg font-semibold">{m.label}</p>
                  <p className="mt-2 text-[15px] leading-relaxed text-fg-muted">
                    {m.detail}
                  </p>
                </li>
              );
            })}
          </ol>
        </section>

        <section className="pt-24 sm:pt-32">
          <h2 className="font-display text-4xl font-extrabold sm:text-5xl">
            Go to the source
          </h2>
          <ul className="mt-10 grid gap-x-12 md:grid-cols-2">
            {BIP54.resources.map((r) => (
              <li key={r.href} className="border-t border-border">
                <a
                  href={r.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group block py-5"
                >
                  <span className="font-semibold group-hover:text-accent-text">
                    {r.title}{" "}
                    <span aria-hidden className="text-fg-subtle">
                      ↗
                    </span>
                  </span>
                  <span className="mt-1 block text-[15px] text-fg-muted">
                    {r.description}
                  </span>
                </a>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </ChainProvider>
  );
}
