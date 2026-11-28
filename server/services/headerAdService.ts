import { isSafeAssetUrl } from './rbacService.ts';

export type AdFormatType = 'html_size' | 'manual_image';
export type AdPlacement =
  | 'header_banner'
  | 'sidebar_rect'
  | 'in_article'
  | 'footer_banner';

export type AdSizePreset =
  | '728x90'
  | '300x250'
  | '336x280'
  | '160x600'
  | '320x100'
  | '970x250'
  | 'responsive'
  | 'custom';

export interface CustomMetaTag {
  name: string;
  content: string;
}

export interface SiteHeaderSettings {
  enabled: boolean;
  gscVerificationToken: string;
  gaMeasurementId: string;
  adsenseClientId: string;
  customMetaTags: CustomMetaTag[];
  updatedAt: string;
  updatedBy: string;
}

export interface AdSlotRecord {
  id: string;
  name: string;
  formatType: AdFormatType;
  placement: AdPlacement;
  sizePreset: AdSizePreset;
  width: number;
  height: number;
  responsive: boolean;
  active: boolean;
  // Structured AdSense attributes (when formatType === 'html_size')
  adsenseClientId: string;
  adsenseSlotId: string;
  adsenseFormat: string;
  fullWidthResponsive: boolean;
  sanitizedHtmlSnippet: string;
  // Manual Display Image attributes (when formatType === 'manual_image')
  imageUrl: string;
  targetUrl: string;
  altText: string;
  sponsorLabel: string;
  createdAt: string;
  updatedAt: string;
}

export const AD_SIZE_DIMENSIONS: Record<Exclude<AdSizePreset, 'custom' | 'responsive'>, { width: number; height: number; label: string }> = {
  '728x90': { width: 728, height: 90, label: 'Leaderboard (728 × 90)' },
  '300x250': { width: 300, height: 250, label: 'Medium Rectangle (300 × 250)' },
  '336x280': { width: 336, height: 280, label: 'Large Rectangle (336 × 280)' },
  '160x600': { width: 160, height: 600, label: 'Wide Skyscraper (160 × 600)' },
  '320x100': { width: 320, height: 100, label: 'Mobile Banner (320 × 100)' },
  '970x250': { width: 970, height: 250, label: 'Billboard (970 × 250)' },
};

const BLOCKED_META_NAMES = new Set([
  'referrer',
  'content-security-policy',
  'refresh',
  'viewport',
]);

