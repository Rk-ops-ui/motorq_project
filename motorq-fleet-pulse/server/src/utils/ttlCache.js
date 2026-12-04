/**
 * Lightweight TTL query cache with hit/miss and latency observability
 * for Customer-Facing Fleet Dashboards and Internal Diagnostics.
 */
export class TtlCache {
  constructor(defaultTtlMs = 5000) {
    this.defaultTtlMs = defaultTtlMs;
    this.store = new Map();
    this.hits = 0;
    this.misses = 0;
    this.latenciesMs = [];
  }

  async getOrSet(key, fn, ttlMs = this.defaultTtlMs) {
    const start = performance.now();
    const existing = this.store.get(key);

    if (existing && existing.expiresAt > Date.now()) {
      this.hits += 1;
      const elapsedMs = Number((performance.now() - start).toFixed(2));
      this.recordLatency(elapsedMs);
      return { value: existing.value, cacheStatus: 'HIT', queryTimeMs: elapsedMs };
    }

    if (existing) {
      this.store.delete(key);
    }

    this.misses += 1;
    const value = await fn();
    this.store.set(key, { value, expiresAt: Date.now() + ttlMs });
    const elapsedMs = Number((performance.now() - start).toFixed(2));
    this.recordLatency(elapsedMs);
    return { value, cacheStatus: 'MISS', queryTimeMs: elapsedMs };
  }

  invalidatePrefix(prefix) {
    for (const key of this.store.keys()) {
      if (key.startsWith(prefix)) {
        this.store.delete(key);
      }
    }
  }

  clear() {
    this.store.clear();
  }

  recordLatency(ms) {
    this.latenciesMs.push(ms);
    if (this.latenciesMs.length > 200) {
      this.latenciesMs.shift();
    }
  }

  getStats() {
    const total = this.hits + this.misses;
    const hitRatePct = total === 0 ? 0 : Number(((this.hits / total) * 100).toFixed(1));
    const sorted = [...this.latenciesMs].sort((a, b) => a - b);
    const avgMs =
      sorted.length === 0
        ? 0
        : Number((sorted.reduce((sum, val) => sum + val, 0) / sorted.length).toFixed(2));
    const p95Ms =
      sorted.length === 0
        ? 0
        : sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))];

    return {
      entries: this.store.size,
      hits: this.hits,
      misses: this.misses,
      hitRatePct,
      avgLatencyMs: avgMs,
      p95LatencyMs: p95Ms,
    };
  }
}
