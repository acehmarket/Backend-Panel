import { apiRequest } from './apiClient';
import { clampQuality, DEFAULT_COMPRESSION_SETTINGS } from './imageCompressionUtils';
import type {
  CacheClearScope,
  CacheStatsDto,
  ClearCacheResultDto,
  ImageCompressionSettings,
  ImageOutputFormat,
} from '../types/editorial';

const COMPRESSION_PREFS_KEY = 'haze_media_compression_prefs';
const CACHE_KEY_PREFIX = 'haze_cache_';

function isValidOutputFormat(val: unknown): val is ImageOutputFormat {
  return val === 'image/webp' || val === 'image/jpeg' || val === 'original';
}

export function getCompressionSettings(): ImageCompressionSettings {
  if (typeof window === 'undefined' || !window.localStorage) {
    return DEFAULT_COMPRESSION_SETTINGS;
  }
  try {
    const raw = window.localStorage.getItem(COMPRESSION_PREFS_KEY);
    if (!raw) return DEFAULT_COMPRESSION_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<ImageCompressionSettings>;
    return {
      enabled: typeof parsed.enabled === 'boolean' ? parsed.enabled : DEFAULT_COMPRESSION_SETTINGS.enabled,
      maxWidth:
        typeof parsed.maxWidth === 'number' && Number.isFinite(parsed.maxWidth)
          ? Math.min(3840, Math.max(128, Math.round(parsed.maxWidth)))
          : DEFAULT_COMPRESSION_SETTINGS.maxWidth,
      maxHeight:
        typeof parsed.maxHeight === 'number' && Number.isFinite(parsed.maxHeight)
          ? Math.min(3840, Math.max(128, Math.round(parsed.maxHeight)))
          : DEFAULT_COMPRESSION_SETTINGS.maxHeight,
      quality:
        typeof parsed.quality === 'number'
          ? clampQuality(parsed.quality)
          : DEFAULT_COMPRESSION_SETTINGS.quality,
      outputFormat: isValidOutputFormat(parsed.outputFormat)
        ? parsed.outputFormat
        : DEFAULT_COMPRESSION_SETTINGS.outputFormat,
      minBytesToCompress:
        typeof parsed.minBytesToCompress === 'number' && parsed.minBytesToCompress >= 0
          ? Math.round(parsed.minBytesToCompress)
          : DEFAULT_COMPRESSION_SETTINGS.minBytesToCompress,
    };
  } catch {
    return DEFAULT_COMPRESSION_SETTINGS;
  }
}

export function saveCompressionSettings(
  next: ImageCompressionSettings,
): ImageCompressionSettings {
  const sanitized: ImageCompressionSettings = {
    enabled: Boolean(next.enabled),
    maxWidth: Math.min(3840, Math.max(128, Math.round(next.maxWidth || 1600))),
    maxHeight: Math.min(3840, Math.max(128, Math.round(next.maxHeight || 1600))),
    quality: clampQuality(next.quality),
    outputFormat: isValidOutputFormat(next.outputFormat) ? next.outputFormat : 'image/webp',
    minBytesToCompress: Math.max(0, Math.round(next.minBytesToCompress || 0)),
  };

  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.setItem(COMPRESSION_PREFS_KEY, JSON.stringify(sanitized));
    } catch {
      // Ignore storage quota errors
    }
  }
  return sanitized;
}

export async function inspectBrowserCaches(): Promise<{
  cacheBuckets: string[];
  appStorageKeys: number;
  estimatedStorageBytes: number;
}> {
  let cacheBuckets: string[] = [];
  if (typeof window !== 'undefined' && 'caches' in window) {
    try {
      cacheBuckets = await window.caches.keys();
    } catch {
      cacheBuckets = [];
    }
  }

  let appStorageKeys = 0;
  let estimatedStorageBytes = 0;
  if (typeof window !== 'undefined') {
    for (const storage of [window.localStorage, window.sessionStorage]) {
      if (!storage) continue;
      try {
        for (let i = 0; i < storage.length; i += 1) {
          const k = storage.key(i);
          if (!k) continue;
          // Do not touch Firebase Auth SDK internal keys
          if (k.startsWith('firebase:') || k === COMPRESSION_PREFS_KEY) continue;
          appStorageKeys += 1;
          const v = storage.getItem(k) ?? '';
          estimatedStorageBytes += (k.length + v.length) * 2;
        }
      } catch {
        // Ignore storage read restrictions
      }
    }
  }

  return {
    cacheBuckets,
    appStorageKeys,
    estimatedStorageBytes,
  };
}

export async function clearBrowserCaches(
  scopes: CacheClearScope[] = ['all'],
): Promise<{
  deletedCacheBuckets: number;
  clearedStorageKeys: number;
}> {
  const clearAll = scopes.includes('all');
  let deletedCacheBuckets = 0;
  let clearedStorageKeys = 0;

  if ((clearAll || scopes.includes('browser_cache')) && typeof window !== 'undefined' && 'caches' in window) {
    try {
      const names = await window.caches.keys();
      for (const name of names) {
        const deleted = await window.caches.delete(name);
        if (deleted) deletedCacheBuckets += 1;
      }
    } catch {
      // Ignore CacheStorage restrictions
    }
  }

  if ((clearAll || scopes.includes('storage_cache')) && typeof window !== 'undefined') {
    for (const storage of [window.localStorage, window.sessionStorage]) {
      if (!storage) continue;
      try {
        const keysToRemove: string[] = [];
        for (let i = 0; i < storage.length; i += 1) {
          const k = storage.key(i);
          if (!k) continue;
          // Preserve Firebase Auth persistence and compression user prefs
          if (k.startsWith('firebase:') || k === COMPRESSION_PREFS_KEY) continue;
          if (k.startsWith(CACHE_KEY_PREFIX) || clearAll) {
            keysToRemove.push(k);
          }
        }
        for (const k of keysToRemove) {
          storage.removeItem(k);
          clearedStorageKeys += 1;
        }
      } catch {
        // Ignore storage write restrictions
      }
    }
  }

  return {
    deletedCacheBuckets,
    clearedStorageKeys,
  };
}

export async function fetchServerCacheStats(): Promise<CacheStatsDto> {
  return apiRequest<CacheStatsDto>('/system/cache-stats');
}

export async function clearSystemCachesOnServer(
  token: string,
  scopes: CacheClearScope[] = ['all'],
): Promise<ClearCacheResultDto> {
  return apiRequest<ClearCacheResultDto>('/system/clear-cache', {
    method: 'POST',
    token,
    body: { scopes },
  });
}