export function isSafeClickUrl(url: string): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function extractGscToken(rawInput: string): { token: string; error?: string } {
  const trimmed = rawInput.trim();
  if (!trimmed) return { token: '' };

  if (trimmed.includes('<')) {
    const metaMatch = trimmed.match(
      /<meta\b[^>]*name\s*=\s*["']google-site-verification["'][^>]*content\s*=\s*["']([^"']+)["'][^>]*>/i,
    ) || trimmed.match(
      /<meta\b[^>]*content\s*=\s*["']([^"']+)["'][^>]*name\s*=\s*["']google-site-verification["'][^>]*>/i,
    );
    if (!metaMatch) {
      return {
        token: '',
        error: 'Tag GSC harus berupa <meta name="google-site-verification" content="..."> atau token verifikasi.',
      };
    }
    const candidate = metaMatch[1].trim();
    if (!/^[a-zA-Z0-9._\-]{8,128}$/.test(candidate)) {
      return { token: '', error: 'Token verifikasi GSC mengandung karakter tidak valid.' };
    }
    return { token: candidate };
  }

  if (!/^[a-zA-Z0-9._\-]{8,128}$/.test(trimmed)) {
    return {
      token: '',
      error: 'Token GSC harus 8-128 karakter alfanumerik (atau tempel tag <meta> google-site-verification).',
    };
  }
  return { token: trimmed };
}

export function extractGaMeasurementId(rawInput: string): { id: string; error?: string } {
  const trimmed = rawInput.trim();
  if (!trimmed) return { id: '' };

  if (trimmed.includes('<')) {
    const lower = trimmed.toLowerCase();
    if (lower.includes('javascript:') || /on\w+\s*=/.test(lower)) {
      return { id: '', error: 'Snippet Google Analytics mengandung atribut atau skema tidak diizinkan.' };
    }
    // Validate allowed script domains if script tags exist
    const srcMatches = [...trimmed.matchAll(/<script\b[^>]*src\s*=\s*["']([^"']+)["']/gi)];
    for (const match of srcMatches) {
      try {
        const parsed = new URL(match[1]);
        if (parsed.protocol !== 'https:' || parsed.hostname !== 'www.googletagmanager.com') {
          return {
            id: '',
            error: 'Script Google Analytics hanya diizinkan dari https://www.googletagmanager.com.',
          };
        }
      } catch {
        return { id: '', error: 'URL script Google Analytics tidak valid.' };
      }
    }
    const idMatch = trimmed.match(/\b(G-[A-Z0-9]{6,20}|GT-[A-Z0-9]{6,20}|UA-\d{4,10}-\d{1,4})\b/);
    if (!idMatch) {
      return {
        id: '',
        error: 'Measurement ID GA4 (contoh: G-XXXXXXXXXX) tidak ditemukan pada snippet.',
      };
    }
    return { id: idMatch[1] };
  }

  if (!/^(G-[A-Z0-9]{6,20}|GT-[A-Z0-9]{6,20}|UA-\d{4,10}-\d{1,4})$/.test(trimmed)) {
    return {
      id: '',
      error: 'Format Measurement ID GA harus G-XXXXXXXXXX, GT-XXXXXXXX, atau UA-XXXX-X.',
    };
  }
  return { id: trimmed };
}

export function extractAdsenseClientId(rawInput: string): { clientId: string; error?: string } {
  const trimmed = rawInput.trim();
  if (!trimmed) return { clientId: '' };

  if (trimmed.includes('<')) {
    const lower = trimmed.toLowerCase();
    if (lower.includes('javascript:') || /on\w+\s*=/.test(lower)) {
      return { clientId: '', error: 'Snippet AdSense mengandung atribut atau skema tidak diizinkan.' };
    }
    const srcMatches = [...trimmed.matchAll(/<script\b[^>]*src\s*=\s*["']([^"']+)["']/gi)];
    for (const match of srcMatches) {
      try {
        const parsed = new URL(match[1]);
        if (parsed.protocol !== 'https:' || parsed.hostname !== 'pagead2.googlesyndication.com') {
          return {
            clientId: '',
            error: 'Script Google AdSense hanya diizinkan dari https://pagead2.googlesyndication.com.',
          };
        }
      } catch {
        return { clientId: '', error: 'URL script Google AdSense tidak valid.' };
      }
    }
    const pubMatch = trimmed.match(/\b(ca-pub-\d{10,20})\b/);
    if (!pubMatch) {
      return {
        clientId: '',
        error: 'Publisher ID AdSense (ca-pub-XXXXXXXXXXXXXXXX) tidak ditemukan pada snippet.',
      };
    }
    return { clientId: pubMatch[1] };
  }

  if (!/^ca-pub-\d{10,20}$/.test(trimmed)) {
    return {
      clientId: '',
      error: 'Format Publisher ID AdSense harus ca-pub- diikuti 10–20 digit angka.',
    };
  }
  return { clientId: trimmed };
}

export function validateCustomMetaTags(rawTags: unknown): { tags: CustomMetaTag[]; error?: string } {
  if (rawTags === undefined || rawTags === null) return { tags: [] };
  if (!Array.isArray(rawTags)) {
    return { tags: [], error: 'customMetaTags harus berupa array.' };
  }
  if (rawTags.length > 10) {
    return { tags: [], error: 'Maksimal 10 tag meta verifikasi kustom.' };
  }

  const sanitized: CustomMetaTag[] = [];
  for (const entry of rawTags) {
    if (!entry || typeof entry !== 'object') {
      return { tags: [], error: 'Format custom meta tag tidak valid.' };
    }
    const name = typeof (entry as { name?: unknown }).name === 'string'
      ? (entry as { name: string }).name.trim()
      : '';
    const content = typeof (entry as { content?: unknown }).content === 'string'
      ? (entry as { content: string }).content.trim()
      : '';

    if (!name && !content) continue;
    if (!/^[a-zA-Z0-9._:-]{2,64}$/.test(name) || BLOCKED_META_NAMES.has(name.toLowerCase())) {
      return { tags: [], error: `Nama meta tag "${name}" tidak diizinkan.` };
    }
    if (!content || content.length > 200 || /[<>]/.test(content)) {
      return { tags: [], error: `Nilai content untuk meta "${name}" tidak valid.` };
    }
    sanitized.push({ name, content });
  }
  return { tags: sanitized };
}

export function parseAndValidateHeaderSettings(
  input: {
    enabled?: unknown;
    gscVerificationToken?: unknown;
    gaMeasurementId?: unknown;
    adsenseClientId?: unknown;
    customMetaTags?: unknown;
  },
  updatedBy: string,
): { value?: SiteHeaderSettings; error?: string } {
  const gscRaw = typeof input.gscVerificationToken === 'string' ? input.gscVerificationToken : '';
  const gaRaw = typeof input.gaMeasurementId === 'string' ? input.gaMeasurementId : '';
  const adsRaw = typeof input.adsenseClientId === 'string' ? input.adsenseClientId : '';

  const gsc = extractGscToken(gscRaw);
  if (gsc.error) return { error: gsc.error };

  const ga = extractGaMeasurementId(gaRaw);
  if (ga.error) return { error: ga.error };

  const ads = extractAdsenseClientId(adsRaw);
  if (ads.error) return { error: ads.error };

  const customMeta = validateCustomMetaTags(input.customMetaTags);
  if (customMeta.error) return { error: customMeta.error };

  return {
    value: {
      enabled: typeof input.enabled === 'boolean' ? input.enabled : true,
      gscVerificationToken: gsc.token,
      gaMeasurementId: ga.id,
      adsenseClientId: ads.clientId,
      customMetaTags: customMeta.tags,
      updatedAt: new Date().toISOString(),
      updatedBy,
    },
  };
}

export function sanitizeAdSenseInsSnippet(
  rawHtml: string,
  fallbackClientId = '',
  fallbackSlotId = '',
): {
  adsenseClientId: string;
  adsenseSlotId: string;
  adsenseFormat: string;
  fullWidthResponsive: boolean;
  sanitizedHtmlSnippet: string;
  detectedWidth?: number;
  detectedHeight?: number;
  error?: string;
} {
  const trimmed = rawHtml.trim();

  if (trimmed) {
    const lower = trimmed.toLowerCase();
    // Block unsafe tags / event handlers / javascript URIs
    if (
      /<(iframe|object|embed|svg|img|style|link|meta|form)\b/i.test(trimmed) ||
      /\bon\w+\s*=/i.test(trimmed) ||
      lower.includes('javascript:')
    ) {
      return {
        adsenseClientId: '',
        adsenseSlotId: '',
        adsenseFormat: 'auto',
        fullWidthResponsive: true,
        sanitizedHtmlSnippet: '',
        error: 'Kode HTML AdSense hanya menerima tag <ins class="adsbygoogle"> dan <script> resmi Google AdSense.',
      };
    }

    // Validate any <script> tags included in pasted AdSense snippet
    const scriptMatches = [...trimmed.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)];
    for (const m of scriptMatches) {
      const attrs = m[1] || '';
      const body = (m[2] || '').trim();
      const srcMatch = attrs.match(/src\s*=\s*["']([^"']+)["']/i);
      if (srcMatch) {
        try {
          const parsed = new URL(srcMatch[1]);
          if (parsed.protocol !== 'https:' || parsed.hostname !== 'pagead2.googlesyndication.com') {
            return {
              adsenseClientId: '',
              adsenseSlotId: '',
              adsenseFormat: 'auto',
              fullWidthResponsive: true,
              sanitizedHtmlSnippet: '',
              error: 'Tag <script> dalam snippet AdSense harus berasal dari pagead2.googlesyndication.com.',
            };
          }
        } catch {
          return {
            adsenseClientId: '',
            adsenseSlotId: '',
            adsenseFormat: 'auto',
            fullWidthResponsive: true,
            sanitizedHtmlSnippet: '',
            error: 'URL <script> pada snippet AdSense tidak valid.',
          };
        }
      } else if (body && !/^\(adsbygoogle\s*=\s*window\.adsbygoogle\s*\|\|\s*\[\]\)\.push\(\{\}\);?$/.test(body)) {
        return {
          adsenseClientId: '',
          adsenseSlotId: '',
          adsenseFormat: 'auto',
          fullWidthResponsive: true,
          sanitizedHtmlSnippet: '',
          error: 'Inline script dalam AdSense hanya mendukung panggilan standar (adsbygoogle = window.adsbygoogle || []).push({}).',
        };
      }
    }
  }

  const clientMatch = trimmed.match(/data-ad-client\s*=\s*["'](ca-pub-\d{10,20})["']/i);
  const slotMatch = trimmed.match(/data-ad-slot\s*=\s*["'](\d{5,20})["']/i);
  const formatMatch = trimmed.match(/data-ad-format\s*=\s*["'](auto|rectangle|horizontal|vertical|fluid)["']/i);
  const fullWidthMatch = trimmed.match(/data-full-width-responsive\s*=\s*["'](true|false)["']/i);
  const widthMatch = trimmed.match(/width\s*:\s*(\d{2,4})px/i);
  const heightMatch = trimmed.match(/height\s*:\s*(\d{2,4})px/i);

  const clientId = clientMatch?.[1] ?? fallbackClientId.trim();
  const slotId = slotMatch?.[1] ?? fallbackSlotId.trim();
  const format = formatMatch?.[1]?.toLowerCase() ?? 'auto';
  const fullWidthResponsive = fullWidthMatch ? fullWidthMatch[1].toLowerCase() === 'true' : true;

  if (!/^ca-pub-\d{10,20}$/.test(clientId)) {
    return {
      adsenseClientId: '',
      adsenseSlotId: '',
      adsenseFormat: format,
      fullWidthResponsive,
      sanitizedHtmlSnippet: '',
      error: 'Publisher ID AdSense (ca-pub-XXXXXXXXXXXXXXXX) wajib diisi atau disertakan dalam kode HTML.',
    };
  }
  if (!/^\d{5,20}$/.test(slotId)) {
    return {
      adsenseClientId: '',
      adsenseSlotId: '',
      adsenseFormat: format,
      fullWidthResponsive,
      sanitizedHtmlSnippet: '',
      error: 'Ad Slot ID AdSense (5–20 digit angka) wajib diisi atau disertakan dalam kode HTML.',
    };
  }

  const detectedWidth = widthMatch ? Number(widthMatch[1]) : undefined;
  const detectedHeight = heightMatch ? Number(heightMatch[1]) : undefined;

  const styleAttr = detectedWidth && detectedHeight
    ? `display:inline-block;width:${detectedWidth}px;height:${detectedHeight}px`
    : 'display:block';

  const sanitizedHtmlSnippet = `<ins class="adsbygoogle" style="${styleAttr}" data-ad-client="${clientId}" data-ad-slot="${slotId}" data-ad-format="${format}" data-full-width-responsive="${fullWidthResponsive ? 'true' : 'false'}"></ins>`;

  return {
    adsenseClientId: clientId,
    adsenseSlotId: slotId,
    adsenseFormat: format,
    fullWidthResponsive,
    sanitizedHtmlSnippet,
    detectedWidth,
    detectedHeight,
  };
}

export function validateAdSlotInput(
  input: Record<string, unknown>,
  defaultAdsenseClientId = '',
): {
  data?: Omit<AdSlotRecord, 'id' | 'createdAt' | 'updatedAt'>;
  error?: string;
} {
  const name = typeof input.name === 'string' ? input.name.trim() : '';
  if (name.length < 2 || name.length > 80) {
    return { error: 'Nama slot iklan harus 2–80 karakter.' };
  }

  const formatType: AdFormatType = input.formatType === 'manual_image' ? 'manual_image' : 'html_size';
  const allowedPlacements: AdPlacement[] = ['header_banner', 'sidebar_rect', 'in_article', 'footer_banner'];
  const placement: AdPlacement = allowedPlacements.includes(input.placement as AdPlacement)
    ? (input.placement as AdPlacement)
    : 'in_article';

  const allowedPresets: AdSizePreset[] = [
    '728x90',
    '300x250',
    '336x280',
    '160x600',
    '320x100',
    '970x250',
    'responsive',
    'custom',
  ];
  const sizePreset: AdSizePreset = allowedPresets.includes(input.sizePreset as AdSizePreset)
    ? (input.sizePreset as AdSizePreset)
    : '300x250';

  let width = 300;
  let height = 250;
  let responsive = sizePreset === 'responsive';

  if (sizePreset === 'custom') {
    const w = Number(input.width);
    const h = Number(input.height);
    if (!Number.isFinite(w) || w < 100 || w > 1200 || !Number.isFinite(h) || h < 50 || h > 900) {
      return { error: 'Ukuran kustom harus memiliki lebar 100–1200 px dan tinggi 50–900 px.' };
    }
    width = Math.round(w);
    height = Math.round(h);
  } else if (sizePreset === 'responsive') {
    width = 728;
    height = 90;
    responsive = true;
  } else {
    width = AD_SIZE_DIMENSIONS[sizePreset].width;
    height = AD_SIZE_DIMENSIONS[sizePreset].height;
  }

  const active = typeof input.active === 'boolean' ? input.active : true;

  if (formatType === 'html_size') {
    const rawHtml = typeof input.rawHtml === 'string' ? input.rawHtml : '';
    const fallbackClient =
      typeof input.adsenseClientId === 'string' && input.adsenseClientId.trim()
        ? input.adsenseClientId.trim()
        : defaultAdsenseClientId;
    const fallbackSlot = typeof input.adsenseSlotId === 'string' ? input.adsenseSlotId.trim() : '';

    const sanitized = sanitizeAdSenseInsSnippet(rawHtml, fallbackClient, fallbackSlot);
    if (sanitized.error) {
      return { error: sanitized.error };
    }

    const finalWidth = sizePreset === 'custom' || !sanitized.detectedWidth ? width : width;
    const finalHeight = sizePreset === 'custom' || !sanitized.detectedHeight ? height : height;

    const styleAttr = responsive
      ? 'display:block'
      : `display:inline-block;width:${finalWidth}px;height:${finalHeight}px`;

    const regeneratedSnippet = `<ins class="adsbygoogle" style="${styleAttr}" data-ad-client="${sanitized.adsenseClientId}" data-ad-slot="${sanitized.adsenseSlotId}" data-ad-format="${sanitized.adsenseFormat}" data-full-width-responsive="${sanitized.fullWidthResponsive ? 'true' : 'false'}"></ins>`;

    return {
      data: {
        name,
        formatType: 'html_size',
        placement,
        sizePreset,
        width: finalWidth,
        height: finalHeight,
        responsive,
        active,
        adsenseClientId: sanitized.adsenseClientId,
        adsenseSlotId: sanitized.adsenseSlotId,
        adsenseFormat: sanitized.adsenseFormat,
        fullWidthResponsive: sanitized.fullWidthResponsive,
        sanitizedHtmlSnippet: regeneratedSnippet,
        imageUrl: '',
        targetUrl: '',
        altText: '',
        sponsorLabel: 'Google AdSense',
      },
    };
  }

  // formatType === 'manual_image'
  const imageUrl = typeof input.imageUrl === 'string' ? input.imageUrl.trim() : '';
  const targetUrl = typeof input.targetUrl === 'string' ? input.targetUrl.trim() : '';
  const altText = typeof input.altText === 'string' ? input.altText.trim().slice(0, 140) : name;
  const sponsorLabel =
    typeof input.sponsorLabel === 'string' && input.sponsorLabel.trim()
      ? input.sponsorLabel.trim().slice(0, 40)
      : 'Sponsored Display';

  if (!imageUrl || !isSafeAssetUrl(imageUrl)) {
    return { error: 'URL gambar iklan harus valid (/src/assets/... atau https://).' };
  }
  if (!isSafeClickUrl(targetUrl)) {
    return { error: 'URL tujuan klik iklan harus diawali https:// atau http://.' };
  }

  return {
    data: {
      name,
      formatType: 'manual_image',
      placement,
      sizePreset,
      width,
      height,
      responsive,
      active,
      adsenseClientId: '',
      adsenseSlotId: '',
      adsenseFormat: 'display',
      fullWidthResponsive: responsive,
      sanitizedHtmlSnippet: '',
      imageUrl,
      targetUrl,
      altText: altText || name,
      sponsorLabel,
    },
  };
}
