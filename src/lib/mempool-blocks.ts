/** Client-side helpers for mempool.space public REST API (CORS: *). */

const MEMPOOL_API = "https://mempool.space/api";
/** Same Esplora API; used when mempool.space rate-limits coinbase lookups. */
const COINBASE_APIS = [MEMPOOL_API, "https://blockstream.info/api"];
const TIMEOUT_MS = 20_000;
const COINBASE_CONCURRENCY = 3;

export type MempoolBlockExtras = {
  medianFee?: number;
  pool?: { id?: number; name?: string; slug?: string };
};

export type MempoolBlock = {
  id: string;
  height: number;
  timestamp: number;
  tx_count: number;
  size: number;
  weight: number;
  extras?: MempoolBlockExtras;
};

export type ChainBlock = {
  id: string;
  height: number;
  timestamp: number;
  txCount: number;
  size: number;
  weight: number;
  medianFee: number;
  poolName: string;
  /**
   * BIP54-compatible coinbase: nLockTime = height − 1 and nSequence ≠ 0xffffffff.
   * null until the coinbase has been read, so a failed request is never
   * reported as "not compatible".
   */
  bip54Compatible: boolean | null;
};

type CoinbaseTx = {
  locktime: number;
  vin: Array<{ sequence: number; is_coinbase?: boolean }>;
};

async function fetchJson<T>(url: string, signal?: AbortSignal): Promise<T> {
  const timeout = AbortSignal.timeout(TIMEOUT_MS);
  const response = await fetch(url, {
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    cache: "no-store",
  });
  if (!response.ok) {
    throw new Error(`${response.status} for ${url}`);
  }
  return response.json() as Promise<T>;
}

/** The newest 15 blocks, tip first. */
export async function fetchLatestBlocks(
  signal?: AbortSignal,
): Promise<MempoolBlock[]> {
  return fetchJson<MempoolBlock[]>(`${MEMPOOL_API}/v1/blocks`, signal);
}

/** Past 15 blocks at or before `startHeight` (newest first). */
export async function fetchBlocksPage(
  startHeight: number,
  signal?: AbortSignal,
): Promise<MempoolBlock[]> {
  return fetchJson<MempoolBlock[]>(
    `${MEMPOOL_API}/v1/blocks/${startHeight}`,
    signal,
  );
}

/** A mined coinbase never changes, so each block is only looked up once. */
const coinbaseCache = new Map<string, boolean>();

async function readCompatibility(
  block: ChainBlock,
  signal?: AbortSignal,
): Promise<boolean | null> {
  const cached = coinbaseCache.get(block.id);
  if (cached !== undefined) return cached;
  for (const api of COINBASE_APIS) {
    try {
      const txs = await fetchJson<CoinbaseTx[]>(
        `${api}/block/${block.id}/txs/0`,
        signal,
      );
      if (!txs[0]?.vin?.[0]) continue;
      const compatible = isBip54Compatible(block.height, txs[0]);
      coinbaseCache.set(block.id, compatible);
      return compatible;
    } catch {
      if (signal?.aborted) return null;
    }
  }
  return null;
}

export function isBip54Compatible(
  height: number,
  coinbase: CoinbaseTx,
): boolean {
  const sequence = coinbase.vin[0]?.sequence;
  if (sequence === undefined) return false;
  return coinbase.locktime === height - 1 && sequence !== 0xffffffff;
}

export function toChainBlock(block: MempoolBlock): ChainBlock {
  return {
    id: block.id,
    height: block.height,
    timestamp: block.timestamp,
    txCount: block.tx_count,
    size: block.size,
    weight: block.weight,
    medianFee: block.extras?.medianFee ?? 0,
    poolName: block.extras?.pool?.name ?? "Unknown",
    bip54Compatible: coinbaseCache.get(block.id) ?? null,
  };
}

/** Reads coinbases a few at a time and reports each block as soon as it's known. */
export async function checkCoinbases(
  blocks: ChainBlock[],
  onBlock: (block: ChainBlock) => void,
  signal?: AbortSignal,
): Promise<void> {
  const queue = blocks.filter((block) => block.bip54Compatible === null);
  await Promise.all(
    Array.from({ length: COINBASE_CONCURRENCY }, async () => {
      for (let next = queue.shift(); next; next = queue.shift()) {
        if (signal?.aborted) return;
        const bip54Compatible = await readCompatibility(next, signal);
        if (signal?.aborted) return;
        if (bip54Compatible !== null) onBlock({ ...next, bip54Compatible });
      }
    }),
  );
}
