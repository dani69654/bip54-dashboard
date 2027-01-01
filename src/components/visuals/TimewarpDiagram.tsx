"use client";

import { useState } from "react";

type Mode = "honest" | "attack" | "bip54";

const PERIODS = 3;
const PER = 6; // blocks drawn per period (stand-in for 2,016)
const GRACE = 0.5; // BIP54 2-hour grace, in diagram units
const FUTURE = 0.5; // max-future limit (+2 h vs real time), in diagram units
const CRAWL = 0.15; // attacker's minimal per-block timestamp increase

type Series = { ts: number[]; difficulty: number[] };

/**
 * Illustrative timestamps (y) per block (x); real time is y = x.
 * Attack: timestamps crawl just above median-time-past, the last block of
 * each period is set to the max allowed future time, and the next period
 * restarts back at the crawl. Each period looks far longer than it was.
 * BIP54: a period's first block may be at most GRACE below the previous
 * block, so the restart can't go back and there is no gap left to exploit.
 */
function series(mode: Mode): Series {
  if (mode === "honest") {
    return {
      ts: Array.from({ length: N }, (_, i) => i),
      difficulty: [1, 1, 1],
    };
  }
  const ts: number[] = [];
  let crawl = 0;
  for (let p = 0; p < PERIODS; p++) {
    for (let k = 0; k < PER; k++) {
      const i = p * PER + k;
      if (k === PER - 1) {
        ts.push(i + FUTURE);
      } else if (k === 0 && p > 0 && mode === "bip54") {
        crawl = Math.max(crawl + CRAWL, ts[i - 1] - GRACE);
        ts.push(crawl);
      } else {
        crawl = i === 0 ? 0 : crawl + CRAWL;
        ts.push(crawl);
      }
    }
  }
  if (mode === "bip54") {
    // With periods linked, the only slack left is the 2-hour grace window:
    // a fraction of a percent per period on mainnet.
    return { ts, difficulty: [1, 0.995, 0.99] };
  }
  const difficulty = [1];
  for (let p = 0; p < PERIODS - 1; p++) {
    const measured = ts[p * PER + PER - 1] - ts[p * PER];
    difficulty.push(difficulty[p] * Math.min(1, (PER - 1) / measured));
  }
  return { ts, difficulty };
}

const MODES: { id: Mode; label: string }[] = [
  { id: "honest", label: "Honest" },
  { id: "attack", label: "Timewarp attack" },
  { id: "bip54", label: "BIP54 on" },
];

const CAPTIONS: Record<Mode, string> = {
  honest:
    "Timestamps follow real time. Each period takes the expected two weeks, so difficulty stays put.",
  attack:
    "The attacker keeps timestamps low, then pushes the last block of each period far ahead. Each period looks too slow, so difficulty drops. The next period restarts in the past, because nothing links it to the previous block.",
  bip54:
    "The first block of a period may be at most 2 hours earlier than the block before it. The attacker can't jump back, so inflating one period's end just pushes every later timestamp ahead, and difficulty can't be driven down.",
};

const W = 600;
const H = 320;
const PAD = { l: 40, r: 16, t: 20, b: 105 };
const N = PERIODS * PER;

