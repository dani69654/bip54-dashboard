"use client";

import { useEffect, useState } from "react";
import { BIP54 } from "@/lib/bip54";
import {
  fetchPoolReadinessLive,
  type PoolReadiness,
} from "@/lib/pool-readiness";

type Status = "loading" | "live" | "fallback";

export function LivePoolReadiness({
  initial,
}: {
  initial: PoolReadiness;
}) {
  const [readiness, setReadiness] = useState(initial);
  const [status, setStatus] = useState<Status>("loading");

  useEffect(() => {
    const controller = new AbortController();

    fetchPoolReadinessLive(controller.signal)
      .then((live) => {
        setReadiness(live);
        setStatus("live");
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        console.warn("BIP54 pool readiness live fetch failed:", error);
        setStatus("fallback");
      });

    return () => controller.abort();
  }, []);

  const total = readiness.pools.reduce((n, pool) => n + pool.compatibleBlocks, 0);
  const most = Math.max(1, ...readiness.pools.map((p) => p.compatibleBlocks));
  const share = readiness.weekSharePct;

  return (
    <section className="pt-28 sm:pt-36">
      <div className="grid items-center gap-x-20 gap-y-12 lg:grid-cols-[1fr_1.1fr]">
        <div>
          <h2 className="text-balance font-display text-4xl font-extrabold leading-[1.05] sm:text-5xl">
            <span className="text-success">{share} in 100</span> blocks were
            BIP54-ready in the last week of data
          </h2>
          <p className="mt-6 max-w-[58ch] text-lg text-fg-muted">
            Their miners set the coinbase nLockTime to the block height minus
            one, the only BIP54 rule that asks miners to change what they
            produce.
          </p>
          <p className="mt-4 max-w-[58ch] text-lg text-fg-muted">
            <strong className="font-semibold text-fg">
              This is not a vote for activation.
            </strong>{" "}
            Formal signaling hasn&apos;t started and no version bit has been
            assigned.
          </p>
          <p className="mt-6 text-[15px]">
            <StatusText status={status} asOf={readiness.asOf} /> Source:{" "}
            <a
              href={readiness.chartHref}
              target="_blank"
              rel="noopener noreferrer"
              className="link"
            >
              {readiness.sourceLabel}
            </a>
          </p>
        </div>
        <div
          role="img"
          aria-label={`${share} of 100 squares lit: the 7-day average share of blocks with a BIP54-compatible coinbase`}
          className="grid w-full max-w-[34rem] grid-cols-10 gap-1.5 sm:gap-2 lg:justify-self-end"
        >
          {Array.from({ length: 100 }, (_, i) => (
            <span
              key={i}
              className={`aspect-square rounded-[3px] transition-colors duration-700 ${
                i < share ? "bg-success" : "bg-bg-muted"
              }`}
              style={{ transitionDelay: `${i * 8}ms` }}
            />
          ))}
        </div>
      </div>

      <dl className="mt-20 grid gap-x-12 gap-y-8 border-t border-border pt-8 sm:grid-cols-2 lg:grid-cols-4">
        <Fact
          label="Specification"
          value={BIP54.status}
          detail="Text and rationale are final in bitcoin/bips."
          tone="text-success"
        />
        <Fact
          label="Bitcoin Core"
          value="Under review"
          detail="Validation rules are in PR #35793. The miner side (#35949) was merged in September 2026."
          tone="text-warning"
        />
        <Fact
          label="Signaling"
          value={BIP54.activation.signaling}
          detail={`Method: ${BIP54.activation.method.toLowerCase()}. Threshold: ${BIP54.activation.threshold}.`}
          tone="text-warning"
        />
        <Fact
          label="Authors"
          value={BIP54.author}
          detail={`With ${BIP54.coAuthor}, who wrote the 2019 draft.`}
          tone="text-fg"
        />
      </dl>

      <div className="pt-20">
        <h3 className="font-display text-3xl font-bold sm:text-4xl">
          Who is ready
        </h3>
        <p className="mt-3 max-w-[65ch] text-fg-muted">
          {total.toLocaleString("en-US")} compatible blocks so far. Only
          coinbases whose nLockTime is exactly the height minus one are counted.
        </p>
        <div className="scroller mt-7 overflow-x-auto">
          <table className="w-full min-w-[44rem] border-collapse text-left">
            <caption className="sr-only">
              Mining pools with BIP54-compatible coinbases as of {readiness.asOf}
            </caption>
            <thead>
              <tr className="text-[15px] text-fg-subtle">
                <th scope="col" className="w-44 py-2 pr-4 font-normal">Pool</th>
                <th scope="col" className="py-2 pr-4 font-normal">
                  Compatible blocks
                </th>
                <th scope="col" className="w-52 py-2 pr-4 font-normal">
                  First one
                </th>
                <th scope="col" className="w-72 py-2 font-normal">Note</th>
              </tr>
            </thead>
            <tbody>
              {readiness.pools.map((pool) => (
                <tr key={pool.name} className="border-t border-border">
                  <th scope="row" className="py-3.5 pr-4 font-semibold">
                    {pool.name}
                  </th>
                  <td className="py-3.5 pr-6">
                    <span className="flex items-center gap-3">
                      <span
                        className="animate-bar-grow h-3.5 min-w-[3px] rounded-r-[3px] bg-success"
                        style={{
                          width: `calc((100% - 4.5rem) * ${pool.compatibleBlocks / most})`,
                        }}
                      />
                      <span className="tabular-nums">
                        {pool.compatibleBlocks.toLocaleString("en-US")}
                      </span>
                    </span>
                  </td>
                  <td className="py-3.5 pr-4 text-[15px] tabular-nums text-fg-muted">
                    {pool.firstHeight.toLocaleString("en-US")},{" "}
                    <time dateTime={pool.firstDate}>{pool.firstDate}</time>
                  </td>
                  <td className="py-3.5 text-[15px] leading-snug text-fg-muted">
                    {pool.note}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-5 max-w-[80ch] text-[15px] text-fg-subtle">
          {readiness.recentShareNote}{" "}
          <a
            href={readiness.poolsHref}
            target="_blank"
            rel="noopener noreferrer"
            className="link"
          >
            Raw pool data (CSV)
          </a>
        </p>
      </div>
    </section>
  );
}

function StatusText({ status, asOf }: { status: Status; asOf: string }) {
  if (status === "live")
    return <span className="text-success">Live data, {asOf}.</span>;
  if (status === "fallback")
    return <span className="text-warning">Saved snapshot from {asOf}.</span>;
  return <span className="text-fg-subtle">Updating…</span>;
}

function Fact({
  label,
  value,
  detail,
  tone,
}: {
  label: string;
  value: string;
  detail: string;
  tone: string;
}) {
  return (
    <div>
      <dt className="text-[15px] text-fg-subtle">{label}</dt>
      <dd className={`mt-1 font-display text-2xl font-bold ${tone}`}>{value}</dd>
      <dd className="mt-2 text-[15px] leading-relaxed text-fg-muted">{detail}</dd>
    </div>
  );
}
