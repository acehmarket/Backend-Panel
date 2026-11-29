import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  FileText,
  Globe,
  Image as ImageIcon,
  LayoutTemplate,
  MapPin,
  Plus,
  Save,
  Share2,
  Trash2,
  Upload,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/apiClient';
import { compressImageBeforeUpload } from '../lib/imageCompressor';
import { formatBytes } from '../lib/imageCompressionUtils';
import {
  addGalleryItemToFirestore,
  fetchCategoriesFromFirestore,
  fetchGalleryFromFirestore,
  fetchStaticPagesFromFirestore,
  pushNotificationToFirestore,
} from '../lib/firestoreStore';
import { syncSiteGeneralProfile } from '../lib/firestoreSync';
import type {
  CategoryDto,
  GalleryItemDto,
  MenuLinkItemDto,
  RoutePath,
  SiteBrandingSettingsDto,
  SiteContactSettingsDto,
  SiteProfileSettingsDto,
  SocialLinkItemDto,
  StaticPageDto,
} from '../types/editorial';

type SettingsTab = 'branding' | 'header_menu' | 'page_menu' | 'contact' | 'social';

interface SiteSettingsPageProps {
  onNavigate?: (path: RoutePath) => void;
}

const DEFAULT_BRANDING: SiteBrandingSettingsDto = {
  mediaName: 'Haze Editorial',
  tagline: 'Jurnalisme Data, Kebijakan Publik & Teknologi Terpercaya',
  logoUrl: '',
  iconUrl: '',
};

const DEFAULT_CONTACT: SiteContactSettingsDto = {
  address: '',
  city: '',
  postalCode: '',
  phone: '',
  whatsapp: '',
  email: '',
  editorialEmail: '',
  workingHours: '',
};

const SOCIAL_PLATFORMS = [
  'Instagram',
  'X (Twitter)',
  'Facebook',
  'YouTube',
  'TikTok',
  'LinkedIn',
  'Threads',
  'Telegram',
];

