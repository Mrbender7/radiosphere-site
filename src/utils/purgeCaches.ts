/**
 * Unregister service workers and delete Cache Storage, never waiting more than
 * `maxMs`: in Edge and installed PWAs these calls can stay pending forever,
 * which used to leave the "Clear cache & reload" button without any effect.
 */
export async function purgeServiceWorkersAndCaches(maxMs = 3000): Promise<void> {
  const work = (async () => {
    try {
      if (typeof navigator !== "undefined" && "serviceWorker" in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((r) => r.unregister().catch(() => false)));
      }
    } catch {
      /* noop */
    }
    try {
      if (typeof window !== "undefined" && "caches" in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k).catch(() => false)));
      }
    } catch {
      /* noop */
    }
  })();
  await Promise.race([work, new Promise<void>((resolve) => setTimeout(resolve, maxMs))]);
}

/** Reload on a fresh URL so neither the browser nor a proxy returns a stale page. */
export function reloadFresh(): void {
  try {
    const url = new URL(window.location.href);
    url.searchParams.set("_rs", String(Date.now()));
    window.location.replace(url.toString());
  } catch {
    try { window.location.reload(); } catch { /* noop */ }
  }
}
