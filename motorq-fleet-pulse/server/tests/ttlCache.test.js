import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { TtlCache } from '../src/utils/ttlCache.js';

describe('TtlCache', () => {
  it('tracks MISS then HIT and supports prefix invalidation', async () => {
    const cache = new TtlCache(2000);
    let calls = 0;

    const first = await cache.getOrSet('overview:all:24', async () => {
      calls += 1;
      return { total: 12 };
    });
    assert.equal(first.cacheStatus, 'MISS');
    assert.deepEqual(first.value, { total: 12 });
    assert.equal(calls, 1);

    const second = await cache.getOrSet('overview:all:24', async () => {
      calls += 1;
      return { total: 99 };
    });
    assert.equal(second.cacheStatus, 'HIT');
    assert.deepEqual(second.value, { total: 12 });
    assert.equal(calls, 1);

    cache.invalidatePrefix('overview:');
    const third = await cache.getOrSet('overview:all:24', async () => {
      calls += 1;
      return { total: 13 };
    });
    assert.equal(third.cacheStatus, 'MISS');
    assert.deepEqual(third.value, { total: 13 });

    const stats = cache.getStats();
    assert.equal(stats.hits, 1);
    assert.equal(stats.misses, 2);
    assert.equal(stats.hitRatePct, 33.3);
  });

  it('expires entries after TTL elapses', async () => {
    const cache = new TtlCache(30);
    await cache.getOrSet('k1', async () => 'v1');
    await new Promise((r) => setTimeout(r, 45));
    const afterExpiry = await cache.getOrSet('k1', async () => 'v2');
    assert.equal(afterExpiry.cacheStatus, 'MISS');
    assert.equal(afterExpiry.value, 'v2');
  });
});
