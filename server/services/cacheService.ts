import fs from 'node:fs';
import path from 'node:path';

export type ServerCacheBucket = 'analytics' | 'site_config' | 'database_sql' | 'guides';

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
  sizeBytes: number;
  createdAt: number;
}

interface BucketMetrics {
  hits: number;
  misses: number;
}

const ALL_BUCKETS: ServerCacheBucket[] = ['analytics', 'site_config', 'database_sql', 'guides'];

export class ServerCacheService {
  private buckets = new Map<ServerCacheBucket, Map<string, CacheEntry<unknown>>>();
  private metrics = new Map<ServerCacheBucket, BucketMetrics>();
  private cacheEpoch = 1;
  private lastClearedAt: string | null = null;
  private lastClearedBy: string | null = null;

  constructor() {
    for (const bucket of ALL_BUCKETS) {
      this.buckets.set(bucket, new Map());
      this.metrics.set(bucket, { hits: 0, misses: 0 });
    }
  }

  getEpoch(): number {
    return this.cacheEpoch;
  }

  get<T>(bucket: ServerCacheBucket, key: string, now = Date.now()): T | undefined {
    const store = this.buckets.get(bucket);
    const metric = this.metrics.get(bucket);
    if (!store || !metric) return undefined;

    const entry = store.get(key);
    if (!entry) {
      metric.misses += 1;
      return undefined;
    }

    if (entry.expiresAt <= now) {
      store.delete(key);
      metric.misses += 1;
      return undefined;
    }

    metric.hits += 1;
    return entry.value as T;
  }

  set<T>(bucket: ServerCacheBucket, key: string, value: T, ttlMs = 60_000, now = Date.now()): void {
    const store = this.buckets.get(bucket);
    if (!store) return;

    let sizeBytes = 128;
    try {
      sizeBytes = Buffer.byteLength(typeof value === 'string' ? value : JSON.stringify(value), 'utf8');
    } catch {
      sizeBytes = 256;
    }

    store.set(key, {
      value,
      expiresAt: now + Math.max(1_000, ttlMs),
      sizeBytes,
      createdAt: now,
    });
  }

  invalidateBucket(bucket: ServerCacheBucket): number {
    const store = this.buckets.get(bucket);
    if (!store) return 0;
    const count = store.size;
    store.clear();
    return count;
  }

  clearScopes(
    scopes: string[],
    actorName = 'System',
  ): {
    clearedScopes: string[];
    clearedEntries: number;
    cacheEpoch: number;
    clearedAt: string;
    clearedBy: string;
  } {
    const normalized = scopes.length > 0 ? scopes : ['all'];
    const clearAll = normalized.includes('all');
    const targetBuckets = new Set<ServerCacheBucket>();

    if (clearAll || normalized.includes('api_cache')) {
      targetBuckets.add('analytics');
      targetBuckets.add('site_config');
      targetBuckets.add('guides');
    }
    if (clearAll || normalized.includes('sql_cache')) {
      targetBuckets.add('database_sql');
    }

    let clearedEntries = 0;
    for (const bucket of targetBuckets) {
      clearedEntries += this.invalidateBucket(bucket);
    }

    this.cacheEpoch += 1;
    this.lastClearedAt = new Date().toISOString();
    this.lastClearedBy = actorName;

    return {
      clearedScopes: Array.from(new Set(normalized)),
      clearedEntries,
      cacheEpoch: this.cacheEpoch,
      clearedAt: this.lastClearedAt,
      clearedBy: actorName,
    };
  }

  pruneExpired(now = Date.now()): number {
    let removed = 0;
    for (const store of this.buckets.values()) {
      for (const [k, entry] of store.entries()) {
        if (entry.expiresAt <= now) {
          store.delete(k);
          removed += 1;
        }
      }
    }
    return removed;
  }

  getStats(uploadsDir?: string) {
    this.pruneExpired();

    let totalEntries = 0;
    let totalEstimatedBytes = 0;
    const bucketSummaries = ALL_BUCKETS.map((bucket) => {
      const store = this.buckets.get(bucket)!;
      const metric = this.metrics.get(bucket)!;
      let estimatedBytes = 0;
      for (const entry of store.values()) {
        estimatedBytes += entry.sizeBytes;
      }
      totalEntries += store.size;
      totalEstimatedBytes += estimatedBytes;
      return {
        bucket,
        entries: store.size,
        estimatedBytes,
        hits: metric.hits,
        misses: metric.misses,
      };
    });

    let fileCount = 0;
    let uploadTotalBytes = 0;
    if (uploadsDir && fs.existsSync(uploadsDir)) {
      try {
        const entries = fs.readdirSync(uploadsDir, { withFileTypes: true });
        for (const item of entries) {
          if (!item.isFile() || item.name.startsWith('.')) continue;
          const filePath = path.resolve(uploadsDir, item.name);
          if (!filePath.startsWith(uploadsDir + path.sep)) continue;
          const stat = fs.statSync(filePath);
          fileCount += 1;
          uploadTotalBytes += stat.size;
        }
      } catch {
        // Ignore transient filesystem read errors
      }
    }

    return {
      cacheEpoch: this.cacheEpoch,
      lastClearedAt: this.lastClearedAt,
      lastClearedBy: this.lastClearedBy,
      totalEntries,
      totalEstimatedBytes,
      buckets: bucketSummaries,
      uploads: {
        fileCount,
        totalBytes: uploadTotalBytes,
      },
    };
  }
}

export const cacheService = new ServerCacheService();
