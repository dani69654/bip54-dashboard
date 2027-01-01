import type { AttackModel } from "./types";

export const PERIODS = 6;
const TARGET_DAYS = 14;
const TWO_HOURS = 2 / 24;

/** When each difficulty period starts playing, in seconds. */
export const PERIOD_AT = [1, 8, 14.5, 20.5, 25, 29];
export const PERIOD_LEN = [6.2, 5.8, 5.2, 4, 3.6, 3.6];
export const FLOOD_AT = 33;

export type Period = {
  /** Real day the period starts, and how many real days it takes. */
  real: number;
  duration: number;
  /** Timestamps written in the first and last block, in days. */
  first: number;
  last: number;
  /** What the retarget formula measures. */
  claimed: number;
  difficulty: number;
};

/**
 * The actual retarget arithmetic, with constant hashrate and the attacker
 * mining every block. Early timestamps are held back (median-time-past lets
 * them crawl about a second per six blocks, which is ~0 at this scale); the
 * last block of a period is dated two hours ahead of real time.
 */
export function simulate(bip54: boolean, lie: number) {
  const k = lie / 100;
  const periods: Period[] = [];
  let real = 0;
  let difficulty = 1;
  let previousLast = 0;

  for (let p = 0; p < PERIODS; p++) {
    const duration = TARGET_DAYS * difficulty;
    let first = real * (1 - k);
    if (bip54 && p > 0) first = Math.max(first, previousLast - TWO_HOURS);
    const last = real + duration + TWO_HOURS * k;
    const claimed = last - first;
    periods.push({ real, duration, first, last, claimed, difficulty });
    real += duration;
    previousLast = last;
    difficulty *= Math.min(4, Math.max(0.25, TARGET_DAYS / claimed));
  }
  return { periods, finalDifficulty: difficulty, finalDay: real };
}

export function periodIndex(t: number): number {
  let index = 0;
  PERIOD_AT.forEach((at, i) => {
    if (t >= at) index = i;
  });
  return index;
}

export function formatDays(days: number): string {
  if (days < 1) return `${(days * 24).toFixed(0)} hours`;
  return `${days >= 9.5 ? Math.round(days) : days.toFixed(1)} days`;
}

export function formatDifficulty(d: number): string {
  const pct = d * 100;
  return `${pct >= 10 ? pct.toFixed(0) : pct.toFixed(1)}%`;
}

function formatInterval(difficulty: number): string {
  const seconds = 600 * difficulty;
  if (seconds < 60) return `${seconds.toFixed(seconds < 10 ? 1 : 0)} sec`;
  const whole = Math.round(seconds);
  const m = Math.floor(whole / 60);
  const s = whole % 60;
  return s ? `${m} min ${s} s` : `${m} min`;
}

export const timewarp: AttackModel = {
  id: "timewarp",
  name: "Timewarp attack",
  question: "What if miners lie about what time it is?",
  duration: 40,
  param: {
    label: "How far the clock is held back",
    hint: "0% is an honest miner. 100% writes the oldest timestamps the rules allow.",
    min: 0,
    max: 100,
    step: 5,
    initial: 100,
    format: (v) => `${v}%`,
  },
  note: "Simplified: constant hashrate, attacker mines every block, 12 cubes stand for 2,016 blocks. Durations and difficulty come from the real retarget formula.",
  chapters: (lie) => {
    const sim = simulate(false, lie);
    const honest = lie === 0;
    const p2 = sim.periods[1]!;
    const p3 = sim.periods[2]!;
    return [
      {
        at: 0,
        title: "Bitcoin reads the clock every 2,016 blocks",
        today:
          "Each lane is one difficulty period. The network subtracts its first timestamp from its last one. Two weeks means the difficulty is right. But miners write those timestamps themselves.",
        bip54:
          "Each lane is one difficulty period, measured exactly as today: last timestamp minus first. BIP54 doesn't change this formula.",
      },
      {
        at: 8,
        title: honest ? "An honest second period" : "The next period starts in the past",
        today: honest
          ? "Timestamps follow real time, so the second period also measures two weeks."
          : `Nothing ties a period to the one before it. The attacker dates the new blocks back near day ${Math.round(p2.first)}, then gives the last block the real date. Two weeks of mining now measure ${formatDays(p2.claimed)}.`,
        bip54:
          "The first block of a period may be at most two hours older than the block before it. Blocks thrown further back hit that wall, so the period measures its true length.",
      },
      {
        at: 14.5,
        title: honest ? "Difficulty holds" : "Mining gets easier, so blocks come faster",
        today: honest
          ? "Every period measures 14 days, so the difficulty tower keeps its height."
          : `Bitcoin concludes that mining is too hard and cuts difficulty to ${formatDifficulty(p3.difficulty)}. The same machines now finish a period in ${formatDays(p3.duration)}.`,
        bip54:
          "The measured time is right, so there is nothing to correct. The difficulty tower stays up.",
      },
      {
        at: 20.5,
        title: honest ? "Still on schedule" : "Every lap makes the next one worse",
        today: honest
          ? "With no lie there is no attack."
          : "The start stays pinned in the past while real time moves on, so every period looks longer than the last. Each retarget cuts difficulty again.",
        bip54:
          "The attacker can still bend time by two hours per period. That is worth less than one percent of difficulty, and it doesn't compound.",
      },
      {
        at: FLOOD_AT,
        title: honest ? "Ten minutes, as designed" : `Day ${Math.round(sim.finalDay)}: the flood`,
        today: honest
          ? "Blocks still arrive about every ten minutes."
          : `Difficulty is down to ${formatDifficulty(sim.finalDifficulty)} and still falling. Blocks arrive every ${formatInterval(sim.finalDifficulty)}. Future bitcoin is issued now, and height-based timelocks expire early.`,
        bip54:
          "Three months in, blocks still arrive about every ten minutes and coins are issued on schedule.",
      },
    ];
  },
  metrics: (t, lie) => {
    const a = simulate(false, lie);
    const b = simulate(true, lie);
    const i = periodIndex(t);
    const done = t >= FLOOD_AT;
    const pa = a.periods[i]!;
    const pb = b.periods[i]!;
    const da = done ? a.finalDifficulty : pa.difficulty;
    const db = done ? b.finalDifficulty : pb.difficulty;
    const fooled = pa.claimed > pa.duration * 1.1;
    return [
      {
        label: `Period ${i + 1} really took`,
        today: formatDays(pa.duration),
        bip54: formatDays(pb.duration),
        todayTone: "neutral",
        bip54Tone: "neutral",
      },
      {
        label: "The network measures",
        today: formatDays(pa.claimed),
        bip54: formatDays(pb.claimed),
        todayTone: fooled ? "bad" : "neutral",
        bip54Tone: "good",
      },
      {
        label: "Difficulty",
        today: formatDifficulty(da),
        bip54: formatDifficulty(db),
        todayTone: da < 0.9 ? "bad" : "neutral",
        bip54Tone: "good",
      },
      {
        label: "One block every",
        today: formatInterval(da),
        bip54: formatInterval(db),
        todayTone: da < 0.9 ? "bad" : "neutral",
        bip54Tone: "good",
      },
    ];
  },
};
