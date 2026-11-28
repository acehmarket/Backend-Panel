import { isSafeAssetUrl } from './rbacService.ts';

const BLOCKED_CONTAINER_TAGS = [
  'script',
  'style',
  'iframe',
  'object',
  'embed',
  'svg',
  'math',
  'form',
  'input',
  'button',
  'textarea',
  'select',
  'meta',
  'link',
  'base',
];

const ALLOWED_TAGS = new Set([
  'p',
  'br',
  'h2',
  'h3',
  'h4',
  'strong',
  'b',
  'em',
  'i',
  'u',
  's',
  'blockquote',
  'code',
  'pre',
  'ul',
  'ol',
  'li',
  'hr',
  'a',
  'img',
  'figure',
  'figcaption',
  'table',
  'caption',
  'thead',
  'tbody',
  'tfoot',
  'tr',
  'th',
  'td',
]);

const VOID_TAGS = new Set(['br', 'hr', 'img']);

const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

function escapeHtmlAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function escapeHtmlText(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function isSafeLinkHref(rawHref: string): boolean {
  const trimmed = rawHref.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/') || trimmed.startsWith('#')) {
    return !trimmed.startsWith('//');
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function extractAttr(attrString: string, attrName: string): string {
  const regex = new RegExp(
    `(?:^|\\s)${attrName}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'>]+))`,
    'i',
  );
  const match = regex.exec(attrString);
  if (!match) return '';
  return (match[1] ?? match[2] ?? match[3] ?? '').trim();
}

export function sanitizeEditorialHtml(rawInput: string): string {
  if (typeof rawInput !== 'string') return '';
  let working = rawInput.trim();
  if (!working) return '';

  // Strip dangerous block tags including their inner payloads first
  for (const tag of BLOCKED_CONTAINER_TAGS) {
    const paired = new RegExp(`<${tag}\\b[^>]*>[\\s\\S]*?<\\/${tag}>`, 'gi');
    const selfClosing = new RegExp(`<${tag}\\b[^>]*\\/?>`, 'gi');
    working = working.replace(paired, '').replace(selfClosing, '');
  }

  // Strip HTML comments
  working = working.replace(/<!--[\s\S]*?-->/g, '').trim();
  if (!working) return '';

  // If plain text without HTML tags, convert paragraphs safely to <p>...</p>
  if (!/<\/?[a-z][\s\S]*?>/i.test(working)) {
    return working
      .split(/\n{2,}/)
      .map((para) => para.trim())
      .filter(Boolean)
      .map((para) => `<p>${escapeHtmlText(para).replace(/\n/g, '<br />')}</p>`)
      .join('\n');
  }

  // Rewrite tags against strict allowlist
  working = working.replace(/<\/?([a-zA-Z0-9-]+)([^>]*)>/g, (full, rawName: string, rawAttrs: string) => {
    const lower = rawName.toLowerCase();
    const isClosing = full.startsWith('</');

    // Normalize common WYSIWYG container <div> into <p>
    const normalizedTag = lower === 'div' ? 'p' : lower === 'h1' ? 'h2' : lower === 'strike' ? 's' : lower;

    if (!ALLOWED_TAGS.has(normalizedTag)) {
      return '';
    }

    if (isClosing) {
      return VOID_TAGS.has(normalizedTag) ? '' : `</${normalizedTag}>`;
    }

    if (normalizedTag === 'br' || normalizedTag === 'hr') {
      return `<${normalizedTag} />`;
    }

    if (normalizedTag === 'a') {
      const href = extractAttr(rawAttrs, 'href');
      if (!isSafeLinkHref(href)) {
        return '<span>';
      }
      return `<a href="${escapeHtmlAttr(href)}" target="_blank" rel="noopener noreferrer">`;
    }

    if (normalizedTag === 'img') {
      const src = extractAttr(rawAttrs, 'src');
      if (!src || !isSafeAssetUrl(src)) {
        return '';
      }
      const alt = extractAttr(rawAttrs, 'alt').slice(0, 160);
      return `<img src="${escapeHtmlAttr(src)}" alt="${escapeHtmlAttr(alt || 'Editorial image')}" />`;
    }

    if (normalizedTag === 'th' || normalizedTag === 'td') {
      const attrs: string[] = [];
      const colspan = Number.parseInt(extractAttr(rawAttrs, 'colspan'), 10);
      const rowspan = Number.parseInt(extractAttr(rawAttrs, 'rowspan'), 10);
      if (Number.isInteger(colspan) && colspan > 1 && colspan <= 12) {
        attrs.push(`colspan="${colspan}"`);
      }
      if (Number.isInteger(rowspan) && rowspan > 1 && rowspan <= 20) {
        attrs.push(`rowspan="${rowspan}"`);
      }
      return attrs.length > 0 ? `<${normalizedTag} ${attrs.join(' ')}>` : `<${normalizedTag}>`;
    }

    return `<${normalizedTag}>`;
  });

  // Clean up any fallback <span> emitted for stripped unsafe <a> tags
  working = working.replace(/<span>([\s\S]*?)<\/a>/gi, '$1');

  return working.trim();
}

export function stripHtmlToText(html: string): string {
  if (typeof html !== 'string') return '';
  return html
    .replace(/<(?:br|\/p|\/div|\/h[1-6]|\/li|\/blockquote|hr\s*\/?)>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizeArticleTags(rawTags: unknown): string[] {
  const candidates: string[] = [];
  if (Array.isArray(rawTags)) {
    for (const item of rawTags) {
      if (typeof item === 'string') {
        candidates.push(...item.split(','));
      }
    }
  } else if (typeof rawTags === 'string') {
    candidates.push(...rawTags.split(','));
  }

  const seen = new Set<string>();
  const normalized: string[] = [];

  for (const raw of candidates) {
    const cleaned = raw
      .trim()
      .replace(/^#+/, '')
      .replace(/[<>]/g, '')
      .replace(/\s+/g, ' ')
      .toLowerCase()
      .slice(0, 32)
      .trim();

    if (cleaned.length < 2) continue;
    if (!/^[a-z0-9\s._-]+$/i.test(cleaned)) continue;
    if (seen.has(cleaned)) continue;

    seen.add(cleaned);
    normalized.push(cleaned);
    if (normalized.length >= 10) break;
  }

  return normalized;
}

export function validateUploadedImageBuffer(
  mimeType: string,
  buffer: Buffer,
): { valid: boolean; ext?: string; error?: string } {
  const normalizedMime = typeof mimeType === 'string' ? mimeType.trim().toLowerCase() : '';
  const allowedMimes = new Map<string, string>([
    ['image/jpeg', 'jpg'],
    ['image/jpg', 'jpg'],
    ['image/png', 'png'],
    ['image/webp', 'webp'],
    ['image/gif', 'gif'],
  ]);

  const expectedExt = allowedMimes.get(normalizedMime);
  if (!expectedExt) {
    return {
      valid: false,
      error: 'Format file tidak didukung. Gunakan gambar JPEG, PNG, WEBP, atau GIF.',
    };
  }

  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    return { valid: false, error: 'File gambar kosong.' };
  }

  if (buffer.length > MAX_UPLOAD_BYTES) {
    return { valid: false, error: 'Ukuran gambar maksimal 5 MB.' };
  }

  const isJpeg =
    buffer.length >= 3 &&
    buffer[0] === 0xff &&
    buffer[1] === 0xd8 &&
    buffer[2] === 0xff;
  const isPng =
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a;
  const isGif =
    buffer.length >= 6 &&
    buffer[0] === 0x47 &&
    buffer[1] === 0x49 &&
    buffer[2] === 0x46 &&
    buffer[3] === 0x38;
  const isWebp =
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP';

  if (
    (expectedExt === 'jpg' && !isJpeg) ||
    (expectedExt === 'png' && !isPng) ||
    (expectedExt === 'gif' && !isGif) ||
    (expectedExt === 'webp' && !isWebp)
  ) {
    return {
      valid: false,
      error: 'Signature biner file tidak cocok dengan tipe gambar yang dideklarasikan.',
    };
  }

  return { valid: true, ext: expectedExt };
}

export function normalizeCustomSlug(
  rawSlug: string | undefined,
  fallbackTitle: string,
): { valid: boolean; slug: string; error?: string } {
  const source = typeof rawSlug === 'string' && rawSlug.trim() ? rawSlug : fallbackTitle;
  const cleaned = source
    .toLowerCase()
    .trim()
    .replace(/^\/+|\/+$/g, '')
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 100);

  if (cleaned.length < 2) {
    return {
      valid: false,
      slug: '',
      error: 'URL slug minimal harus terdiri dari 2 karakter huruf/angka.',
    };
  }
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(cleaned)) {
    return {
      valid: false,
      slug: '',
      error: 'URL slug hanya boleh berisi huruf kecil, angka, dan tanda hubung (-).',
    };
  }
  return { valid: true, slug: cleaned };
}

