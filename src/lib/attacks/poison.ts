import type { AttackModel } from "./types";

export const SIGOP_LIMIT = 2500;
export const SIGOP_MAX = 20000;
export const T = { open: 5, check: 8, storm: 14, stall: 22, race: 29, end: 36 };

/**
 * Times are scaled so the far end of the slider matches the range the BIP
 * gives: minutes on a fast machine, a few hours on a small one.
 */
const FAST_MAX = 5 * 60;
const SMALL_MAX = 3 * 3600;

export function isRejected(bip54: boolean, sigops: number) {
  return bip54 && sigops > SIGOP_LIMIT;
}

function formatTime(seconds: number): string {
  if (seconds >= 3600) return `${(seconds / 3600).toFixed(1)} hours`;
  if (seconds >= 60) return `${(seconds / 60).toFixed(0)} min`;
  return `${seconds.toFixed(0)} sec`;
}

export const poison: AttackModel = {
  id: "poison",
  name: "Slow-to-validate blocks",
  question: "What if checking a block takes hours?",
  duration: T.end,
  param: {
    label: "Legacy signature checks in the transaction",
    hint: "BIP54 draws the line at 2,500 per transaction.",
    min: 500,
    max: SIGOP_MAX,
    step: 500,
    initial: 16000,
    format: (v) => v.toLocaleString("en-US"),
  },
  note: "Illustrative: a 1 MB legacy transaction, with times scaled to the BIP's range (minutes on a high-end machine, up to a few hours on a small one). Each sheet stands for 250 checks.",
  chapters: (sigops) => {
    const over = sigops > SIGOP_LIMIT;
    const n = sigops.toLocaleString("en-US");
    return [
      {
        at: 0,
        title: "A block arrives",
        today:
          "Before a node accepts a block it checks every signature inside. This one carries a single huge legacy transaction, built by a hostile miner.",
        bip54:
          "The same block arrives, with the same huge legacy transaction inside.",
      },
      {
        at: T.check,
        title: "Each check re-reads everything",
        today:
          "Old-style scripts hash almost the whole transaction again for every signature. The beam has to cross its full length each time, and each pass adds a sheet of work.",
        bip54: over
          ? `The node counts signature checks before running any. It passes 2,500 and stops: with ${n} checks, the transaction is invalid.`
          : `The node counts first. ${n} checks is within the 2,500 limit, so it validates as usual.`,
      },
      {
        at: T.storm,
        title: "The work piles up",
        today: `${n} checks over 1 MB is about ${(sigops / 1000).toFixed(1)} GB of hashing for one transaction. Everything here is valid under today's rules.`,
        bip54: over
          ? "The block is discarded and none of that work happens. The node moves on to the next honest block."
          : "The pile stays small. That is the worst a single transaction can do.",
      },
      {
        at: T.stall,
        title: "Nodes freeze",
        today:
          "A fast server gets through it in minutes. A small home node can take hours, and until it finishes it can't follow the chain.",
        bip54:
          "All three machines are in sync. The BIP puts the worst-case block at about 40 times faster to validate.",
      },
      {
        at: T.race,
        title: "The attacker gets a head start",
        today: over
          ? "The attacker knows their own block is valid, so they are already mining the next ones while everyone else is still checking."
          : "With this few checks the delay is short. Push the slider up to see the head start grow.",
        bip54:
          "There is no delay to exploit. Everyone builds on the same tip at the same time.",
      },
    ];
  },
  metrics: (t, sigops) => {
    const over = sigops > SIGOP_LIMIT;
    const k = sigops / SIGOP_MAX;
    const counted = t >= T.check;
    const gb = `${(sigops / 1000).toFixed(1)} GB`;
    const fast = formatTime(FAST_MAX * k);
    const small = formatTime(SMALL_MAX * k);
    return [
      {
        label: "Signature checks",
        today: `${sigops.toLocaleString("en-US")}, no per-tx limit`,
        bip54: counted && over ? "Stopped at 2,500" : "2,500 max",
        todayTone: over ? "bad" : "neutral",
        bip54Tone: "good",
      },
      {
        label: "Data hashed",
        today: gb,
        bip54: over ? "0 GB" : gb,
        todayTone: over ? "bad" : "neutral",
        bip54Tone: "good",
      },
      {
        label: "High-end server",
        today: fast,
        bip54: over ? "Rejected at once" : fast,
        todayTone: over ? "bad" : "neutral",
        bip54Tone: "good",
      },
      {
        label: "Small home node",
        today: small,
        bip54: over ? "Rejected at once" : small,
        todayTone: over ? "bad" : "neutral",
        bip54Tone: "good",
      },
    ];
  },
};
