"use client";

export const WALLET_UPDATED_EVENT = "unseinsight:wallet-updated";

export type ClientWalletSnapshot = {
  paidBalance: number;
  bonusBalance: number;
  totalBalance: number;
};

let cachedWallet: ClientWalletSnapshot | null = null;
let cachedAt = 0;
let inflight: Promise<ClientWalletSnapshot | null> | null = null;

const CACHE_TTL_MS = 3_000;

export function getCachedWallet(): ClientWalletSnapshot | null {
  return cachedWallet;
}

export function notifyWalletUpdated(wallet: ClientWalletSnapshot | null) {
  cachedWallet = wallet;
  cachedAt = wallet ? Date.now() : 0;
  if (typeof window !== "undefined") {
    window.dispatchEvent(
      new CustomEvent<ClientWalletSnapshot | null>(WALLET_UPDATED_EVENT, {
        detail: wallet,
      }),
    );
  }
}

export function clearWalletCache() {
  inflight = null;
  notifyWalletUpdated(null);
}

export async function fetchWalletSummary(options: { force?: boolean } = {}) {
  const now = Date.now();
  if (!options.force && cachedWallet && now - cachedAt < CACHE_TTL_MS) {
    return cachedWallet;
  }
  if (!options.force && inflight) {
    return inflight;
  }

  const request = fetch("/api/billing/wallet?summary=1", { cache: "no-store" })
    .then(async (res) => {
      if (res.status === 401) {
        cachedWallet = null;
        cachedAt = 0;
        return null;
      }
      if (!res.ok) return cachedWallet;
      const data = await res.json().catch(() => null);
      if (data?.success === true && data?.wallet) {
        const snapshot: ClientWalletSnapshot = {
          paidBalance: Number(data.wallet.paidBalance ?? 0),
          bonusBalance: Number(data.wallet.bonusBalance ?? 0),
          totalBalance: Number(data.wallet.totalBalance ?? 0),
        };
        cachedWallet = snapshot;
        cachedAt = Date.now();
        return snapshot;
      }
      return cachedWallet;
    })
    .catch(() => cachedWallet)
    .finally(() => {
      inflight = null;
    });

  inflight = request;
  return request;
}