"use client";

import { useEffect, useRef, useState } from "react";
import { MerkleTreeSvg } from "@/components/visuals/MerkleTreeSvg";
import {
  CAPTIONS,
  MODES,
  type MerkleMode,
} from "@/components/visuals/merkle-model";
import type { MerkleScene } from "@/components/visuals/merkle-scene";

function hasWebGL(): boolean {
  try {
    const canvas = document.createElement("canvas");
    return !!(canvas.getContext("webgl2") || canvas.getContext("webgl"));
  } catch {
    return false;
  }
}

/**
 * Interactive Merkle figure. The SVG version is server-rendered and always
 * works; the three.js scene is only fetched once the figure nears the
 * viewport and WebGL is available, then fades in over the SVG.
 */
export function MerkleTreeFigure() {
  const [mode, setMode] = useState<MerkleMode>("honest");
  const [ready3d, setReady3d] = useState(false);
  const figureRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<MerkleScene | null>(null);
  const modeRef = useRef(mode);

  useEffect(() => {
    modeRef.current = mode;
    sceneRef.current?.setMode(mode);
  }, [mode]);

  useEffect(() => {
    const figure = figureRef.current;
    const stage = stageRef.current;
    if (!figure || !stage || !hasWebGL()) return;

    let cancelled = false;
    let loading = false;
    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;

    const io = new IntersectionObserver(
      ([entry]) => {
        sceneRef.current?.setActive(entry.isIntersecting);
        if (!entry.isIntersecting || loading) return;
        loading = true;
        import("@/components/visuals/merkle-scene")
          .then(({ createMerkleScene }) => {
            if (cancelled) return;
            sceneRef.current = createMerkleScene(stage, modeRef.current, {
              reducedMotion,
            });
            setReady3d(true);
          })
          .catch(() => {
            // Keep the SVG if the chunk or WebGL context fails.
          });
      },
      { rootMargin: "200px 0px" },
    );
    io.observe(figure);

    return () => {
      cancelled = true;
      io.disconnect();
      sceneRef.current?.dispose();
      sceneRef.current = null;
    };
  }, []);

  const caption = CAPTIONS[mode];

  return (
    <figure ref={figureRef} className="surface my-10 overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3 sm:px-5">
        <p className="font-mono text-xs uppercase tracking-[0.2em] text-fg-subtle">
          Interactive · {ready3d ? "drag to rotate" : "Merkle tree"}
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

      <div className="relative aspect-[15/8] w-full sm:aspect-[15/7]">
        <div
          className={`absolute inset-0 flex items-center justify-center p-3 transition-opacity duration-500 sm:p-6 ${
            ready3d ? "pointer-events-none opacity-0" : "opacity-100"
          }`}
          aria-hidden={ready3d}
        >
          <MerkleTreeSvg mode={mode} />
        </div>
        <div
          ref={stageRef}
          className={`absolute inset-0 cursor-grab transition-opacity duration-700 active:cursor-grabbing ${
            ready3d ? "opacity-100" : "opacity-0"
          }`}
          aria-hidden
        />
      </div>

      <figcaption
        className="border-t border-border px-4 py-4 sm:px-5"
        aria-live="polite"
      >
        <p className="font-medium text-fg">{caption.title}</p>
        <p className="mt-1 text-sm leading-relaxed text-fg-muted">
          {caption.body}
        </p>
        <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-fg-subtle">
          <span>
            <span className="text-warning">━</span> forged proof path
          </span>
          <span>
            <span className="text-danger">◆</span> fake leaf / invalid
          </span>
          <span>
            <span className="text-accent">■</span> 64-byte tx
          </span>
        </p>
      </figcaption>
    </figure>
  );
}
