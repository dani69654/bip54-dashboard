import type { AttackModel } from "./types";

export const BIP30_RETURN = 1_983_702;
export const T = { clash: 8, patch: 17, future: 24, forever: 32, end: 40 };

export const needsScan = (bip54: boolean, height: number) =>
  !bip54 && height >= BIP30_RETURN;

export const duplicate: AttackModel = {
  id: "duplicate",
  name: "Duplicate coinbase",
  question: "What if two coins get the same ID?",
  duration: T.end,
  param: {
    label: "Future block height",
    hint: "Block 1,983,702 is expected around 2046.",
    min: 1_900_002,
    max: 2_100_002,
    step: 100,
    initial: BIP30_RETURN,
    format: (v) => v.toLocaleString("en-US"),
  },
  note: "Each locker stands for an unspent output, filed under its transaction ID. The wall shows 84 of them; the real set holds many millions. The red sweep stands for BIP30's check, which looks up every new output in that set.",
  chapters: (height) => {
    const h = height.toLocaleString("en-US");
    const late = height >= BIP30_RETURN;
    return [
      {
        at: 0,
        title: "Every coin has a locker",
        today:
          "November 2010. Block 91,722 creates 50 BTC. Nodes file the coin under its transaction ID, which is a fingerprint of the transaction's contents.",
        bip54:
          "November 2010. Block 91,722 creates 50 BTC. This part is history, and BIP54 doesn't rewrite it.",
      },
      {
        at: T.clash,
        title: "Same contents, same key",
        today:
          "Block 91,880 repeats that coinbase byte for byte, so it gets the same ID and the same locker. The new coin replaces the old one and 50 BTC are gone.",
        bip54:
          "Block 91,880 repeats that coinbase byte for byte and the first 50 BTC are lost. It happened to another pair of blocks as well.",
      },
      {
        at: T.patch,
        title: "A patch that mostly works",
        today:
          "Since BIP34, every coinbase starts with its block height, so IDs differ. Nodes could stop checking for duplicates, except that a few early coinbases already contain bytes that read as a future height.",
        bip54:
          "BIP34's height prefix makes IDs differ, apart from a few early coinbases that already contain a future height. BIP54 closes that leftover gap.",
      },
      {
        at: T.future,
        title: late ? `Block ${h}: the gap opens` : `Block ${h}: not yet`,
        today: late
          ? "From block 1,983,702 an early coinbase could be repeated. To be safe, nodes must look up every new transaction in the whole set again."
          : "Before block 1,983,702 no early coinbase can be repeated, so nodes can still skip the search. Move the slider past that height.",
        bip54: `The coinbase must carry nLockTime ${(height - 1).toLocaleString("en-US")}, the height minus one. No earlier block could have contained it, so its ID is new by construction.`,
      },
      {
        at: T.forever,
        title: late ? "Search forever, or never again" : "The clock is ticking",
        today: late
          ? "The search runs for every block from then on. Designs such as Utreexo, where nodes don't keep the full set, can't easily do it."
          : "The shortcut has an expiry date. Once it passes, the search comes back for good.",
        bip54:
          "Each coin goes straight to its own locker. The old duplicate search can be dropped for good.",
      },
    ];
  },
  metrics: (t, height) => {
    const clashed = t >= T.clash + 5;
    const future = t >= T.future;
    const scan = needsScan(false, height);
    const coins = clashed ? "50 of 100 BTC" : t >= 5 ? "50 BTC" : "0 BTC";
    return [
      {
        label: "Year",
        today: future ? "About 2046" : t >= T.patch ? "2013 onwards" : "2010",
        bip54: future ? "About 2046" : t >= T.patch ? "2013 onwards" : "2010",
        todayTone: "neutral",
        bip54Tone: "neutral",
      },
      {
        label: "Spendable from the two 2010 blocks",
        today: coins,
        bip54: coins,
        todayTone: clashed ? "bad" : "neutral",
        bip54Tone: clashed ? "bad" : "neutral",
      },
      {
        label: "Coinbase nLockTime",
        today: "Anything",
        bip54: future ? (height - 1).toLocaleString("en-US") : "Anything",
        todayTone: "neutral",
        bip54Tone: future ? "good" : "neutral",
      },
      {
        label: "Duplicate search",
        today: future ? (scan ? "Every transaction" : "Off, for now") : "Off",
        bip54: future ? "Never needed" : "Off",
        todayTone: future && scan ? "bad" : "neutral",
        bip54Tone: future ? "good" : "neutral",
      },
    ];
  },
};
