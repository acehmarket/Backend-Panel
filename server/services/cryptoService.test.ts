import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {
  decryptSensitive,
  encryptSensitive,
  hashPassword,
  maskEmail,
  maskNationalId,
  maskPhone,
  signJwt,
  verifyJwt,
  verifyPassword,
} from './cryptoService.ts';

test('AES-256-GCM encryptSensitive and decryptSensitive round-trip', () => {
  const key = crypto.randomBytes(32);
  const original = '+62 812 9088 7766';
  const encrypted = encryptSensitive(original, key);
  assert.ok(encrypted.startsWith('enc:v1:'));
  assert.ok(!encrypted.includes('9088'));
  const decrypted = decryptSensitive(encrypted, key);
  assert.equal(decrypted, original);
});

test('scrypt password hashing verifies correct password and rejects wrong password', () => {
  const hash = hashPassword('Editorial#2026');
  assert.equal(verifyPassword('Editorial#2026', hash), true);
  assert.equal(verifyPassword('WrongPass123', hash), false);
});

test('JWT signing, verification, and tamper rejection', () => {
  const secret = 'test-signing-secret-with-sufficient-entropy-32chars';
  const token = signJwt(
    {
      sub: 'usr_01',
      email: 'editor@haze.press',
      name: 'Nadia Kusuma',
      roleId: 'super_admin',
      permissions: ['users:read', 'users:decrypt_pii'],
    },
    3600,
    secret,
  );
  const verified = verifyJwt(token, secret);
  assert.ok(verified);
  assert.equal(verified?.sub, 'usr_01');
  assert.equal(verified?.roleId, 'super_admin');

  const tampered = `${token.slice(0, -4)}xxxx`;
  assert.equal(verifyJwt(tampered, secret), null);
});

test('PII masking utilities obscure sensitive characters', () => {
  assert.equal(maskEmail('nadia@haze.press'), 'n***a@haze.press');
  assert.equal(maskPhone('+628123456789'), '+62••••789');
  assert.equal(maskNationalId('327301998877001'), '32••••••••001');
});
