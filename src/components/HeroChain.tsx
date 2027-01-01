"use client";

import { useEffect, useRef, useState } from "react";
import { useChain } from "@/components/ChainProvider";
import type { HeroScene } from "@/components/three/hero-scene";
import { hasWebGL, prefersReducedMotion } from "@/components/webgl";
import type { ChainBlock } from "@/lib/mempool-blocks";

/** Live mainnet blocks in 3D. Decorative: the same data is in the strip below. */
export function HeroChain() {
  const { blocks } = useChain();
  const mountRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<HeroScene | null>(null);
  const blocksRef = useRef<ChainBlock[]>(blocks);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    blocksRef.current = blocks;
    sceneRef.current?.setBlocks(blocks);
  }, [blocks]);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount || !hasWebGL()) return;
    let cancelled = false;
    const observer = new IntersectionObserver(([entry]) => {
      sceneRef.current?.setActive(!!entry?.isIntersecting);
    });

    Promise.all([import("@/components/three/hero-scene"), document.fonts.ready])
      .then(([{ createHeroScene }]) => {
        if (cancelled) return;
        const scene = createHeroScene(mount, {
          reducedMotion: prefersReducedMotion(),
        });
        scene.setBlocks(blocksRef.current);
        sceneRef.current = scene;
        observer.observe(mount);
        setReady(true);
      })
      .catch((error: unknown) => console.warn("3D hero unavailable:", error));

    return () => {
      cancelled = true;
      observer.disconnect();
      sceneRef.current?.dispose();
      sceneRef.current = null;
    };
  }, []);

  return (
    <div
      ref={mountRef}
      aria-hidden
      className={`h-full w-full transition-opacity duration-1000 ${ready ? "opacity-100" : "opacity-0"}`}
    />
  );
}

export function HeroCount() {
  const { blocks, error, initialLoading } = useChain();
  const known = blocks.filter((b) => b.bip54Compatible !== null).length;
  const ready = blocks.filter((b) => b.bip54Compatible).length;
  if (error) return <>{error}</>;
  if (initialLoading || known === 0)
    return <>Reading the latest blocks from mainnet…</>;
  return (
    <>
      {`Live from mainnet: ${ready} of the ${known} latest blocks we checked already follow BIP54's coinbase rule. They are the green ones.`}
    </>
  );
}
