import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createDefaultSiteProfileSettings,
  isSafeMenuHref,
  isSafeSocialHref,
  parseAndValidateSiteProfile,
} from './siteProfileService.ts';

test('isSafeMenuHref allows relative routes, anchors, and http/https while blocking javascript and protocol-relative URLs', () => {
  assert.equal(isSafeMenuHref('/rubrik/technology'), true);
  assert.equal(isSafeMenuHref('/halaman/tentang-redaksi'), true);
  assert.equal(isSafeMenuHref('#kontak'), true);
  assert.equal(isSafeMenuHref('https://haze.press/newsletter'), true);
  assert.equal(isSafeMenuHref('//evil.example.com'), false);
  assert.equal(isSafeMenuHref('javascript:alert(1)'), false);
  assert.equal(isSafeMenuHref('data:text/html,<script>'), false);
});

test('isSafeSocialHref enforces http/https and rejects javascript or relative schemes', () => {
  assert.equal(isSafeSocialHref('https://instagram.com/haze.editorial'), true);
  assert.equal(isSafeSocialHref('http://x.com/hazeeditorial'), true);
  assert.equal(isSafeSocialHref('javascript:alert(1)'), false);
  assert.equal(isSafeSocialHref('/local-only'), false);
});

test('parseAndValidateSiteProfile validates branding, menus, contact, and social links', () => {
  const defaults = createDefaultSiteProfileSettings('2026-11-27T00:00:00.000Z');
  const res = parseAndValidateSiteProfile(
    {
      branding: {
        mediaName: 'Suara Nusantara',
        tagline: 'Berita Akurat & Independen',
        logoUrl: '/uploads/logo_test.png',
        iconUrl: '/uploads/icon_test.png',
      },
      headerMenu: [
        { id: 'h1', label: 'Utama', url: '/', openInNewTab: false, active: true },
        { id: 'h2', label: 'Ekonomi', url: '/rubrik/ekonomi', openInNewTab: false, active: true },
      ],
      pageMenu: [
        { id: 'p1', label: 'Tentang Kami', url: '/halaman/tentang-kami', openInNewTab: false, active: true },
      ],
      contact: {
        ...defaults.contact,
        email: 'halo@suaranusantara.id',
        editorialEmail: 'redaksi@suaranusantara.id',
      },
      socialMedia: [
        { id: 's1', platform: 'Instagram', handle: '@suaranusantara', url: 'https://instagram.com/suaranusantara', active: true },
      ],
    },
    'Redaktur Utama',
  );

  assert.equal(res.error, undefined);
  assert.ok(res.value);
  assert.equal(res.value.branding.mediaName, 'Suara Nusantara');
  assert.equal(res.value.headerMenu.length, 2);
  assert.equal(res.value.pageMenu.length, 1);
  assert.equal(res.value.socialMedia[0].platform, 'Instagram');
  assert.equal(res.value.updatedBy, 'Redaktur Utama');
});

test('parseAndValidateSiteProfile blocks invalid social URLs, bad emails, and unsafe logo paths', () => {
  const defaults = createDefaultSiteProfileSettings();

  const badLogo = parseAndValidateSiteProfile(
    {
      ...defaults,
      branding: { ...defaults.branding, logoUrl: 'javascript:alert(1)' },
    },
    'Admin',
  );
  assert.match(badLogo.error ?? '', /Logo/i);

  const badEmail = parseAndValidateSiteProfile(
    {
      ...defaults,
      contact: { ...defaults.contact, email: 'not-an-email' },
    },
    'Admin',
  );
  assert.match(badEmail.error ?? '', /email/i);

  const badSocial = parseAndValidateSiteProfile(
    {
      ...defaults,
      socialMedia: [{ id: 's1', platform: 'X', handle: '@x', url: 'javascript:alert(1)', active: true }],
    },
    'Admin',
  );
  assert.match(badSocial.error ?? '', /URL media sosial/i);
});