export function TimewarpDiagram() {
  const [mode, setMode] = useState<Mode>("attack");
  const { ts, difficulty } = series(mode);
  const honest = series("honest").ts;
  const maxY = Math.max(...series("attack").ts, ...honest) + 3;

  const plotH = H - PAD.t - PAD.b;
  const x = (i: number) => PAD.l + (i / (N - 1)) * (W - PAD.l - PAD.r);
  const y = (v: number) => PAD.t + plotH - (v / maxY) * plotH;
  const line = (vals: number[]) =>
    vals
      .map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`)
      .join(" ");

  const tone =
    mode === "honest"
      ? "var(--success)"
      : mode === "attack"
        ? "var(--danger)"
        : "var(--accent)";
  const barTop = H - PAD.b + 38;
  const barMax = 44;

  return (
    <figure className="surface my-10 overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3 sm:px-5">
        <p className="font-mono text-xs uppercase tracking-[0.2em] text-fg-subtle">
          Interactive · block timestamps
        </p>
        <div
          role="tablist"
          aria-label="Scenario"
          className="flex flex-wrap gap-1"
        >
          {MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              role="tab"
              aria-selected={mode === m.id}
              onClick={() => setMode(m.id)}
              className={`rounded-full px-3 py-1 text-xs transition-colors sm:text-sm ${
                mode === m.id
                  ? "bg-accent-soft text-accent-text"
                  : "text-fg-muted hover:text-fg"
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>
      </div>

      <div className="p-3 sm:p-5">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          role="img"
          aria-label="Block timestamps across three difficulty periods, and the resulting difficulty"
          className="h-auto w-full"
        >
          {/* period boundaries */}
          {Array.from({ length: PERIODS }, (_, p) => (
            <g key={p}>
              <rect
                x={x(p * PER) - 8}
                y={PAD.t}
                width={x(p * PER + PER - 1) - x(p * PER) + 16}
                height={plotH}
                rx={6}
                fill="var(--bg-muted)"
                opacity={0.6}
              />
              <text
                x={(x(p * PER) + x(p * PER + PER - 1)) / 2}
                y={PAD.t + 16}
                textAnchor="middle"
                fontSize={13}
                fill="var(--fg-subtle)"
              >
                Period {p + 1}
              </text>
            </g>
          ))}

          {/* real time reference */}
          <path
            d={line(honest)}
            fill="none"
            stroke="var(--fg-subtle)"
            strokeDasharray="4 5"
            strokeWidth={1.5}
          />
          <text
            x={x(8.5)}
            y={y(8.5) - 10}
            textAnchor="middle"
            fontSize={12}
            fill="var(--fg-subtle)"
          >
            real time
          </text>

          {/* BIP54 grace band under each period start */}
          {mode === "bip54" &&
            Array.from({ length: PERIODS - 1 }, (_, p) => {
              const i = (p + 1) * PER;
              const prev = ts[i - 1];
              return (
                <rect
                  key={p}
                  x={x(i) - 10}
                  y={y(prev)}
                  width={20}
                  height={y(prev - GRACE) - y(prev)}
                  fill="var(--success)"
                  opacity={0.25}
                  rx={3}
                />
              );
            })}

          {/* backward jumps in attack mode */}
          {mode === "attack" &&
            Array.from({ length: PERIODS - 1 }, (_, p) => {
              const i = (p + 1) * PER;
              return (
                <line
                  key={p}
                  x1={x(i - 1)}
                  y1={y(ts[i - 1])}
                  x2={x(i)}
                  y2={y(ts[i])}
                  stroke="var(--danger)"
                  strokeWidth={2.5}
                  strokeDasharray="2 4"
                />
              );
            })}

          <path
            d={
              mode === "attack"
                ? ts
                    .map(
                      (v, i) =>
                        `${i && i % PER ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`,
                    )
                    .join(" ")
                : line(ts)
            }
            fill="none"
            stroke={tone}
            strokeWidth={2.5}
            style={{ transition: "d 400ms ease" }}
          />
          {ts.map((v, i) => (
            <circle
              key={i}
              cx={x(i)}
              cy={y(v)}
              r={i % PER === PER - 1 ? 5 : 3.5}
              fill={tone}
              style={{ transition: "cy 400ms ease" }}
            />
          ))}

          {/* difficulty bars */}
          <text
            x={PAD.l - 4}
            y={barTop - 10}
            fontSize={13}
            fill="var(--fg-muted)"
          >
            Difficulty per period
          </text>
          {difficulty.map((d, p) => {
            const cx = (x(p * PER) + x(p * PER + PER - 1)) / 2;
            const w = Math.max(d, 0.04) * (x(PER - 1) - x(0));
            return (
              <g key={p}>
                <rect
                  x={cx - (x(PER - 1) - x(0)) / 2}
                  y={barTop}
                  width={x(PER - 1) - x(0)}
                  height={14}
                  rx={7}
                  fill="var(--bg-muted)"
                />
                <rect
                  x={cx - (x(PER - 1) - x(0)) / 2}
                  y={barTop}
                  width={w}
                  height={14}
                  rx={7}
                  fill={tone}
                  style={{ transition: "width 400ms ease" }}
                />
                <text
                  x={cx}
                  y={barTop + barMax - 6}
                  textAnchor="middle"
                  fontSize={13}
                  fill="var(--fg)"
                >
                  {Math.round(d * 100)}%
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      <figcaption
        className="border-t border-border px-4 py-4 sm:px-5"
        aria-live="polite"
      >
        <p className="text-sm leading-relaxed text-fg-muted">
          {CAPTIONS[mode]}
        </p>
        <p className="mt-2 text-xs text-fg-subtle">
          Illustrative, not to scale: 6 blocks stand in for each 2,016-block
          period.
        </p>
      </figcaption>
    </figure>
  );
}
