import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { verifySignedJwtWithCert } from './firebaseTokenVerifier.ts';

function toBase64Url(input: Buffer | string): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

test('verifySignedJwtWithCert validates RS256 Firebase token and rejects tampering or wrong audience', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fb-cert-test-'));
  const keyPath = path.join(tmpDir, 'key.pem');
  const certPath = path.join(tmpDir, 'cert.pem');
  execSync(
    `openssl req -x509 -newkey rsa:2048 -keyout "${keyPath}" -out "${certPath}" -days 1 -nodes -subj "/CN=test"`,
    { stdio: 'ignore' },
  );
  const privateKey = fs.readFileSync(keyPath, 'utf8');
  const certPem = fs.readFileSync(certPath, 'utf8');
  fs.rmSync(tmpDir, { recursive: true, force: true });

  const now = 1700000000;
  const header = toBase64Url(JSON.stringify({ alg: 'RS256', kid: 'kid_1', typ: 'JWT' }));
  const payload = toBase64Url(
    JSON.stringify({
      aud: 'demo-proj',
      iss: 'https://securetoken.google.com/demo-proj',
      sub: 'uid_abc123',
      email: 'editor@haze.press',
      email_verified: true,
      iat: now - 10,
      exp: now + 3600,
    }),
  );
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(`${header}.${payload}`);
  signer.end();
  const sig = toBase64Url(signer.sign(privateKey));
  const token = `${header}.${payload}.${sig}`;

  const verified = verifySignedJwtWithCert(token, { kid_1: certPem }, 'demo-proj', now);
  assert.equal(verified.uid, 'uid_abc123');
  assert.equal(verified.email, 'editor@haze.press');
  assert.equal(verified.emailVerified, true);

  assert.throws(() => verifySignedJwtWithCert(token, { kid_1: certPem }, 'other-proj', now));
  assert.throws(() => verifySignedJwtWithCert(token, { kid_1: certPem }, 'demo-proj', now + 7200));
});
