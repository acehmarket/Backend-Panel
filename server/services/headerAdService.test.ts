import test from 'node:test';
import assert from 'node:assert/strict';
import {
  extractAdsenseClientId,
  extractGaMeasurementId,
  extractGscToken,
  parseAndValidateHeaderSettings,
  sanitizeAdSenseInsSnippet,
  validateAdSlotInput,
} from './headerAdService.ts';

test('extractGscToken parses <meta> verification tag or raw token and rejects invalid tags', () => {
  const fromMeta = extractGscToken('<meta name="google-site-verification" content="abcDEF_123456-xyz" />');
  assert.equal(fromMeta.token, 'abcDEF_123456-xyz');
  assert.equal(fromMeta.error, undefined);

  const fromRaw = extractGscToken('verifyToken_987654321');
  assert.equal(fromRaw.token, 'verifyToken_987654321');

  const invalid = extractGscToken('<script>alert(1)</script>');
  assert.ok(invalid.error);
});

test('extractGaMeasurementId accepts GA4 ID or gtag script and rejects untrusted domains', () => {
  const fromScript = extractGaMeasurementId(
    '<script async src="https://www.googletagmanager.com/gtag/js?id=G-HAZE2026XY"></script>',
  );
  assert.equal(fromScript.id, 'G-HAZE2026XY');
  assert.equal(fromScript.error, undefined);

  const fromId = extractGaMeasurementId('G-NEWSROOM99');
  assert.equal(fromId.id, 'G-NEWSROOM99');

  const untrusted = extractGaMeasurementId('<script src="https://evil.example/gtag.js?id=G-HAZE2026XY"></script>');
  assert.ok(untrusted.error);
});

test('extractAdsenseClientId accepts ca-pub ID or official AdSense script and blocks non-AdSense scripts', () => {
  const fromScript = extractAdsenseClientId(
    '<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-1234567890123456" crossorigin="anonymous"></script>',
  );
  assert.equal(fromScript.clientId, 'ca-pub-1234567890123456');
  assert.equal(fromScript.error, undefined);

  const untrusted = extractAdsenseClientId(
    '<script src="https://attacker.tld/ads.js?client=ca-pub-1234567890123456"></script>',
  );
  assert.ok(untrusted.error);
});

test('parseAndValidateHeaderSettings blocks dangerous custom meta tags', () => {
  const blocked = parseAndValidateHeaderSettings(
    {
      gscVerificationToken: 'validToken_12345',
      customMetaTags: [{ name: 'refresh', content: '0;url=https://evil.test' }],
    },
    'Admin',
  );
  assert.ok(blocked.error);

  const ok = parseAndValidateHeaderSettings(
    {
      enabled: true,
      gscVerificationToken: 'validToken_12345',
      gaMeasurementId: 'G-HAZE2026XY',
      adsenseClientId: 'ca-pub-1234567890123456',
      customMetaTags: [{ name: 'msvalidate.01', content: 'BING12345678' }],
    },
    'Admin',
  );
  assert.equal(ok.error, undefined);
  assert.equal(ok.value?.customMetaTags.length, 1);
});

test('sanitizeAdSenseInsSnippet blocks XSS event handlers and extracts verified AdSense attributes', () => {
  const xssAttempt = sanitizeAdSenseInsSnippet(
    '<img src=x onerror="alert(1)"><ins class="adsbygoogle" data-ad-client="ca-pub-1234567890123456" data-ad-slot="9876543210"></ins>',
  );
  assert.ok(xssAttempt.error);

  const valid = sanitizeAdSenseInsSnippet(
    '<ins class="adsbygoogle" style="display:inline-block;width:300px;height:250px" data-ad-client="ca-pub-1234567890123456" data-ad-slot="9876543210" data-ad-format="rectangle"></ins>',
  );
  assert.equal(valid.error, undefined);
  assert.equal(valid.adsenseClientId, 'ca-pub-1234567890123456');
  assert.equal(valid.adsenseSlotId, '9876543210');
  assert.equal(valid.detectedWidth, 300);
  assert.equal(valid.detectedHeight, 250);
});

test('validateAdSlotInput supports size-based html_size and manual_image formats while blocking javascript URLs', () => {
  const sizeAd = validateAdSlotInput({
    name: 'Sidebar Medium Rectangle',
    formatType: 'html_size',
    placement: 'sidebar_rect',
    sizePreset: '300x250',
    adsenseClientId: 'ca-pub-1234567890123456',
    adsenseSlotId: '1122334455',
  });
  assert.equal(sizeAd.error, undefined);
  assert.equal(sizeAd.data?.width, 300);
  assert.equal(sizeAd.data?.height, 250);

  const badClickUrl = validateAdSlotInput({
    name: 'Unsafe Banner',
    formatType: 'manual_image',
    placement: 'header_banner',
    sizePreset: '728x90',
    imageUrl: '/src/assets/images/gallery_newsroom_desk_1795834434436.jpg',
    targetUrl: 'javascript:alert(1)',
  });
  assert.ok(badClickUrl.error);

  const goodManual = validateAdSlotInput({
    name: 'Newsroom Summit Banner',
    formatType: 'manual_image',
    placement: 'header_banner',
    sizePreset: '728x90',
    imageUrl: '/src/assets/images/gallery_newsroom_desk_1795834434436.jpg',
    targetUrl: 'https://haze.press/events/summit',
    altText: 'Haze Summit 2026',
  });
  assert.equal(goodManual.error, undefined);
  assert.equal(goodManual.data?.width, 728);
  assert.equal(goodManual.data?.height, 90);
});
