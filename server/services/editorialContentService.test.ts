import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeArticleTags,
  normalizeCustomSlug,
  sanitizeEditorialHtml,
  stripHtmlToText,
  validateUploadedImageBuffer,
} from './editorialContentService.ts';

test('sanitizeEditorialHtml preserves formatting tags and strips scripts/events/javascript links', () => {
  const dirty =
    '<h2 onclick="alert(1)">Judul</h2><p>Isi <strong>tebal</strong> dan <a href="javascript:alert(1)">tautan bahaya</a> serta <a href="https://haze.press/news">tautan aman</a></p><script>steal()</script><img src="/uploads/feat_123.png" onerror="evil()" alt="Foto" /><img src="data:text/html,bad" />';
  const clean = sanitizeEditorialHtml(dirty);

  assert.ok(clean.includes('<h2>Judul</h2>'));
  assert.ok(clean.includes('<strong>tebal</strong>'));
  assert.ok(clean.includes('href="https://haze.press/news" target="_blank" rel="noopener noreferrer"'));
  assert.ok(clean.includes('<img src="/uploads/feat_123.png" alt="Foto" />'));
  assert.equal(/script|onclick|onerror|javascript:|data:text\/html/i.test(clean), false);
});

test('sanitizeEditorialHtml preserves structured HTML tables while stripping unsafe table attributes', () => {
  const tableHtml =
    '<table class="evil" onclick="hack()"><thead><tr><th colspan="2" style="color:red">Ringkasan</th></tr></thead><tbody><tr><td>2026</td><td>98%</td></tr></tbody></table>';
  const clean = sanitizeEditorialHtml(tableHtml);
  assert.equal(
    clean,
    '<table><thead><tr><th colspan="2">Ringkasan</th></tr></thead><tbody><tr><td>2026</td><td>98%</td></tr></tbody></table>',
  );
});

test('sanitizeEditorialHtml wraps plain text paragraphs safely and strips embedded scripts', () => {
  const plain = 'Paragraf pertama <script>bad()</script>.\n\nParagraf kedua & mitra.';
  const html = sanitizeEditorialHtml(plain);
  assert.equal(html, '<p>Paragraf pertama .</p>\n<p>Paragraf kedua &amp; mitra.</p>');
});

test('stripHtmlToText extracts clean readable plain text without HTML tags', () => {
  const html = '<h2>Headline</h2><p>Laporan <strong>resmi</strong> redaksi &amp; tim.</p>';
  assert.equal(stripHtmlToText(html), 'Headline Laporan resmi redaksi & tim.');
});

test('normalizeArticleTags deduplicates, cleans, and caps tags at 10', () => {
  const tags = normalizeArticleTags([
    ' #Breaking News ',
    'breaking news',
    '<script>bad</script>',
    'a',
    'Teknologi',
    'investigasi, ekonomi-digital,kebijakan',
    'tag5',
    'tag6',
    'tag7',
    'tag8',
    'tag9',
    'tag10',
    'tag11',
  ]);
  assert.equal(tags.length, 10);
  assert.deepEqual(tags.slice(0, 5), [
    'breaking news',
    'teknologi',
    'investigasi',
    'ekonomi-digital',
    'kebijakan',
  ]);
});

test('validateUploadedImageBuffer verifies magic bytes and rejects SVG/spoofed payloads', () => {
  const validPng = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00]);
  const validJpg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
  const spoofedPng = Buffer.from('<svg onload="alert(1)"></svg>', 'utf8');

  assert.deepEqual(validateUploadedImageBuffer('image/png', validPng), { valid: true, ext: 'png' });
  assert.deepEqual(validateUploadedImageBuffer('image/jpeg', validJpg), { valid: true, ext: 'jpg' });
  assert.equal(validateUploadedImageBuffer('image/svg+xml', spoofedPng).valid, false);
  assert.equal(validateUploadedImageBuffer('image/png', spoofedPng).valid, false);
  assert.equal(validateUploadedImageBuffer('image/png', Buffer.alloc(6 * 1024 * 1024)).valid, false);
});

test('normalizeCustomSlug validates custom rubric/page slugs and falls back cleanly', () => {
  assert.deepEqual(normalizeCustomSlug('/Ekonomi Digital 2026/', 'Ignored'), {
    valid: true,
    slug: 'ekonomi-digital-2026',
  });
  assert.deepEqual(normalizeCustomSlug('', 'Pedoman Media Siber'), {
    valid: true,
    slug: 'pedoman-media-siber',
  });
  assert.equal(normalizeCustomSlug('a', '').valid, false);
});
