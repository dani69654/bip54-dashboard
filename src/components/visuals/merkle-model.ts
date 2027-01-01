/**
 * Shared model for the 64-byte transaction Merkle figure. Both the static SVG
 * (server-rendered fallback) and the three.js scene draw from this, so the two
 * always tell the same story.
 */

export type MerkleMode = "honest" | "attack" | "bip54";

export type Tone = "muted" | "hash" | "accent" | "danger" | "success" | "path";

export type MerkleNode = {
  id: string;
  label: string;
  kind: "tx" | "hash" | "phantom";
  x: number;
  y: number;
};

export const NODES: MerkleNode[] = [
  { id: "root", label: "Merkle root", kind: "hash", x: 0, y: 3 },
  { id: "hab", label: "H(A,B)", kind: "hash", x: -2, y: 2 },
  { id: "hcd", label: "H(C,D)", kind: "hash", x: 2, y: 2 },
  { id: "a", label: "tx A", kind: "tx", x: -3, y: 1 },
  { id: "b", label: "tx B", kind: "tx", x: -1, y: 1 },
  { id: "c", label: "tx C", kind: "tx", x: 1, y: 1 },
  { id: "d", label: "tx D · 64 B", kind: "tx", x: 3, y: 1 },
  { id: "p1", label: "bytes 0–31", kind: "phantom", x: 2.2, y: 0 },
  { id: "p2", label: "fake txid", kind: "phantom", x: 3.8, y: 0 },
];

export const EDGES: [string, string][] = [
  ["root", "hab"],
  ["root", "hcd"],
  ["hab", "a"],
  ["hab", "b"],
  ["hcd", "c"],
  ["hcd", "d"],
  ["d", "p1"],
  ["d", "p2"],
];

/** Nodes on the forged SPV proof path (fake leaf → root). */
const PROOF_PATH = new Set(["p2", "d", "hcd", "root"]);

export type NodeState = { visible: boolean; tone: Tone };

export function nodeState(id: string, mode: MerkleMode): NodeState {
  const phantom = id === "p1" || id === "p2";
  if (mode === "honest") {
    if (phantom) return { visible: false, tone: "muted" };
    if (id === "d") return { visible: true, tone: "accent" };
    return { visible: true, tone: id.startsWith("h") || id === "root" ? "hash" : "muted" };
  }
  if (mode === "attack") {
    if (id === "p2") return { visible: true, tone: "danger" };
    if (id === "p1") return { visible: true, tone: "muted" };
    if (PROOF_PATH.has(id)) return { visible: true, tone: "path" };
    return { visible: true, tone: id.startsWith("h") ? "hash" : "muted" };
  }
  // bip54: the 64-byte tx is invalid, so the phantom level cannot exist.
  if (phantom) return { visible: false, tone: "muted" };
  if (id === "d") return { visible: true, tone: "danger" };
  if (id === "root") return { visible: true, tone: "success" };
  return { visible: true, tone: id.startsWith("h") ? "hash" : "muted" };
}

export function edgeState(from: string, to: string, mode: MerkleMode): NodeState {
  const a = nodeState(from, mode);
  const b = nodeState(to, mode);
  const visible = a.visible && b.visible;
  if (mode === "attack" && PROOF_PATH.has(from) && PROOF_PATH.has(to)) {
    return { visible, tone: "path" };
  }
  return { visible, tone: "muted" };
}

export const CAPTIONS: Record<MerkleMode, { title: string; body: string }> = {
  honest: {
    title: "A normal block",
    body: "Transactions are the leaves. Each pair of hashes is joined (64 bytes) and hashed again, up to the Merkle root in the block header. Tx D happens to be exactly 64 bytes.",
  },
  attack: {
    title: "Forged SPV proof",
    body: "A 64-byte transaction hashes exactly like an inner node. The attacker presents tx D as if it were H(left, right) and claims its last 32 bytes are the txid of a payment. The proof checks out against the real root, but that payment never existed.",
  },
  bip54: {
    title: "With BIP54",
    body: "Transactions whose witness-stripped size is exactly 64 bytes are invalid, so tx D can't be in any block. A leaf can never pass for an inner node, and every Merkle proof is unambiguous again.",
  },
};

export const MODES: { id: MerkleMode; label: string }[] = [
  { id: "honest", label: "Normal tree" },
  { id: "attack", label: "Forge a proof" },
  { id: "bip54", label: "BIP54 on" },
];
