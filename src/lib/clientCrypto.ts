const TEXT_ENCODER = new TextEncoder();
const TEXT_DECODER = new TextDecoder();
const CRYPTO_PREFIX = 'v1:aes256gcm:';

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(b64);
  const out = new Uint8Array(new ArrayBuffer(binary.length));
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

async function deriveAesKey(uid: string): Promise<CryptoKey> {
  const normalizedUid = uid.trim() || 'haze-editorial-anon';
  const rawMaterial = TEXT_ENCODER.encode(`haze-editorial-pii-v1::${normalizedUid}`);
  const digest = await globalThis.crypto.subtle.digest('SHA-256', rawMaterial);
  return globalThis.crypto.subtle.importKey(
    'raw',
    digest,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

export async function encryptPiiField(plaintext: string, uid: string): Promise<string> {
  const clean = plaintext.trim();
  if (!clean) return '';
  const key = await deriveAesKey(uid);
  const iv = globalThis.crypto.getRandomValues(new Uint8Array(12));
  const cipherBuffer = await globalThis.crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    TEXT_ENCODER.encode(clean),
  );
  const cipherBytes = new Uint8Array(cipherBuffer);
  return `${CRYPTO_PREFIX}${bytesToBase64(iv)}:${bytesToBase64(cipherBytes)}`;
}

export async function decryptPiiField(payload: string, uid: string): Promise<string> {
  if (!payload) return '';
  if (!payload.startsWith(CRYPTO_PREFIX)) {
    return payload;
  }
  const rest = payload.slice(CRYPTO_PREFIX.length);
  const parts = rest.split(':');
  if (parts.length !== 2) {
    throw new Error('Format ciphertext PII tidak valid.');
  }
  const iv = base64ToBytes(parts[0]);
  const cipherBytes = base64ToBytes(parts[1]);
  const key = await deriveAesKey(uid);
  const plainBuffer = await globalThis.crypto.subtle.decrypt(
    { name: 'AES-GCM', iv },
    key,
    cipherBytes,
  );
  return TEXT_DECODER.decode(plainBuffer);
}

export function maskEmail(email: string): string {
  const trimmed = email.trim();
  const atIdx = trimmed.indexOf('@');
  if (atIdx <= 1) return '***';
  const local = trimmed.slice(0, atIdx);
  const domain = trimmed.slice(atIdx + 1);
  return `${local.slice(0, 2)}${'*'.repeat(Math.max(2, local.length - 2))}@${domain}`;
}

export function maskPhone(phone: string): string {
  const clean = phone.trim();
  if (!clean) return 'Not set';
  if (clean.length <= 4) return '••••';
  return `${clean.slice(0, 4)} •••• ${clean.slice(-3)}`;
}

export function maskNationalId(nationalId: string): string {
  const clean = nationalId.trim();
  if (!clean) return 'Not set';
  if (clean.length <= 4) return '••••';
  return `${clean.slice(0, 4)}••••${clean.slice(-3)}`;
}

export function maskAddress(address: string): string {
  const clean = address.trim();
  if (!clean) return 'Not set';
  return `${clean.slice(0, 12)}••••`;
}

export function validatePasswordStrength(password: string): { ok: boolean; reason?: string } {
  if (password.length < 8) {
    return { ok: false, reason: 'Kata sandi minimal 8 karakter.' };
  }
  if (!/[A-Z]/.test(password) || !/[a-z]/.test(password) || !/[0-9]/.test(password)) {
    return {
      ok: false,
      reason: 'Kata sandi wajib mengandung huruf besar, huruf kecil, dan angka.',
    };
  }
  return { ok: true };
}
