// Cache the live WhatsApp Web revision across all number slots; never discard a good revision on lookup failure.
export function createWaVersion({ lookup, fallback, now = Date.now, ttl = 6 * 60 * 60 * 1000, retryAfter = 30000, warn = console.error }) {
  let version = [...fallback], expiresAt = 0, nextLookup = 0, pending = null;
  const valid = value => Array.isArray(value) && value.length === 3 && value.every(n => Number.isSafeInteger(n) && n >= 0);
  return {
    invalidate() { expiresAt = 0; },
    async get() {
      if (pending) return pending;
      if (now() < expiresAt || now() < nextLookup) return [...version];
      nextLookup = now() + retryAfter;
      pending = (async () => {
        try {
          const result = await lookup({ signal: AbortSignal.timeout(10000) });
          if (!result.isLatest || !valid(result.version)) throw new Error('Live revision unavailable');
          version = [...result.version];
          expiresAt = now() + ttl;
        } catch {
          warn('WhatsApp Web version lookup failed; keeping the last known revision');
        }
        return [...version];
      })();
      try { return await pending; } finally { pending = null; }
    },
  };
}
