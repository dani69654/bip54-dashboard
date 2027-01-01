import type { AttackModel } from "./types";

export const T = { path: 8, twin: 15, phantom: 23, verdict: 30.5, end: 38 };

export const merkle: AttackModel = {
  id: "merkle",
  name: "64-byte transactions",
  question: "What if a transaction can pass for a piece of the tree?",
  duration: T.end,
  param: {
    label: "Size of the attacker's transaction",
    hint: "Only exactly 64 bytes can be read both ways.",
    min: 60,
    max: 96,
    step: 1,
    initial: 64,
    format: (v) => `${v} bytes`,
  },
  note: "Every small cube is one byte. The tree is cut down to four transactions, and the attack needs real brute-force work to line the bytes up.",
  chapters: (size) => {
    const exact = size === 64;
    return [
      {
        at: 0,
        title: "A block folds its transactions into one hash",
        today:
          "Each transaction hashes to 32 bytes. Two hashes side by side make 64 bytes, which are hashed again, up to a single root in the block header.",
        bip54:
          "The tree is built exactly as it is today. BIP54 doesn't touch the hashing.",
      },
      {
        at: T.path,
        title: "A light wallet checks only one branch",
        today:
          "A phone doesn't download the block. It gets the header and a few sibling hashes, then recomputes the path. If it reaches the same root, it trusts the payment.",
        bip54:
          "Light wallets keep verifying the same way: header, sibling hashes, recomputed root.",
      },
      {
        at: T.twin,
        title: exact ? "Two things with the same shape" : `${size} bytes doesn't fit`,
        today: exact
          ? "This transaction is exactly 64 bytes, like a tree node. Lay one over the other and they match: the tree can't say which is which."
          : `At ${size} bytes the transaction can't be split into two 32-byte hashes, so it can never pass for a node. Set the slider to 64.`,
        bip54: exact
          ? "Exactly 64 bytes, not counting witness data, is now an invalid size. A block holding this transaction is rejected."
          : `A ${size}-byte transaction stays perfectly valid. BIP54 forbids one size only.`,
      },
      {
        at: T.phantom,
        title: exact ? "A payment that was never in the block" : "Nothing to hang a fake on",
        today: exact
          ? "The attacker presents the transaction as a node. Its second half becomes the ID of a fake payment, one level below the real tree."
          : "Without a fake node, there is no extra level to hide a payment in.",
        bip54: exact
          ? "With no 64-byte transaction to hang from, the fake payment has no path to the root."
          : "Without a fake node, there is no extra level to hide a payment in.",
      },
      {
        at: T.verdict,
        title: exact ? "What the wallet believes" : "The wallet isn't fooled",
        today: exact
          ? "Every hash adds up to the real root, so the phone shows a confirmed payment. The coins don't exist."
          : "The forged path doesn't reach the root and the phone rejects it.",
        bip54:
          "The proof doesn't reach a valid block and the phone rejects it. Wallets need no special workaround.",
      },
    ];
  },
  metrics: (t, size) => {
    const exact = size === 64;
    const told = t >= T.verdict + 2.5;
    return [
      {
        label: "Transaction size",
        today: `${size} bytes`,
        bip54: `${size} bytes`,
        todayTone: "neutral",
        bip54Tone: "neutral",
      },
      {
        label: "Consensus says",
        today: "Valid",
        bip54: exact ? "Invalid" : "Valid",
        todayTone: exact ? "bad" : "neutral",
        bip54Tone: "good",
      },
      {
        label: "Can pass for a tree node",
        today: exact ? "Yes" : "No",
        bip54: "No",
        todayTone: exact ? "bad" : "good",
        bip54Tone: "good",
      },
      {
        label: "Light wallet shows",
        today: told ? (exact ? "Payment confirmed" : "Proof rejected") : "Waiting",
        bip54: told ? "Proof rejected" : "Waiting",
        todayTone: told ? (exact ? "bad" : "good") : "neutral",
        bip54Tone: told ? "good" : "neutral",
      },
    ];
  },
};
