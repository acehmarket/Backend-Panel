import { isSafeAssetUrl } from './rbacService.ts';

export interface MenuLinkItem {
  id: string;
  label: string;
  url: string;
  openInNewTab: boolean;
  active: boolean;
}

export interface SiteBrandingSettings {
  mediaName: string;
  tagline: string;
  logoUrl: string;
  iconUrl: string;
}

export interface SiteContactSettings {
  address: string;
  city: string;
  postalCode: string;
  phone: string;
  whatsapp: string;
  email: string;
  editorialEmail: string;
  workingHours: string;
}

export interface SocialLinkItem {
  id: string;
  platform: string;
  handle: string;
  url: string;
  active: boolean;
}

export interface SiteProfileSettings {
  branding: SiteBrandingSettings;
  headerMenu: MenuLinkItem[];
  pageMenu: MenuLinkItem[];
  contact: SiteContactSettings;
  socialMedia: SocialLinkItem[];
  updatedAt: string;
  updatedBy: string;
}

export function createDefaultSiteProfileSettings(now = new Date().toISOString()): SiteProfileSettings {
  return {
    branding: {
      mediaName: 'Haze Editorial',
      tagline: 'Jurnalisme Data, Kebijakan Publik & Teknologi Terpercaya',
      logoUrl: '/src/assets/images/gallery_newsroom_desk_1795834434436.jpg',
      iconUrl: '/src/assets/images/avatar_editor_chief_1795834434021.jpg',
    },
    headerMenu: [
      { id: 'hmenu_1', label: 'Beranda', url: '/', openInNewTab: false, active: true },
      { id: 'hmenu_2', label: 'Breaking News', url: '/rubrik/breaking-news', openInNewTab: false, active: true },
      { id: 'hmenu_3', label: 'Technology', url: '/rubrik/technology', openInNewTab: false, active: true },
      { id: 'hmenu_4', label: 'Investigative', url: '/rubrik/investigative', openInNewTab: false, active: true },
      { id: 'hmenu_5', label: 'Policy', url: '/rubrik/policy', openInNewTab: false, active: true },
    ],
    pageMenu: [
      { id: 'pmenu_1', label: 'Tentang Redaksi', url: '/halaman/tentang-redaksi', openInNewTab: false, active: true },
      { id: 'pmenu_2', label: 'Pedoman Media Siber', url: '/halaman/pedoman-media-siber', openInNewTab: false, active: true },
      { id: 'pmenu_3', label: 'Hubungi Redaksi', url: '/halaman/kontak', openInNewTab: false, active: true },
    ],
    contact: {
      address: 'Jl. Jend. Sudirman Kav. 45, Gedung Pers Lantai 6',
      city: 'Jakarta Selatan',
      postalCode: '12930',
      phone: '+62 21 5550 8820',
      whatsapp: '+62 811 9000 4421',
      email: 'kontak@haze.press',
      editorialEmail: 'redaksi@haze.press',
      workingHours: 'Senin - Jumat, 08:00 - 18:00 WIB',
    },
    socialMedia: [
      { id: 'soc_1', platform: 'Instagram', handle: '@haze.editorial', url: 'https://instagram.com/haze.editorial', active: true },
      { id: 'soc_2', platform: 'X (Twitter)', handle: '@hazeeditorial', url: 'https://x.com/hazeeditorial', active: true },
      { id: 'soc_3', platform: 'YouTube', handle: 'Haze Editorial TV', url: 'https://youtube.com/@hazeeditorial', active: true },
      { id: 'soc_4', platform: 'LinkedIn', handle: 'Haze Media Network', url: 'https://linkedin.com/company/haze-editorial', active: true },
    ],
    updatedAt: now,
    updatedBy: 'System Default',
  };
}

