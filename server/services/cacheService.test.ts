import test from 'node:test';
import assert from 'node:assert/strict';
import { ServerCacheService } from './cacheService.ts';

test('ServerCacheService caches values, expires TTL, and tracks hits/misses', () => {
  const svc = new ServerCacheService();
  assert.equal(svc.getEpoch(), 1);
  assert.equal(svc.get('analytics', 'summary', 1000), undefined);

  svc.set('analytics', 'summary', { views: 100 }, 5000, 1000);
  const hit = svc.get<{ views: number }>('analytics', 'summary', 2000);
  assert.deepEqual(hit, { views: 100 });

  const expired = svc.get('analytics', 'summary', 7000);
  assert.equal(expired, undefined);

  const stats = svc.getStats();
  assert.equal(stats.totalEntries, 0);
  const analyticsBucket = stats.buckets.find((b) => b.bucket === 'analytics');
  assert.equal(analyticsBucket?.hits, 1);
  assert.equal(analyticsBucket?.misses, 2);
});

test('ServerCacheService clearScopes clears targeted or all buckets and bumps cacheEpoch', () => {
  const svc = new ServerCacheService();
  svc.set('analytics', 'k1', { a: 1 }, 60_000, 1000);
  svc.set('site_config', 'public', { name: 'Haze' }, 60_000, 1000);
  svc.set('database_sql', 'schema.sql', 'CREATE TABLE ...', 60_000, 1000);

  const sqlClear = svc.clearScopes(['sql_cache'], 'Admin Test');
  assert.equal(sqlClear.clearedEntries, 1);
  assert.equal(sqlClear.cacheEpoch, 2);
  assert.equal(svc.get('database_sql', 'schema.sql', 2000), undefined);
  assert.deepEqual(svc.get('analytics', 'k1', 2000), { a: 1 });

  const fullClear = svc.clearScopes(['all'], 'Admin Test');
  assert.equal(fullClear.clearedEntries, 2);
  assert.equal(fullClear.cacheEpoch, 3);
  assert.equal(svc.getStats().totalEntries, 0);
});
