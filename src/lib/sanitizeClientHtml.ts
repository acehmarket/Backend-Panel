const ALLOWED_CLIENT_TAGS = new Set([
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

const VOID_CLIENT_TAGS = new Set(['br', 'hr', 'img']);

export function isSafeClientHref(href: string): boolean {
  const trimmed = href.trim();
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

export function isSafeClientAssetUrl(src: string): boolean {
  const trimmed = src.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/src/assets/') && !trimmed.includes('..')) return true;
  if (/^\/uploads\/[a-zA-Z0-9._-]+$/.test(trimmed) && !trimmed.includes('..')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function escapeText(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function escapeAttr(value: string): string {
  return escapeText(value).replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function serializeSanitizedNode(node: Node): string {
  if (node.nodeType === Node.TEXT_NODE) {
    return escapeText(node.textContent ?? '');
  }
  if (node.nodeType !== Node.ELEMENT_NODE) {
    return '';
  }

  const el = node as HTMLElement;
  const rawTag = el.tagName.toLowerCase();
  if (
    rawTag === 'script' ||
    rawTag === 'style' ||
    rawTag === 'iframe' ||
    rawTag === 'object' ||
    rawTag === 'embed' ||
    rawTag === 'svg' ||
    rawTag === 'math' ||
    rawTag === 'form' ||
    rawTag === 'input' ||
    rawTag === 'textarea' ||
    rawTag === 'select' ||
    rawTag === 'button' ||
    rawTag === 'meta' ||
    rawTag === 'link'
  ) {
    return '';
  }

  const tag = rawTag === 'div' ? 'p' : rawTag === 'h1' ? 'h2' : rawTag === 'strike' ? 's' : rawTag;
  const childrenHtml = Array.from(el.childNodes).map(serializeSanitizedNode).join('');

  if (!ALLOWED_CLIENT_TAGS.has(tag)) {
    return childrenHtml;
  }

  if (tag === 'br' || tag === 'hr') {
    return `<${tag} />`;
  }

  if (tag === 'img') {
    const src = el.getAttribute('src') ?? '';
    if (!isSafeClientAssetUrl(src)) return '';
    const alt = (el.getAttribute('alt') ?? 'Editorial image').slice(0, 160);
    return `<img src="${escapeAttr(src)}" alt="${escapeAttr(alt)}" />`;
  }

  if (tag === 'a') {
    const href = el.getAttribute('href') ?? '';
    if (!isSafeClientHref(href)) return childrenHtml;
    return `<a href="${escapeAttr(href)}" target="_blank" rel="noopener noreferrer">${childrenHtml}</a>`;
  }

  if (tag === 'th' || tag === 'td') {
    const attrs: string[] = [];
    const colspan = Number(el.getAttribute('colspan'));
    const rowspan = Number(el.getAttribute('rowspan'));
    if (Number.isInteger(colspan) && colspan > 1 && colspan <= 12) {
      attrs.push(`colspan="${colspan}"`);
    }
    if (Number.isInteger(rowspan) && rowspan > 1 && rowspan <= 30) {
      attrs.push(`rowspan="${rowspan}"`);
    }
    const attrStr = attrs.length > 0 ? ` ${attrs.join(' ')}` : '';
    return `<${tag}${attrStr}>${childrenHtml}</${tag}>`;
  }

  return `<${tag}>${childrenHtml}</${tag}>`;
}

export function sanitizeClientHtml(rawHtml: string): string {
  if (typeof rawHtml !== 'string' || !rawHtml.trim()) return '';
  if (typeof DOMParser === 'undefined') {
    return rawHtml.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '').trim();
  }
  const parser = new DOMParser();
  const doc = parser.parseFromString(rawHtml, 'text/html');
  return Array.from(doc.body.childNodes)
    .map(serializeSanitizedNode)
    .join('')
    .trim();
}

export function getPlainTextStats(html: string): { text: string; words: number; chars: number; readTimeMin: number } {
  const clean = sanitizeClientHtml(html);
  const text = clean
    .replace(/<(?:br|\/p|\/div|\/h[1-6]|\/li|\/blockquote|\/tr|\/td|\/th|\/caption|hr\s*\/?)>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim();
  const words = text ? text.split(/\s+/).filter(Boolean).length : 0;
  return {
    text,
    words,
    chars: text.length,
    readTimeMin: Math.max(1, Math.ceil(words / 180)),
  };
}

export function normalizeTagInput(raw: string): string {
  return raw
    .trim()
    .replace(/^#+/, '')
    .replace(/[<>]/g, '')
    .replace(/\s+/g, ' ')
    .toLowerCase()
    .slice(0, 32)
    .trim();
}

export { VOID_CLIENT_TAGS };