export function isSafeMenuHref(rawUrl: string): boolean {
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 300) return false;
  if (trimmed.startsWith('/') || trimmed.startsWith('#')) {
    return !trimmed.startsWith('//') && !/[\s<>]/.test(trimmed);
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function isSafeSocialHref(rawUrl: string): boolean {
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;
  if (trimmed.length > 300) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function isValidEmailFormat(rawEmail: string): boolean {
  const trimmed = rawEmail.trim();
  if (!trimmed) return true; // Optional unless provided
  if (trimmed.length > 160) return false;
  return /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(trimmed);
}

function validateMenuList(
  rawList: unknown,
  fieldLabel: string,
  maxItems: number,
  prefix: string,
): { items?: MenuLinkItem[]; error?: string } {
  if (!Array.isArray(rawList)) {
    return { error: `${fieldLabel} harus berupa daftar array.` };
  }
  if (rawList.length > maxItems) {
    return { error: `${fieldLabel} maksimal ${maxItems} item.` };
  }

  const items: MenuLinkItem[] = [];
  for (let i = 0; i < rawList.length; i += 1) {
    const entry = rawList[i];
    if (!entry || typeof entry !== 'object') {
      return { error: `Format item pada ${fieldLabel} tidak valid.` };
    }
    const obj = entry as Record<string, unknown>;
    const label = typeof obj.label === 'string' ? obj.label.trim().replace(/[<>]/g, '') : '';
    const url = typeof obj.url === 'string' ? obj.url.trim() : '';
    if (!label && !url) continue;
    if (label.length < 1 || label.length > 60) {
      return { error: `Label menu pada ${fieldLabel} baris #${i + 1} harus 1–60 karakter.` };
    }
    if (!isSafeMenuHref(url)) {
      return {
        error: `URL menu "${label}" pada ${fieldLabel} tidak valid (gunakan path /... atau https://...).`,
      };
    }
    const rawId = typeof obj.id === 'string' && /^[a-zA-Z0-9_-]{2,40}$/.test(obj.id.trim())
      ? obj.id.trim()
      : `${prefix}_${i + 1}`;
    items.push({
      id: rawId,
      label,
      url,
      openInNewTab: Boolean(obj.openInNewTab),
      active: typeof obj.active === 'boolean' ? obj.active : true,
    });
  }

  return { items };
}

function validateSocialMediaList(
  rawList: unknown,
): { items?: SocialLinkItem[]; error?: string } {
  if (!Array.isArray(rawList)) {
    return { error: 'Media sosial harus berupa daftar array.' };
  }
  if (rawList.length > 12) {
    return { error: 'Maksimal 12 tautan media sosial.' };
  }

  const items: SocialLinkItem[] = [];
  for (let i = 0; i < rawList.length; i += 1) {
    const entry = rawList[i];
    if (!entry || typeof entry !== 'object') {
      return { error: 'Format item media sosial tidak valid.' };
    }
    const obj = entry as Record<string, unknown>;
    const platform = typeof obj.platform === 'string' ? obj.platform.trim().replace(/[<>]/g, '') : '';
    const handle = typeof obj.handle === 'string' ? obj.handle.trim().replace(/[<>]/g, '') : '';
    const url = typeof obj.url === 'string' ? obj.url.trim() : '';

    if (!platform && !url && !handle) continue;
    if (platform.length < 1 || platform.length > 40) {
      return { error: `Nama platform media sosial baris #${i + 1} harus 1–40 karakter.` };
    }
    if (!isSafeSocialHref(url)) {
      return { error: `URL media sosial "${platform}" harus diawali https:// atau http://.` };
    }

    const rawId = typeof obj.id === 'string' && /^[a-zA-Z0-9_-]{2,40}$/.test(obj.id.trim())
      ? obj.id.trim()
      : `soc_${i + 1}`;

    items.push({
      id: rawId,
      platform,
      handle: handle.slice(0, 80),
      url,
      active: typeof obj.active === 'boolean' ? obj.active : true,
    });
  }

  return { items };
}

export function parseAndValidateSiteProfile(
  input: Record<string, unknown>,
  updatedBy: string,
): { value?: SiteProfileSettings; error?: string } {
  const defaults = createDefaultSiteProfileSettings();

  const rawBranding = (input.branding && typeof input.branding === 'object'
    ? input.branding
    : {}) as Record<string, unknown>;
  const mediaName = typeof rawBranding.mediaName === 'string'
    ? rawBranding.mediaName.trim().replace(/[<>]/g, '')
    : defaults.branding.mediaName;
  if (mediaName.length < 2 || mediaName.length > 80) {
    return { error: 'Nama media harus terdiri dari 2–80 karakter.' };
  }

  const tagline = typeof rawBranding.tagline === 'string'
    ? rawBranding.tagline.trim().replace(/[<>]/g, '').slice(0, 160)
    : '';
  const logoUrl = typeof rawBranding.logoUrl === 'string' ? rawBranding.logoUrl.trim() : '';
  const iconUrl = typeof rawBranding.iconUrl === 'string' ? rawBranding.iconUrl.trim() : '';

  if (logoUrl && !isSafeAssetUrl(logoUrl)) {
    return { error: 'URL Logo media tidak valid (gunakan unggahan file, /src/assets/..., atau https://).' };
  }
  if (iconUrl && !isSafeAssetUrl(iconUrl)) {
    return { error: 'URL Icon/Favicon media tidak valid (gunakan unggahan file, /src/assets/..., atau https://).' };
  }

  const headerMenuRes = validateMenuList(
    input.headerMenu ?? defaults.headerMenu,
    'Menu Header',
    15,
    'hmenu',
  );
  if (headerMenuRes.error || !headerMenuRes.items) {
    return { error: headerMenuRes.error };
  }

  const pageMenuRes = validateMenuList(
    input.pageMenu ?? defaults.pageMenu,
    'Menu Laman',
    20,
    'pmenu',
  );
  if (pageMenuRes.error || !pageMenuRes.items) {
    return { error: pageMenuRes.error };
  }

  const rawContact = (input.contact && typeof input.contact === 'object'
    ? input.contact
    : {}) as Record<string, unknown>;
  const email = typeof rawContact.email === 'string' ? rawContact.email.trim() : '';
  const editorialEmail = typeof rawContact.editorialEmail === 'string'
    ? rawContact.editorialEmail.trim()
    : '';
  if (!isValidEmailFormat(email) || !isValidEmailFormat(editorialEmail)) {
    return { error: 'Format alamat email kontak atau email redaksi tidak valid.' };
  }

  const socialRes = validateSocialMediaList(input.socialMedia ?? defaults.socialMedia);
  if (socialRes.error || !socialRes.items) {
    return { error: socialRes.error };
  }

  return {
    value: {
      branding: {
        mediaName,
        tagline,
        logoUrl,
        iconUrl,
      },
      headerMenu: headerMenuRes.items,
      pageMenu: pageMenuRes.items,
      contact: {
        address: typeof rawContact.address === 'string'
          ? rawContact.address.trim().replace(/[<>]/g, '').slice(0, 240)
          : '',
        city: typeof rawContact.city === 'string'
          ? rawContact.city.trim().replace(/[<>]/g, '').slice(0, 80)
          : '',
        postalCode: typeof rawContact.postalCode === 'string'
          ? rawContact.postalCode.trim().replace(/[<>]/g, '').slice(0, 20)
          : '',
        phone: typeof rawContact.phone === 'string'
          ? rawContact.phone.trim().replace(/[<>]/g, '').slice(0, 40)
          : '',
        whatsapp: typeof rawContact.whatsapp === 'string'
          ? rawContact.whatsapp.trim().replace(/[<>]/g, '').slice(0, 40)
          : '',
        email,
        editorialEmail,
        workingHours: typeof rawContact.workingHours === 'string'
          ? rawContact.workingHours.trim().replace(/[<>]/g, '').slice(0, 100)
          : '',
      },
      socialMedia: socialRes.items,
      updatedAt: new Date().toISOString(),
      updatedBy: updatedBy.slice(0, 100),
    },
  };
}
