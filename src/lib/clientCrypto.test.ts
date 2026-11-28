import test from 'node:test';
import assert from 'node:assert/strict';
import {
  decryptPiiField,
  encryptPiiField,
  maskAddress,
  maskEmail,
  maskNationalId,
  maskPhone,
  validatePasswordStrength,
} from './clientCrypto.ts';

test('Web Crypto AES-256-GCM encryptPiiField and decryptPiiField round-trip cleanly', async () => {
  const uid = 'firebase-uid-12345';
  const phone = '+62 811 8902 4410';
  const encrypted = await encryptPiiField(phone, uid);

  assert.ok(encrypted.startsWith('v1:aes256gcm:'));
  assert.notEqual(encrypted, phone);

  const decrypted = await decryptPiiField(encrypted, uid);
  assert.equal(decrypted, phone);

  await assert.rejects(() => decryptPiiField(encrypted, 'wrong-uid'));
});

test('PII masking and password policy enforce expected constraints', () => {
  assert.equal(maskEmail('editor@haze.press'), 'ed****@haze.press');
  assert.equal(maskPhone('+62 811 8902 4410'), '+62  •••• 410');
  assert.equal(maskNationalId('PRESS-ADMIN-2026'), 'PRES••••026');
  assert.equal(maskAddress('Jl. Sudirman Kav 45'), 'Jl. Sudirman••••');

  assert.equal(validatePasswordStrength('weak').ok, false);
  assert.equal(validatePasswordStrength('alllowercase1').ok, false);
  assert.equal(validatePasswordStrength('StrongPass2026').ok, true);
});
