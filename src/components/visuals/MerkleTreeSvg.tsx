import {
  EDGES,
  NODES,
  edgeState,
  nodeState,
  type MerkleMode,
  type Tone,
} from "@/components/visuals/merkle-model";

/** CSS colors per tone; tokens come from globals.css. */
export const TONE_VAR: Record<Tone, string> = {
  muted: "var(--fg-subtle)",
  hash: "var(--fg-muted)",
  accent: "var(--accent)",
  danger: "var(--danger)",
  success: "var(--success)",
  path: "var(--warning)",
};

// Model units → SVG coordinates.
const SX = 64;
const SY = 78;
const OX = 300;
const OY = 270;
const px = (x: number) => OX + x * SX;
const py = (y: number) => OY - y * SY;

/**
 * Static 2D rendering of the Merkle figure. Server-rendered so the diagram is
 * in the initial HTML; also the fallback when WebGL is unavailable.
 */
export function MerkleTreeSvg({ mode }: { mode: MerkleMode }) {
  const byId = new Map(NODES.map((n) => [n.id, n]));

  return (
    <svg
      viewBox="0 0 600 320"
      role="img"
      aria-label="Merkle tree where a 64-byte transaction can be read as an inner node"
      className="h-auto w-full"
    >
      {EDGES.map(([from, to]) => {
        const s = edgeState(from, to, mode);
        if (!s.visible) return null;
        const a = byId.get(from)!;
        const b = byId.get(to)!;
        return (
          <line
            key={`${from}-${to}`}
            x1={px(a.x)}
            y1={py(a.y)}
            x2={px(b.x)}
            y2={py(b.y)}
            stroke={TONE_VAR[s.tone]}
            strokeWidth={s.tone === "path" ? 3 : 1.5}
            strokeDasharray={b.kind === "phantom" ? "5 4" : undefined}
            opacity={s.tone === "path" ? 1 : 0.6}
          />
        );
      })}
      {NODES.map((n) => {
        const s = nodeState(n.id, mode);
        if (!s.visible) return null;
        const color = TONE_VAR[s.tone];
        const x = px(n.x);
        const y = py(n.y);
        const w = n.kind === "tx" ? 104 : 92;
        return (
          <g key={n.id}>
            <rect
              x={x - w / 2}
              y={y - 17}
              width={w}
              height={34}
              rx={n.kind === "tx" ? 6 : 17}
              fill="var(--bg-elevated)"
              stroke={color}
              strokeWidth={s.tone === "muted" ? 1.25 : 2}
              strokeDasharray={n.kind === "phantom" ? "5 4" : undefined}
            />
            <text
              x={x}
              y={y + 5}
              textAnchor="middle"
              fontSize={14}
              fontFamily="var(--font-mono), monospace"
              fill={
                s.tone === "muted" || s.tone === "hash" ? "var(--fg)" : color
              }
            >
              {n.label}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
