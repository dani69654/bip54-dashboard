"use client";

import { useRef } from "react";
import { useChain } from "@/components/ChainProvider";
import type { ChainBlock } from "@/lib/mempool-blocks";

export function BlockChainStrip() {
  const { blocks, error, initialLoading, loadingOlder, nowSec, loadOlder } =
    useChain();
  const scrollerRef = useRef<HTMLDivElement>(null);

  function onScroll() {
    const el = scrollerRef.current;
    if (!el || initialLoading || error) return;
    if (el.scrollLeft + el.clientWidth >= el.scrollWidth - 240) void loadOlder();
  }

  const known = blocks.filter((b) => b.bip54Compatible !== null).length;
  const count = blocks.filter((b) => b.bip54Compatible).length;

  return (
    <section className="pt-24 sm:pt-32">
      <h2 className="font-display text-3xl font-bold sm:text-4xl">
        The latest blocks
      </h2>
      <p className="mt-3 max-w-[65ch] text-fg-muted">
        {known > 0
          ? `${count} of the ${known} checked here are green: `
          : "Green blocks are BIP54-ready: "}
        their coinbase sets nLockTime to the block height minus one. That shows
        the miner&apos;s software is ready. It is not a vote.
      </p>

      {error ? (
        <p className="mt-8 text-warning">{error}</p>
      ) : (
        <div
          ref={scrollerRef}
          onScroll={onScroll}
          tabIndex={0}
          role="group"
          aria-label="Recent blocks, newest first"
          className="scroller -mx-5 mt-7 flex gap-5 overflow-x-auto overscroll-x-contain px-5 pb-6 pt-2 sm:-mx-8 sm:px-8"
        >
          {initialLoading
            ? Array.from({ length: 10 }, (_, i) => (
                <div
                  key={i}
                  className="cube shrink-0 opacity-40 [--face:#232b39]"
                />
              ))
            : blocks.map((block, i) => (
                <BlockCube
                  key={block.id}
                  block={block}
                  isTip={i === 0}
                  nowSec={nowSec}
                />
              ))}
          {!initialLoading && (
            <button
              type="button"
              onClick={() => void loadOlder()}
              disabled={loadingOlder}
              className="mt-3.5 h-[7.75rem] w-28 shrink-0 rounded-lg border border-border-strong text-[15px] text-fg-muted transition-colors hover:border-fg-subtle hover:text-fg disabled:opacity-60"
            >
              {loadingOlder ? "Loading…" : "Load older"}
            </button>
          )}
        </div>
      )}
    </section>
  );
}

function BlockCube({
  block,
  isTip,
  nowSec,
}: {
  block: ChainBlock;
  isTip: boolean;
  nowSec: number;
}) {
  return (
    <article
      className={`cube flex shrink-0 flex-col justify-between p-3 leading-tight ${
        block.bip54Compatible
          ? "[--face:#12694d]"
          : "[--face:#2a3344]"
      }`}
    >
      <div>
        <p className="font-semibold tabular-nums">
          {block.height.toLocaleString("en-US")}
        </p>
        <p className="mt-1 truncate text-sm text-white/85">{block.poolName}</p>
      </div>
      <div className="text-[13px] text-white/80">
        <p>{block.txCount.toLocaleString("en-US")} tx</p>
        <p>
          {isTip ? "Latest, " : ""}
          {formatAge(block.timestamp, nowSec)}
        </p>
        <p className="sr-only">
          {block.bip54Compatible === null
            ? "Not checked yet"
            : block.bip54Compatible
              ? "BIP54-ready"
              : "Not BIP54-ready"}
        </p>
      </div>
    </article>
  );
}

function formatAge(timestampSec: number, nowSec: number): string {
  const minutes = Math.floor(Math.max(0, nowSec - timestampSec) / 60);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 48) return `${hours} h ago`;
  return `${Math.floor(hours / 24)} days ago`;
}
