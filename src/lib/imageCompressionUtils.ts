import type {
  ImageCompressionSettings,
  ImageCompressionStats,
  ImageOutputFormat,
} from '../types/editorial';

export const DEFAULT_COMPRESSION_SETTINGS: ImageCompressionSettings = {
  enabled: true,
  maxWidth: 1600,
  maxHeight: 1600,
  quality: 0.82,
  outputFormat: 'image/webp',
  minBytesToCompress: 15 * 1024,
};

export function clampQuality(quality: number): number {
  if (!Number.isFinite(quality)) return 0.82;
  return Math.min(0.95, Math.max(0.35, Number(quality.toFixed(2))));
}

export function computeTargetDimensions(
  srcWidth: number,
  srcHeight: number,
  maxWidth: number,
  maxHeight: number,
): { width: number; height: number; resized: boolean } {
  const safeW = Math.max(1, Math.round(srcWidth));
  const safeH = Math.max(1, Math.round(srcHeight));
  const boundW = Math.max(64, Math.round(maxWidth));
  const boundH = Math.max(64, Math.round(maxHeight));

  if (safeW <= boundW && safeH <= boundH) {
    return { width: safeW, height: safeH, resized: false };
  }

  const ratio = Math.min(boundW / safeW, boundH / safeH);
  return {
    width: Math.max(1, Math.round(safeW * ratio)),
    height: Math.max(1, Math.round(safeH * ratio)),
    resized: true,
  };
}

export function resolveCompressionOutputMime(
  inputMime: string,
  preference: ImageOutputFormat,
): string {
  const normalized = inputMime.trim().toLowerCase();
  if (normalized === 'image/gif') {
    return 'image/gif';
  }
  if (preference === 'original') {
    if (normalized === 'image/jpg') return 'image/jpeg';
    return normalized || 'image/jpeg';
  }
  return preference;
}

export function shouldSkipCompression(
  mimeType: string,
  byteLength: number,
  settings: ImageCompressionSettings,
): { skip: boolean; reason?: string } {
  if (!settings.enabled) {
    return { skip: true, reason: 'disabled' };
  }
  const normalized = mimeType.trim().toLowerCase();
  if (normalized === 'image/gif') {
    return { skip: true, reason: 'animated-gif-preserved' };
  }
  if (!['image/jpeg', 'image/jpg', 'image/png', 'image/webp'].includes(normalized)) {
    return { skip: true, reason: 'unsupported-mime' };
  }
  if (byteLength > 0 && byteLength < settings.minBytesToCompress) {
    return { skip: true, reason: 'below-size-threshold' };
  }
  return { skip: false };
}

export function replaceFileExtension(filename: string, mimeType: string): string {
  const extMap: Record<string, string> = {
    'image/webp': 'webp',
    'image/jpeg': 'jpg',
    'image/jpg': 'jpg',
    'image/png': 'png',
    'image/gif': 'gif',
  };
  const nextExt = extMap[mimeType.toLowerCase()] ?? 'webp';
  const trimmed = filename.trim() || 'image';
  const base = trimmed.replace(/\.[^.]+$/, '');
  return `${base}.${nextExt}`;
}

export function calculateCompressionStats(input: {
  originalBytes: number;
  compressedBytes: number;
  originalWidth: number;
  originalHeight: number;
  width: number;
  height: number;
  originalMimeType: string;
  outputMimeType: string;
  wasCompressed: boolean;
  skipReason?: string;
}): ImageCompressionStats {
  const originalBytes = Math.max(0, Math.round(input.originalBytes));
  const compressedBytes = Math.max(0, Math.round(input.compressedBytes));
  const savedBytes = Math.max(0, originalBytes - compressedBytes);
  const savedPercent =
    originalBytes > 0 ? Math.max(0, Math.round((savedBytes / originalBytes) * 100)) : 0;

  return {
    originalBytes,
    compressedBytes,
    savedBytes,
    savedPercent,
    originalWidth: input.originalWidth,
    originalHeight: input.originalHeight,
    width: input.width,
    height: input.height,
    originalMimeType: input.originalMimeType,
    outputMimeType: input.outputMimeType,
    wasCompressed: input.wasCompressed,
    skipReason: input.skipReason,
  };
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