export function SiteSettingsPage({ onNavigate }: SiteSettingsPageProps) {
  const {
    firebaseUser,
    user,
    siteProfile,
    hasPermission,
    setAuthModalOpen,
    getAuthBearerToken,
    refreshSiteConfig,
  } = useAuth();

  const [activeTab, setActiveTab] = useState<SettingsTab>('branding');
  const [branding, setBranding] = useState<SiteBrandingSettingsDto>(DEFAULT_BRANDING);
  const [headerMenu, setHeaderMenu] = useState<MenuLinkItemDto[]>([]);
  const [pageMenu, setPageMenu] = useState<MenuLinkItemDto[]>([]);
  const [contact, setContact] = useState<SiteContactSettingsDto>(DEFAULT_CONTACT);
  const [socialMedia, setSocialMedia] = useState<SocialLinkItemDto[]>([]);

  const [categories, setCategories] = useState<CategoryDto[]>([]);
  const [pages, setPages] = useState<StaticPageDto[]>([]);
  const [gallery, setGallery] = useState<GalleryItemDto[]>([]);

  const [uploadingAsset, setUploadingAsset] = useState<'logo' | 'icon' | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    if (!siteProfile) return;
    setBranding(siteProfile.branding);
    setHeaderMenu(siteProfile.headerMenu ?? []);
    setPageMenu(siteProfile.pageMenu ?? []);
    setContact(siteProfile.contact ?? DEFAULT_CONTACT);
    setSocialMedia(siteProfile.socialMedia ?? []);
  }, [siteProfile]);

  const loadReferenceOptions = useCallback(async () => {
    try {
      const [catList, pageList, galList] = await Promise.all([
        fetchCategoriesFromFirestore(),
        fetchStaticPagesFromFirestore(),
        fetchGalleryFromFirestore().catch(() => []),
      ]);
      setCategories(catList);
      setPages(pageList);
      setGallery(galList);
    } catch {
      // Reference pickers remain optional if queries fail
    }
  }, []);

  useEffect(() => {
    void loadReferenceOptions();
  }, [loadReferenceOptions, firebaseUser]);

  async function handleAssetUpload(kind: 'logo' | 'icon', e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!firebaseUser) {
      setAuthModalOpen(true);
      setError('Masuk dengan Firebase Auth diperlukan untuk mengunggah logo atau icon.');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setError('Ukuran gambar sumber maksimal 10 MB.');
      return;
    }
    const bearerToken = await getAuthBearerToken();
    if (!bearerToken) {
      setError('Token Firebase Auth tidak tersedia.');
      return;
    }

    setError('');
    setNotice('');
    setUploadingAsset(kind);
    try {
      const compressed = await compressImageBeforeUpload(file, {
        maxWidth: kind === 'icon' ? 256 : 800,
        maxHeight: kind === 'icon' ? 256 : 400,
      });
      if (compressed.blob.size > 5 * 1024 * 1024) {
        setError('Ukuran gambar setelah kompresi maksimal 5 MB.');
        return;
      }
      const res = await apiRequest<{ url: string; item: GalleryItemDto }>('/uploads/feature-image', {
        method: 'POST',
        token: bearerToken,
        body: {
          filename: `${kind}-${compressed.filename}`,
          mimeType: compressed.mimeType,
          dataBase64: compressed.dataBase64,
          compression: compressed.stats,
        },
      });
      if (firebaseUser.emailVerified) {
        const firestoreItem = await addGalleryItemToFirestore({
          title: `${kind.toUpperCase()} - ${compressed.filename}`,
          category: 'Editorial',
          imageUrl: res.url,
        }).catch(() => res.item);
        setGallery((prev) => [firestoreItem, ...prev]);
      } else {
        setGallery((prev) => [res.item, ...prev]);
      }
      setBranding((prev) =>
        kind === 'logo' ? { ...prev, logoUrl: res.url } : { ...prev, iconUrl: res.url },
      );
      const compInfo = compressed.stats.wasCompressed
        ? ` (${formatBytes(compressed.stats.originalBytes)} → ${formatBytes(compressed.stats.compressedBytes)}, hemat ${compressed.stats.savedPercent}%)`
        : '';
      setNotice(
        kind === 'logo'
          ? `Logo media berhasil dikompres & diunggah${compInfo}.`
          : `Icon / Favicon media berhasil dikompres & diunggah${compInfo}.`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengunggah gambar.');
    } finally {
      setUploadingAsset(null);
    }
  }

  function addMenuItem(target: 'header' | 'page', label = '', url = '/') {
    const item: MenuLinkItemDto = {
      id: `${target === 'header' ? 'hmenu' : 'pmenu'}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      label,
      url,
      openInNewTab: false,
      active: true,
    };
    if (target === 'header') {
      if (headerMenu.length >= 15) return;
      setHeaderMenu((prev) => [...prev, item]);
    } else {
      if (pageMenu.length >= 20) return;
      setPageMenu((prev) => [...prev, item]);
    }
  }

  function updateMenuItem(
    target: 'header' | 'page',
    index: number,
    patch: Partial<MenuLinkItemDto>,
  ) {
    const setter = target === 'header' ? setHeaderMenu : setPageMenu;
    setter((prev) => prev.map((item, i) => (i === index ? { ...item, ...patch } : item)));
  }

  function moveMenuItem(target: 'header' | 'page', index: number, dir: -1 | 1) {
    const setter = target === 'header' ? setHeaderMenu : setPageMenu;
    setter((prev) => {
      const nextIdx = index + dir;
      if (nextIdx < 0 || nextIdx >= prev.length) return prev;
      const copy = [...prev];
      const [moved] = copy.splice(index, 1);
      copy.splice(nextIdx, 0, moved);
      return copy;
    });
  }

  function removeMenuItem(target: 'header' | 'page', index: number) {
    const setter = target === 'header' ? setHeaderMenu : setPageMenu;
    setter((prev) => prev.filter((_, i) => i !== index));
  }

  function addSocialItem() {
    if (socialMedia.length >= 12) return;
    setSocialMedia((prev) => [
      ...prev,
      {
        id: `soc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        platform: 'Instagram',
        handle: '',
        url: 'https://',
        active: true,
      },
    ]);
  }

  function updateSocialItem(index: number, patch: Partial<SocialLinkItemDto>) {
    setSocialMedia((prev) => prev.map((item, i) => (i === index ? { ...item, ...patch } : item)));
  }

  function removeSocialItem(index: number) {
    setSocialMedia((prev) => prev.filter((_, i) => i !== index));
  }

  async function handleSaveAll(e?: React.FormEvent) {
    if (e) e.preventDefault();
    if (!firebaseUser) {
      setAuthModalOpen(true);
      return;
    }
    if (!firebaseUser.emailVerified) {
      setError('Verifikasi email Anda terlebih dahulu sebelum menyimpan pengaturan ke Firestore.');
      return;
    }
    setError('');
    setNotice('');
    setSaving(true);
    try {
      const cleanMediaName = branding.mediaName.trim().slice(0, 80);
      if (cleanMediaName.length < 2) {
        throw new Error('Nama media minimal 2 karakter.');
      }

      const validateSafeHref = (url: string, label: string) => {
        const trimmed = url.trim();
        if (!trimmed) throw new Error(`URL ${label} tidak boleh kosong.`);
        if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return trimmed.slice(0, 300);
        try {
          const parsed = new URL(trimmed);
          if (parsed.protocol === 'https:' || parsed.protocol === 'http:') return trimmed.slice(0, 300);
        } catch {
          // Invalid URL
        }
        throw new Error(`URL "${trimmed}" harus berupa path relatif (/...) atau https://.`);
      };

      const cleanHeaderMenu = headerMenu
        .filter((m) => m.label.trim() || m.url.trim())
        .slice(0, 15)
        .map((m) => ({
          ...m,
          label: m.label.trim().slice(0, 50),
          url: validateSafeHref(m.url, m.label || 'menu header'),
        }));

      const cleanPageMenu = pageMenu
        .filter((m) => m.label.trim() || m.url.trim())
        .slice(0, 20)
        .map((m) => ({
          ...m,
          label: m.label.trim().slice(0, 50),
          url: validateSafeHref(m.url, m.label || 'menu laman'),
        }));

      const cleanSocial = socialMedia
        .filter((s) => s.platform.trim() || s.url.trim())
        .slice(0, 12)
        .map((s) => {
          const u = s.url.trim();
          let validUrl = '';
          try {
            const parsed = new URL(u);
            if (parsed.protocol === 'https:' || parsed.protocol === 'http:') validUrl = u.slice(0, 300);
          } catch {
            // Invalid URL
          }
          if (!validUrl) {
            throw new Error(`URL media sosial ${s.platform} harus diawali https:// atau http://.`);
          }
          return {
            ...s,
            platform: s.platform.trim().slice(0, 30),
            handle: s.handle.trim().slice(0, 80),
            url: validUrl,
          };
        });

      const savedProfile: SiteProfileSettingsDto = {
        branding: {
          mediaName: cleanMediaName,
          tagline: branding.tagline.trim().slice(0, 160),
          logoUrl: branding.logoUrl.trim().slice(0, 300),
          iconUrl: branding.iconUrl.trim().slice(0, 300),
        },
        headerMenu: cleanHeaderMenu,
        pageMenu: cleanPageMenu,
        contact: {
          address: contact.address.trim().slice(0, 240),
          city: contact.city.trim().slice(0, 80),
          postalCode: contact.postalCode.trim().slice(0, 20),
          phone: contact.phone.trim().slice(0, 40),
          whatsapp: contact.whatsapp.trim().slice(0, 40),
          email: contact.email.trim().slice(0, 120),
          editorialEmail: contact.editorialEmail.trim().slice(0, 120),
          workingHours: contact.workingHours.trim().slice(0, 80),
        },
        socialMedia: cleanSocial,
        updatedAt: new Date().toISOString(),
        updatedBy: user?.name || firebaseUser.displayName || firebaseUser.email || 'Admin',
      };

      await syncSiteGeneralProfile(savedProfile);
      setBranding(savedProfile.branding);
      setHeaderMenu(savedProfile.headerMenu);
      setPageMenu(savedProfile.pageMenu);
      setContact(savedProfile.contact);
      setSocialMedia(savedProfile.socialMedia);
      await refreshSiteConfig();
      await pushNotificationToFirestore({
        type: 'security',
        title: 'Identitas & Menu Situs Diperbarui',
        message: `Profil media "${savedProfile.branding.mediaName}" disimpan ke Cloud Firestore.`,
      });
      setNotice('Semua pengaturan identitas media, menu header/laman, alamat kontak, dan media sosial berhasil disimpan ke Cloud Firestore.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan pengaturan situs ke Firestore.');
    } finally {
      setSaving(false);
    }
  }

  const canManage = hasPermission('seo:manage');
  const activeHeaderLinks = headerMenu.filter((m) => m.active && m.label.trim());
  const activePageLinks = pageMenu.filter((m) => m.active && m.label.trim());
  const activeSocials = socialMedia.filter((s) => s.active && s.platform.trim() && s.url.trim());

  const tabs: { id: SettingsTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'branding', label: 'Icon, Logo & Media', icon: ImageIcon },
    { id: 'header_menu', label: `Menu Header (${headerMenu.length})`, icon: LayoutTemplate },
    { id: 'page_menu', label: `Menu Laman (${pageMenu.length})`, icon: FileText },
    { id: 'contact', label: 'Alamat & Kontak', icon: MapPin },
    { id: 'social', label: `Media Sosial (${socialMedia.length})`, icon: Share2 },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-display font-bold text-slate-900 dark:text-slate-100">
            Pengaturan Identitas, Menu &amp; Kontak Media
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Atur menu header, menu laman, icon &amp; logo, nama media dan tagline, alamat kontak redaksi, serta media sosial frontend.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {onNavigate && (
            <button
              type="button"
              onClick={() => onNavigate('/settings/header')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              <Globe className="w-3.5 h-3.5 text-emerald-600" />
              <span>Header SEO</span>
            </button>
          )}
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSaveAll()}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50 whitespace-nowrap"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{saving ? 'Menyimpan...' : 'Simpan Semua Pengaturan'}</span>
          </button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="px-4 py-3 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-sm text-red-700 dark:text-red-300"
        >
          {error}
        </div>
      )}
      {notice && (
        <div className="px-4 py-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-900 text-sm text-emerald-700 dark:text-emerald-300">
          {notice}
        </div>
      )}

      {/* Section Tabs */}
      <div
        role="tablist"
        aria-label="Kategori Pengaturan Situs"
        className="flex flex-wrap gap-1.5 p-1.5 rounded-xl bg-white dark:bg-[#111E21] border border-slate-200 dark:border-slate-800"
      >
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                active
                  ? 'bg-emerald-600 text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        {/* Main Configuration Form */}
        <form
          onSubmit={(e) => void handleSaveAll(e)}
          className="lg:col-span-2 bg-white dark:bg-[#111E21] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5"
        >
          {/* TAB 1: BRANDING (ICON, LOGO, MEDIA NAME, TAGLINE) */}
          {activeTab === 'branding' && (
            <div className="space-y-5">
              <div>
                <h2 className="text-base font-display font-semibold text-slate-900 dark:text-slate-100">
                  Identitas Media, Logo &amp; Icon
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Nama media dan tagline terhubung otomatis ke judul situs, metadata, dan bilah navigasi frontend.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="site-media-name" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Nama Media / Portal Berita
                  </label>
                  <input
                    id="site-media-name"
                    type="text"
                    required
                    minLength={2}
                    maxLength={80}
                    value={branding.mediaName}
                    onChange={(e) => setBranding((prev) => ({ ...prev, mediaName: e.target.value }))}
                    placeholder="Contoh: Haze Editorial"
                    className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                  />
                </div>

                <div>
                  <label htmlFor="site-tagline" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Tagline Media
                  </label>
                  <input
                    id="site-tagline"
                    type="text"
                    maxLength={160}
                    value={branding.tagline}
                    onChange={(e) => setBranding((prev) => ({ ...prev, tagline: e.target.value }))}
                    placeholder="Jurnalisme Data & Teknologi Terpercaya"
                    className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                  />
                </div>
              </div>

              {/* Logo Upload & Picker */}
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <span className="block text-xs font-semibold text-slate-800 dark:text-slate-200">
                      Logo Utama Media (Header &amp; Footer)
                    </span>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">
                      Unggah logo baru atau pilih dari Galeri Redaksi.
                    </span>
                  </div>
                  <div className="shrink-0">
                    <input
                      id="site-logo-upload"
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/gif"
                      onChange={(e) => void handleAssetUpload('logo', e)}
                      className="sr-only"
                    />
                    <label
                      htmlFor="site-logo-upload"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 cursor-pointer whitespace-nowrap"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      <span>{uploadingAsset === 'logo' ? 'Mengunggah...' : 'Unggah Logo'}</span>
                    </label>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-center">
                  <div className="sm:col-span-1">
                    {branding.logoUrl ? (
                      <img
                        src={branding.logoUrl}
                        alt="Pratinjau Logo Media"
                        referrerPolicy="no-referrer"
                        className="w-full h-16 object-cover rounded-lg border border-slate-200 dark:border-slate-700 bg-white"
                      />
                    ) : (
                      <div className="w-full h-16 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 flex items-center justify-center text-[11px] text-slate-400">
                        Tanpa Logo
                      </div>
                    )}
                  </div>
                  <div className="sm:col-span-3 space-y-2">
                    <label htmlFor="site-logo-url" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400">
                      URL Sumber Logo
                    </label>
                    <input
                      id="site-logo-url"
                      type="text"
                      value={branding.logoUrl}
                      onChange={(e) => setBranding((prev) => ({ ...prev, logoUrl: e.target.value }))}
                      placeholder="/uploads/... atau https://..."
                      className="w-full px-3 py-1.5 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                    />
                    {gallery.length > 0 && (
                      <select
                        aria-label="Pilih logo dari galeri"
                        value=""
                        onChange={(e) => {
                          if (e.target.value) {
                            setBranding((prev) => ({ ...prev, logoUrl: e.target.value }));
                          }
                        }}
                        className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                      >
                        <option value="">-- Pilih cepat dari Galeri Redaksi --</option>
                        {gallery.map((g) => (
                          <option key={g.id} value={g.imageUrl}>
                            {g.title} ({g.category})
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                </div>
              </div>

              {/* Icon / Favicon Upload & Picker */}
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <span className="block text-xs font-semibold text-slate-800 dark:text-slate-200">
                      Icon Situs / Favicon Tab Browser
                    </span>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">
                      Ditampilkan sebagai ikon sidebar dan &lt;link rel=&quot;icon&quot;&gt; pada tab browser.
                    </span>
                  </div>
                  <div className="shrink-0">
                    <input
                      id="site-icon-upload"
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/gif"
                      onChange={(e) => void handleAssetUpload('icon', e)}
                      className="sr-only"
                    />
                    <label
                      htmlFor="site-icon-upload"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-slate-900 dark:bg-slate-700 text-white hover:bg-slate-800 cursor-pointer whitespace-nowrap"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      <span>{uploadingAsset === 'icon' ? 'Mengunggah...' : 'Unggah Icon'}</span>
                    </label>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  {branding.iconUrl ? (
                    <img
                      src={branding.iconUrl}
                      alt="Pratinjau Icon"
                      referrerPolicy="no-referrer"
                      className="w-12 h-12 rounded-lg object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                    />
                  ) : (
                    <div className="w-12 h-12 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 flex items-center justify-center text-[10px] text-slate-400 shrink-0">
                      Icon
                    </div>
                  )}
                  <div className="flex-1">
                    <label htmlFor="site-icon-url" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                      URL Sumber Icon / Favicon
                    </label>
                    <input
                      id="site-icon-url"
                      type="text"
                      value={branding.iconUrl}
                      onChange={(e) => setBranding((prev) => ({ ...prev, iconUrl: e.target.value }))}
                      placeholder="/uploads/... atau /src/assets/..."
                      className="w-full px-3 py-1.5 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                    />
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2 & TAB 3: HEADER MENU & PAGE MENU */}
          {(activeTab === 'header_menu' || activeTab === 'page_menu') && (() => {
            const target: 'header' | 'page' = activeTab === 'header_menu' ? 'header' : 'page';
            const list = target === 'header' ? headerMenu : pageMenu;
            return (
              <div className="space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-display font-semibold text-slate-900 dark:text-slate-100">
                      {target === 'header' ? 'Pengaturan Menu Header Utama' : 'Pengaturan Menu Laman (Pages & Footer)'}
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {target === 'header'
                        ? 'Susun tautan navigasi bar atas (maks. 15 item). Bisa mengambil langsung dari Rubrik atau Pages.'
                        : 'Susun daftar tautan laman informasi tetap (maks. 20 item) untuk menu laman/footer frontend.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => addMenuItem(target, target === 'header' ? 'Menu Baru' : 'Laman Baru', '/')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{target === 'header' ? 'Tambah Menu Header' : 'Tambah Menu Laman'}</span>
                  </button>
                </div>

                {/* Quick Pickers from Rubrics & Static Pages */}
                <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 space-y-2">
                  <span className="block text-[11px] font-medium text-slate-600 dark:text-slate-400">
                    Sisipkan cepat dari Rubrik atau Pages Statis tersimpan:
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {categories.slice(0, 6).map((cat) => (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => addMenuItem(target, cat.name, `/rubrik/${cat.slug}`)}
                        className="px-2 py-1 text-[11px] rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:border-emerald-500 hover:text-emerald-600"
                      >
                        + Rubrik: {cat.name}
                      </button>
                    ))}
                    {pages.slice(0, 6).map((pg) => (
                      <button
                        key={pg.id}
                        type="button"
                        onClick={() => addMenuItem(target, pg.title, `/halaman/${pg.slug}`)}
                        className="px-2 py-1 text-[11px] rounded-md border border-emerald-200 dark:border-emerald-800 bg-emerald-50/60 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/40"
                      >
                        + Laman: {pg.title}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2.5">
                  {list.map((item, idx) => (
                    <div
                      key={item.id}
                      className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50 space-y-2.5"
                    >
                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center">
                        <div className="sm:col-span-5">
                          <label className="block text-[10px] font-medium text-slate-500 mb-0.5">
                            Label Tautan #{idx + 1}
                          </label>
                          <input
                            type="text"
                            aria-label={`${target === 'header' ? 'Label menu header' : 'Label menu laman'} ${idx + 1}`}
                            value={item.label}
                            onChange={(e) => updateMenuItem(target, idx, { label: e.target.value })}
                            placeholder="Nama Menu"
                            className="w-full px-2.5 py-1.5 text-sm rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                          />
                        </div>
                        <div className="sm:col-span-5">
                          <label className="block text-[10px] font-medium text-slate-500 mb-0.5">
                            URL Tujuan (/rubrik/..., /halaman/..., https://...)
                          </label>
                          <input
                            type="text"
                            aria-label={`${target === 'header' ? 'URL menu header' : 'URL menu laman'} ${idx + 1}`}
                            value={item.url}
                            onChange={(e) => updateMenuItem(target, idx, { url: e.target.value })}
                            placeholder="/rubrik/teknologi"
                            className="w-full px-2.5 py-1.5 text-xs font-mono rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                          />
                        </div>
                        <div className="sm:col-span-2 flex items-center justify-end gap-1 pt-3 sm:pt-0">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => moveMenuItem(target, idx, -1)}
                            aria-label={`Naikkan urutan menu ${idx + 1}`}
                            className="p-1.5 rounded text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === list.length - 1}
                            onClick={() => moveMenuItem(target, idx, 1)}
                            aria-label={`Turunkan urutan menu ${idx + 1}`}
                            className="p-1.5 rounded text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => removeMenuItem(target, idx)}
                            aria-label={`Hapus item menu ${idx + 1}`}
                            className="p-1.5 rounded text-slate-400 hover:text-red-600"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600 dark:text-slate-400">
                        <label className="inline-flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={item.active}
                            onChange={(e) => updateMenuItem(target, idx, { active: e.target.checked })}
                            className="w-3.5 h-3.5 rounded text-emerald-600"
                          />
                          <span>Aktif tampil</span>
                        </label>
                        <label className="inline-flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={item.openInNewTab}
                            onChange={(e) => updateMenuItem(target, idx, { openInNewTab: e.target.checked })}
                            className="w-3.5 h-3.5 rounded text-emerald-600"
                          />
                          <span>Buka di tab baru</span>
                        </label>
                      </div>
                    </div>
                  ))}
                  {list.length === 0 && (
                    <p className="py-6 text-center text-xs text-slate-500">
                      Belum ada item menu. Klik tombol tambah atau pilih Rubrik/Pages di atas.
                    </p>
                  )}
                </div>
              </div>
            );
          })()}

          {/* TAB 4: ALAMAT & KONTAK */}
          {activeTab === 'contact' && (
            <div className="space-y-4">
              <div>
                <h2 className="text-base font-display font-semibold text-slate-900 dark:text-slate-100">
                  Alamat Redaksi &amp; Informasi Kontak
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Data ini ditampilkan pada footer frontend, box redaksi, dan halaman Hubungi Kami.
                </p>
              </div>

              <div>
                <label htmlFor="contact-address" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Alamat Lengkap Kantor / Redaksi
                </label>
                <textarea
                  id="contact-address"
                  rows={2}
                  maxLength={240}
                  value={contact.address}
                  onChange={(e) => setContact((prev) => ({ ...prev, address: e.target.value }))}
                  placeholder="Jl. Jend. Sudirman Kav. 45, Gedung Pers Lantai 6"
                  className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="contact-city" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Kota / Provinsi
                  </label>
                  <input
                    id="contact-city"
                    type="text"
                    value={contact.city}
                    onChange={(e) => setContact((prev) => ({ ...prev, city: e.target.value }))}
                    placeholder="Jakarta Selatan"
                    className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                  />
                </div>
                <div>
                  <label htmlFor="contact-postal" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Kode Pos
                  </label>
                  <input
                    id="contact-postal"
                    type="text"
                    value={contact.postalCode}
                    onChange={(e) => setContact((prev) => ({ ...prev, postalCode: e.target.value }))}
                    placeholder="12930"
                    className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="contact-phone" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Telepon Kantor
                  </label>
                  <input
                    id="contact-phone"
                    type="text"
                    value={contact.phone}
                    onChange={(e) => setContact((prev) => ({ ...prev, phone: e.target.value }))}
                    placeholder="+62 21 5550 8820"
                    className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                  />
                </div>
                <div>
                  <label htmlFor="contact-wa" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    WhatsApp Pengaduan / Hotline
                  </label>
                  <input
                    id="contact-wa"
                    type="text"
                    value={contact.whatsapp}
                    onChange={(e) => setContact((prev) => ({ ...prev, whatsapp: e.target.value }))}
                    placeholder="+62 811 9000 4421"
                    className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="contact-email" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Email Kontak Umum / Iklan
                  </label>
                  <input
                    id="contact-email"
                    type="email"
                    value={contact.email}
                    onChange={(e) => setContact((prev) => ({ ...prev, email: e.target.value }))}
                    placeholder="kontak@haze.press"
                    className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                  />
                </div>
                <div>
                  <label htmlFor="contact-editorial-email" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Email Redaksi / Hak Jawab
                  </label>
                  <input
                    id="contact-editorial-email"
                    type="email"
                    value={contact.editorialEmail}
                    onChange={(e) => setContact((prev) => ({ ...prev, editorialEmail: e.target.value }))}
                    placeholder="redaksi@haze.press"
                    className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="contact-hours" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Jam Operasional Redaksi
                </label>
                <input
                  id="contact-hours"
                  type="text"
                  value={contact.workingHours}
                  onChange={(e) => setContact((prev) => ({ ...prev, workingHours: e.target.value }))}
                  placeholder="Senin - Jumat, 08:00 - 18:00 WIB"
                  className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                />
              </div>
            </div>
          )}

          {/* TAB 5: MEDIA SOSIAL */}
          {activeTab === 'social' && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-display font-semibold text-slate-900 dark:text-slate-100">
                    Kanal Media Sosial Resmi
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Tambahkan tautan profil resmi media sosial (maks. 12 platform) dengan URL https:// tervalidasi.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={addSocialItem}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Tambah Media Sosial</span>
                </button>
              </div>

              <div className="space-y-2.5">
                {socialMedia.map((soc, idx) => (
                  <div
                    key={soc.id}
                    className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50 space-y-2"
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center">
                      <div className="sm:col-span-3">
                        <label className="block text-[10px] font-medium text-slate-500 mb-0.5">
                          Platform
                        </label>
                        <select
                          aria-label={`Platform media sosial ${idx + 1}`}
                          value={SOCIAL_PLATFORMS.includes(soc.platform) ? soc.platform : 'custom'}
                          onChange={(e) => {
                            const val = e.target.value;
                            if (val !== 'custom') {
                              updateSocialItem(idx, { platform: val });
                            }
                          }}
                          className="w-full px-2.5 py-1.5 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                        >
                          {SOCIAL_PLATFORMS.map((p) => (
                            <option key={p} value={p}>
                              {p}
                            </option>
                          ))}
                          {!SOCIAL_PLATFORMS.includes(soc.platform) && (
                            <option value="custom">{soc.platform || 'Kustom'}</option>
                          )}
                        </select>
                      </div>
                      <div className="sm:col-span-3">
                        <label className="block text-[10px] font-medium text-slate-500 mb-0.5">
                          Handle / Username
                        </label>
                        <input
                          type="text"
                          aria-label={`Handle media sosial ${idx + 1}`}
                          value={soc.handle}
                          onChange={(e) => updateSocialItem(idx, { handle: e.target.value })}
                          placeholder="@haze.editorial"
                          className="w-full px-2.5 py-1.5 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                        />
                      </div>
                      <div className="sm:col-span-5">
                        <label className="block text-[10px] font-medium text-slate-500 mb-0.5">
                          URL Profil (https://...)
                        </label>
                        <input
                          type="url"
                          aria-label={`URL media sosial ${idx + 1}`}
                          value={soc.url}
                          onChange={(e) => updateSocialItem(idx, { url: e.target.value })}
                          placeholder="https://instagram.com/haze.editorial"
                          className="w-full px-2.5 py-1.5 text-xs font-mono rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                        />
                      </div>
                      <div className="sm:col-span-1 flex justify-end pt-3 sm:pt-0">
                        <button
                          type="button"
                          onClick={() => removeSocialItem(idx)}
                          aria-label={`Hapus media sosial ${idx + 1}`}
                          className="p-1.5 text-slate-400 hover:text-red-600 rounded"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-400 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={soc.active}
                        onChange={(e) => updateSocialItem(idx, { active: e.target.checked })}
                        className="w-3.5 h-3.5 rounded text-emerald-600"
                      />
                      <span>Tampilkan ikon media sosial ini</span>
                    </label>
                  </div>
                ))}
                {socialMedia.length === 0 && (
                  <p className="py-6 text-center text-xs text-slate-500">
                    Belum ada kanal media sosial. Klik &quot;Tambah Media Sosial&quot;.
                  </p>
                )}
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-slate-100 dark:border-slate-800">
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {firebaseUser
                ? canManage
                  ? `Terakhir diperbarui oleh ${siteProfile?.updatedBy || 'System'}`
                  : 'Peran Anda tidak memiliki izin seo:manage'
                : 'Masuk sebagai Admin untuk menyimpan pengaturan situs'}
            </span>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{saving ? 'Menyimpan...' : 'Simpan Pengaturan'}</span>
            </button>
          </div>
        </form>

        {/* Live Frontend Portal Preview */}
        <div className="bg-white dark:bg-[#111E21] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
          <div>
            <h2 className="text-sm font-display font-semibold text-slate-900 dark:text-slate-100">
              Pratinjau Tampilan Frontend
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Simulasi header, menu laman, kontak redaksi, dan media sosial yang dikirim ke frontend publik.
            </p>
          </div>

          {/* Mini Header Preview */}
          <div className="rounded-lg border border-slate-200 dark:border-slate-700 overflow-hidden">
            <div className="p-3 bg-[#112124] text-white space-y-2.5">
              <div className="flex items-center gap-2.5">
                {branding.logoUrl || branding.iconUrl ? (
                  <img
                    src={branding.logoUrl || branding.iconUrl}
                    alt={branding.mediaName || 'Logo'}
                    referrerPolicy="no-referrer"
                    className="w-9 h-9 rounded-lg object-cover border border-emerald-500/40 shrink-0"
                  />
                ) : (
                  <span className="w-9 h-9 rounded-lg bg-emerald-600 text-white font-display font-bold flex items-center justify-center shrink-0">
                    {(branding.mediaName || 'H').slice(0, 1).toUpperCase()}
                  </span>
                )}
                <div className="min-w-0">
                  <p className="text-sm font-display font-bold truncate">
                    {branding.mediaName || 'Nama Media'}
                  </p>
                  <p className="text-[11px] text-slate-300 truncate">
                    {branding.tagline || 'Tagline media Anda'}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5 pt-2 border-t border-white/10">
                {activeHeaderLinks.length > 0 ? (
                  activeHeaderLinks.map((item) => (
                    <span
                      key={item.id}
                      className="px-2 py-0.5 text-[11px] rounded bg-white/10 text-slate-100"
                    >
                      {item.label}
                    </span>
                  ))
                ) : (
                  <span className="text-[11px] text-slate-400">Menu header kosong</span>
                )}
              </div>
            </div>

            {/* Mini Footer Preview */}
            <div className="p-3 bg-slate-50 dark:bg-slate-900/80 space-y-3 text-xs">
              <div>
                <p className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Menu Laman
                </p>
                <div className="flex flex-wrap gap-x-3 gap-y-1">
                  {activePageLinks.length > 0 ? (
                    activePageLinks.map((item) => (
                      <span key={item.id} className="text-[11px] text-emerald-700 dark:text-emerald-400">
                        {item.label}
                      </span>
                    ))
                  ) : (
                    <span className="text-[11px] text-slate-400">Belum ada menu laman</span>
                  )}
                </div>
              </div>

              <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-1 text-[11px] text-slate-600 dark:text-slate-400">
                <p className="font-semibold text-slate-700 dark:text-slate-300">Alamat &amp; Kontak</p>
                {contact.address && <p>{contact.address}</p>}
                {(contact.city || contact.postalCode) && (
                  <p>
                    {[contact.city, contact.postalCode].filter(Boolean).join(' ')}
                  </p>
                )}
                {contact.phone && <p>Telp: {contact.phone}</p>}
                {contact.whatsapp && <p>WA: {contact.whatsapp}</p>}
                {(contact.editorialEmail || contact.email) && (
                  <p>{contact.editorialEmail || contact.email}</p>
                )}
                {contact.workingHours && <p>{contact.workingHours}</p>}
              </div>

              <div className="pt-2 border-t border-slate-200 dark:border-slate-800">
                <p className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Media Sosial ({activeSocials.length})
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {activeSocials.map((soc) => (
                    <span
                      key={soc.id}
                      className="px-2 py-0.5 text-[11px] rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200"
                    >
                      {soc.platform}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
