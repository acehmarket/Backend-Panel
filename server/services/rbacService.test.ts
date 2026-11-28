import test from 'node:test';
import assert from 'node:assert/strict';
import {
  hasPermission,
  isSafeAssetUrl,
  slugifyTitle,
  validatePasswordStrength,
} from './rbacService.ts';

test('hasPermission validates RBAC permission array accurately', () => {
  const perms = ['users:read', 'articles:write'];
  assert.equal(hasPermission(perms, 'users:read'), true);
  assert.equal(hasPermission(perms, 'users:decrypt_pii'), false);
});

test('validatePasswordStrength enforces length and character classes', () => {
  assert.equal(validatePasswordStrength('short').valid, false);
  assert.equal(validatePasswordStrength('lowercaseonly1').valid, false);
  assert.equal(validatePasswordStrength('NoNumbersHere').valid, false);
  assert.equal(validatePasswordStrength('StrongPass2026').valid, true);
});

test('slugifyTitle normalizes editorial headlines', () => {
  assert.equal(
    slugifyTitle('  Investigasi: Ekonomi Digital 2026! '),
    'investigasi-ekonomi-digital-2026',
  );
});

test('isSafeAssetUrl rejects javascript and data URIs while allowing local assets, uploads, and https', () => {
  assert.equal(isSafeAssetUrl('/src/assets/images/demo.jpg'), true);
  assert.equal(isSafeAssetUrl('/uploads/feat_abc123.png'), true);
  assert.equal(isSafeAssetUrl('/uploads/../secret.png'), false);
  assert.equal(isSafeAssetUrl('https://cdn.example.com/photo.jpg'), true);
  assert.equal(isSafeAssetUrl('javascript:alert(1)'), false);
  assert.equal(isSafeAssetUrl('data:text/html,<script>alert(1)</script>'), false);
});
