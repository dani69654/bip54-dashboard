"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  checkCoinbases,
  fetchBlocksPage,
  fetchLatestBlocks,
  toChainBlock,
  type ChainBlock,
} from "@/lib/mempool-blocks";

/** How often to ask mempool.space for new blocks. */
const REFRESH_MS = 30_000;

type ChainState = {
  blocks: ChainBlock[];
  error: string | null;
  initialLoading: boolean;
  loadingOlder: boolean;
  nowSec: number;
  loadOlder: () => Promise<void>;
};

const ChainContext = createContext<ChainState | null>(null);

export function useChain(): ChainState {
  const value = useContext(ChainContext);
  if (!value) throw new Error("useChain needs a ChainProvider");
  return value;
}

function mergeByHeight(
  prev: ChainBlock[],
  incoming: ChainBlock[],
  replaceExisting = false,
): ChainBlock[] {
  const map = new Map(prev.map((b) => [b.height, b]));
  for (const block of incoming) {
    if (replaceExisting || !map.has(block.height)) map.set(block.height, block);
  }
  return [...map.values()].sort((a, b) => b.height - a.height);
}

/** One live feed of mainnet blocks, shared by the 3D hero and the block strip. */
export function ChainProvider({ children }: { children: ReactNode }) {
  const [blocks, setBlocks] = useState<ChainBlock[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [initialLoading, setInitialLoading] = useState(true);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [nowSec, setNowSec] = useState(() => Math.floor(Date.now() / 1000));
  const loadingOlderRef = useRef(false);
  const oldestHeightRef = useRef<number | null>(null);

  const update = useCallback(
    (block: ChainBlock) =>
      setBlocks((prev) => mergeByHeight(prev, [block], true)),
    [],
  );

  // One loop covers the first load, new tips and recovery after an error.
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    let busy = false;

    async function refresh() {
      if (busy || document.hidden) return;
      busy = true;
      try {
        const page = (await fetchLatestBlocks(signal)).map(toChainBlock);
        if (signal.aborted || page.length === 0) return;
        oldestHeightRef.current ??= page.at(-1)!.height;
        setNowSec(Math.floor(Date.now() / 1000));
        setError(null);
        setInitialLoading(false);
        setBlocks((prev) => mergeByHeight(prev, page));
        await checkCoinbases(page, update, signal);
      } catch (err) {
        if (signal.aborted) return;
        console.warn("Block feed failed:", err);
        setInitialLoading(false);
        if (oldestHeightRef.current === null) {
          setError("Couldn't load recent blocks from mempool.space. Retrying…");
        }
      } finally {
        busy = false;
      }
    }

    void refresh();
    const timer = window.setInterval(() => void refresh(), REFRESH_MS);
    return () => {
      window.clearInterval(timer);
      controller.abort();
    };
  }, [update]);

  async function loadOlder() {
    const oldest = oldestHeightRef.current;
    if (loadingOlderRef.current || oldest === null || oldest <= 1) return;

    loadingOlderRef.current = true;
    setLoadingOlder(true);
    try {
      const page = (await fetchBlocksPage(oldest - 1)).map(toChainBlock);
      if (page.length === 0) return;
      oldestHeightRef.current = page.at(-1)!.height;
      setBlocks((prev) => mergeByHeight(prev, page));
      await checkCoinbases(page, update);
    } catch (err) {
      console.warn("Older blocks fetch failed:", err);
    } finally {
      loadingOlderRef.current = false;
      setLoadingOlder(false);
    }
  }

  return (
    <ChainContext.Provider
      value={{ blocks, error, initialLoading, loadingOlder, nowSec, loadOlder }}
    >
      {children}
    </ChainContext.Provider>
  );
}
