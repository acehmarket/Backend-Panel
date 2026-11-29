import { getCompressionSettings } from './cacheManager';
import {
  calculateCompressionStats,
  clampQuality,
  computeTargetDimensions,
  replaceFileExtension,
  resolveCompressionOutputMime,
  shouldSkipCompression,
} from './imageCompressionUtils';
import type { ImageCompressionSettings, ImageCompressionStats } from '../types/editorial';

export interface CompressedUploadPayload {
  filename: string;
  mimeType: string;
  dataBase64: string;
  blob: Blob;
  stats: ImageCompressionStats;
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Gagal membaca hasil kompresi gambar.'));
      }
    };
    reader.onerror = () => reject(new Error('Gagal mengonversi gambar ke base64.'));
    reader.readAsDataURL(blob);
  });
}

async function decodeImageDimensions(
  file: Blob,
): Promise<{
  width: number;
  height: number;
  drawToCanvas: (ctx: CanvasRenderingContext2D, w: number, h: number) => void;
  cleanup: () => void;
}> {
  if (typeof createImageBitmap === 'function') {
    const bitmap = await createImageBitmap(file);
    return {
      width: bitmap.width,
      height: bitmap.height,
      drawToCanvas: (ctx, w, h) => ctx.drawImage(bitmap, 0, 0, w, h),
      cleanup: () => bitmap.close(),
    };
  }

  const objectUrl = URL.createObjectURL(file);
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('File gambar tidak dapat didekode oleh browser.'));
    el.src = objectUrl;
  });

  return {
    width: img.naturalWidth || img.width || 1,
    height: img.naturalHeight || img.height || 1,
    drawToCanvas: (ctx, w, h) => ctx.drawImage(img, 0, 0, w, h),
    cleanup: () => URL.revokeObjectURL(objectUrl),
  };
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality: number,
): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), mimeType, quality);
  });
}

export async function compressImageBeforeUpload(
  file: File,
  overrides?: Partial<ImageCompressionSettings>,
): Promise<CompressedUploadPayload> {
  const settings: ImageCompressionSettings = {
    ...getCompressionSettings(),
    ...overrides,
  };
  const inputMime = (file.type || 'image/jpeg').toLowerCase();
  const skipCheck = shouldSkipCompression(inputMime, file.size, settings);

  if (skipCheck.skip) {
    const dataBase64 = await blobToDataUrl(file);
    return {
      filename: file.name,
      mimeType: inputMime === 'image/jpg' ? 'image/jpeg' : inputMime,
      dataBase64,
      blob: file,
      stats: calculateCompressionStats({
        originalBytes: file.size,
        compressedBytes: file.size,
        originalWidth: 0,
        originalHeight: 0,
        width: 0,
        height: 0,
        originalMimeType: inputMime,
        outputMimeType: inputMime,
        wasCompressed: false,
        skipReason: skipCheck.reason,
      }),
    };
  }

  let decoded: Awaited<ReturnType<typeof decodeImageDimensions>> | null = null;
  try {
    decoded = await decodeImageDimensions(file);
    const { width, height, resized } = computeTargetDimensions(
      decoded.width,
      decoded.height,
      settings.maxWidth,
      settings.maxHeight,
    );

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas 2D context tidak tersedia.');
    }

    const targetMime = resolveCompressionOutputMime(inputMime, settings.outputFormat);
    if (targetMime === 'image/jpeg') {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, width, height);
    }
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    decoded.drawToCanvas(ctx, width, height);

    const quality = clampQuality(settings.quality);
    let encodedBlob = await canvasToBlob(canvas, targetMime, quality);
    let finalMime = targetMime;

    // Fallback to JPEG if WebP encoding isn't supported
    if ((!encodedBlob || (targetMime === 'image/webp' && encodedBlob.type !== 'image/webp')) && targetMime !== 'image/jpeg') {
      finalMime = 'image/jpeg';
      encodedBlob = await canvasToBlob(canvas, finalMime, quality);
    }

    // Keep original if compression made it larger and no resize occurred
    if (!encodedBlob || (!resized && encodedBlob.size >= file.size)) {
      const dataBase64 = await blobToDataUrl(file);
      return {
        filename: file.name,
        mimeType: inputMime === 'image/jpg' ? 'image/jpeg' : inputMime,
        dataBase64,
        blob: file,
        stats: calculateCompressionStats({
          originalBytes: file.size,
          compressedBytes: file.size,
          originalWidth: decoded.width,
          originalHeight: decoded.height,
          width: decoded.width,
          height: decoded.height,
          originalMimeType: inputMime,
          outputMimeType: inputMime,
          wasCompressed: false,
          skipReason: 'already-optimal',
        }),
      };
    }

    const finalFilename = replaceFileExtension(file.name, finalMime);
    const dataBase64 = await blobToDataUrl(encodedBlob);

    return {
      filename: finalFilename,
      mimeType: finalMime,
      dataBase64,
      blob: encodedBlob,
      stats: calculateCompressionStats({
        originalBytes: file.size,
        compressedBytes: encodedBlob.size,
        originalWidth: decoded.width,
        originalHeight: decoded.height,
        width,
        height,
        originalMimeType: inputMime,
        outputMimeType: finalMime,
        wasCompressed: true,
      }),
    };
  } catch {
    // Safe fallback to original un-modified image if Canvas decode fails
    const dataBase64 = await blobToDataUrl(file);
    return {
      filename: file.name,
      mimeType: inputMime === 'image/jpg' ? 'image/jpeg' : inputMime,
      dataBase64,
      blob: file,
      stats: calculateCompressionStats({
        originalBytes: file.size,
        compressedBytes: file.size,
        originalWidth: 0,
        originalHeight: 0,
        width: 0,
        height: 0,
        originalMimeType: inputMime,
        outputMimeType: inputMime,
        wasCompressed: false,
        skipReason: 'fallback-original',
      }),
    };
  } finally {
    decoded?.cleanup();
  }
}
