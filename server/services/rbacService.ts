export const ALL_PERMISSIONS = [
  'users:read',
  'users:write',
  'users:delete',
  'users:decrypt_pii',
  'roles:read',
  'roles:manage',
  'articles:read',
  'articles:write',
  'articles:publish',
  'articles:delete',
  'gallery:manage',
  'analytics:read',
  'chat:send',
  'mail:send',
  'settings:manage',
  'seo:manage',
  'ads:manage',
] as const;

export type Permission = (typeof ALL_PERMISSIONS)[number];

export function hasPermission(userPermissions: string[], required: Permission): boolean {
  return userPermissions.includes(required);
}

export function validatePasswordStrength(password: string): { valid: boolean; error?: string } {
  if (typeof password !== 'string' || password.length < 8) {
    return { valid: false, error: 'Password must be at least 8 characters long.' };
  }
  if (!/[A-Z]/.test(password) || !/[a-z]/.test(password) || !/[0-9]/.test(password)) {
    return {
      valid: false,
      error: 'Password must contain uppercase, lowercase, and numeric characters.',
    };
  }
  return { valid: true };
}

export function slugifyTitle(title: string): string {
  const cleaned = title
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  return cleaned || `article-${Date.now()}`;
}

export function isSafeAssetUrl(url: string): boolean {
  if (!url) return true;
  if (url.startsWith('/src/assets/') && !url.includes('..')) return true;
  if (/^\/uploads\/[a-zA-Z0-9._-]+$/.test(url) && !url.includes('..')) return true;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}
