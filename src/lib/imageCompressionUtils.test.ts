import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateCompressionStats,
  clampQuality,
  computeTargetDimensions,
  formatBytes,
  replaceFileExtension,
  resolveCompressionOutputMime,
  shouldSkipCompression,
  DEFAULT_COMPRESSION_SETTINGS,
} from './imageCompressionUtils';

test('computeTargetDimensions scales down preserving aspect ratio without upscaling', () => {
  assert.deepEqual(computeTargetDimensions(3200, 1800, 1600, 1600), {
    width: 1600,
    height: 900,
    resized: true,
  });
  assert.deepEqual(computeTargetDimensions(1200, 2400, 1600, 1200), {
    width: 600,
    height: 1200,
    resized: true,
  });
  assert.deepEqual(computeTargetDimensions(800, 600, 1600, 1600), {
    width: 800,
    height: 600,
    resized: false,
  });
});

test('shouldSkipCompression respects disabled mode, GIF preservation, and size threshold', () => {
  assert.equal(
    shouldSkipCompression('image/gif', 400_000, DEFAULT_COMPRESSION_SETTINGS).skip,
    true,
  );
  assert.equal(
    shouldSkipCompression('image/png', 8_000, DEFAULT_COMPRESSION_SETTINGS).skip,
    true,
  );
  assert.equal(
    shouldSkipCompression('image/jpeg', 250_000, DEFAULT_COMPRESSION_SETTINGS).skip,
    false,
  );
  assert.equal(
    shouldSkipCompression('image/jpeg', 250_000, {
      ...DEFAULT_COMPRESSION_SETTINGS,
      enabled: false,
    }).skip,
    true,
  );
});

test('resolveCompressionOutputMime and replaceFileExtension format output cleanly', () => {
  assert.equal(resolveCompressionOutputMime('image/png', 'image/webp'), 'image/webp');
  assert.equal(resolveCompressionOutputMime('image/jpg', 'original'), 'image/jpeg');
  assert.equal(resolveCompressionOutputMime('image/gif', 'image/webp'), 'image/gif');
  assert.equal(replaceFileExtension('berita-utama.PNG', 'image/webp'), 'berita-utama.webp');
  assert.equal(clampQuality(1.5), 0.95);
  assert.equal(clampQuality(0.1), 0.35);
});

test('calculateCompressionStats and formatBytes compute accurate savings', () => {
  const stats = calculateCompressionStats({
    originalBytes: 1_000_000,
    compressedBytes: 200_000,
    originalWidth: 3200,
    originalHeight: 1800,
    width: 1600,
    height: 900,
    originalMimeType: 'image/jpeg',
    outputMimeType: 'image/webp',
    wasCompressed: true,
  });
  assert.equal(stats.savedBytes, 800_000);
  assert.equal(stats.savedPercent, 80);
  assert.equal(formatBytes(0), '0 B');
  assert.equal(formatBytes(2048), '2.0 KB');
  assert.equal(formatBytes(1_572_864), '1.50 MB');
});
