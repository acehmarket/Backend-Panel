import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Code2, Globe, Plus, Save, ShieldCheck, Trash2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { pushNotificationToFirestore } from '../lib/firestoreStore';
import { syncSiteHeaderSettings } from '../lib/firestoreSync';
import type { CustomMetaTag, RoutePath, SiteHeaderSettingsDto } from '../types/editorial';

interface HeaderSettingsPageProps {
  onNavigate: (path: RoutePath) => void;
}

interface MountedHeadTag {
  key: string;
  tag: string;
  detail: string;
}

function normalizeGscToken(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (trimmed.includes('<')) {
    const match =
      trimmed.match(/<meta\b[^>]*name\s*=\s*["']google-site-verification["'][^>]*content\s*=\s*["']([^"']+)["'][^>]*>/i) ||
      trimmed.match(/<meta\b[^>]*content\s*=\s*["']([^"']+)["'][^>]*name\s*=\s*["']google-site-verification["'][^>]*>/i);
    if (!match) {
      throw new Error('Tag GSC harus berupa <meta name="google-site-verification" content="..."> atau token verifikasi.');
    }
    const token = match[1].trim();
    if (!/^[a-zA-Z0-9._\-]{8,128}$/.test(token)) {
      throw new Error('Token verifikasi GSC mengandung karakter tidak valid.');
    }
    return token;
  }
  if (!/^[a-zA-Z0-9._\-]{8,128}$/.test(trimmed)) {
    throw new Error('Token GSC harus 8-128 karakter alfanumerik (atau tempel tag <meta> google-site-verification).');
  }
  return trimmed;
}

function normalizeGaId(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  const match = trimmed.match(/\b(G-[A-Z0-9]{6,20}|GT-[A-Z0-9]{6,20}|UA-\d{4,10}-\d{1,4})\b/);
  if (!match) {
    throw new Error('Google Analytics ID harus berformat G-XXXXXXXXXX, GT-XXXX, atau snippet gtag.js.');
  }
  return match[1];
}

function normalizeAdsenseId(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  const match = trimmed.match(/\b(ca-pub-\d{10,20})\b/);
  if (!match) {
    throw new Error('Google AdSense Publisher ID harus berformat ca-pub-XXXXXXXXXXXXXXXX.');
  }
  return match[1];
}

export function HeaderSettingsPage({ onNavigate }: HeaderSettingsPageProps) {
  const {
    firebaseUser,
    user,
    headerSettings,
    siteConfigRevision,
    hasPermission,
    setAuthModalOpen,
    refreshSiteConfig,
  } = useAuth();

  const [enabled, setEnabled] = useState(true);
  const [gscInput, setGscInput] = useState('');
  const [gaInput, setGaInput] = useState('');
  const [adsenseInput, setAdsenseInput] = useState('');
  const [customMetaTags, setCustomMetaTags] = useState<CustomMetaTag[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [mountedTags, setMountedTags] = useState<MountedHeadTag[]>([]);

  useEffect(() => {
    if (!headerSettings) return;
    setEnabled(headerSettings.enabled);
    setGscInput(headerSettings.gscVerificationToken);
    setGaInput(headerSettings.gaMeasurementId);
    setAdsenseInput(headerSettings.adsenseClientId);
    setCustomMetaTags(headerSettings.customMetaTags ?? []);
  }, [headerSettings]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const nodes = Array.from(document.head.querySelectorAll('[data-haze-head]'));
      const list: MountedHeadTag[] = nodes.map((el) => {
        const key = el.getAttribute('data-haze-head') ?? 'tag';
        if (el.tagName.toLowerCase() === 'meta') {
          return {
            key,
            tag: `<meta name="${el.getAttribute('name') ?? ''}" content="${el.getAttribute('content') ?? ''}">`,
            detail: `${el.getAttribute('name') ?? 'meta'} = ${el.getAttribute('content') ?? ''}`,
          };
        }
        return {
          key,
          tag: `<script async src="${el.getAttribute('src') ?? ''}"></script>`,
          detail: el.getAttribute('src') ?? 'script',
        };
      });
      setMountedTags(list);
    }, 30);
    return () => window.clearTimeout(timer);
  }, [headerSettings, siteConfigRevision]);

  const canManage = hasPermission('seo:manage') || hasPermission('settings:manage');

  const generatedPreviewLines = useMemo(() => {
    const lines: string[] = [];
    if (!enabled) return ['<!-- Injeksi header dinonaktifkan -->'];
    if (gscInput.trim()) {
      const gscMatch = gscInput.trim().match(/content\s*=\s*["']([^"']+)["']/i);
      const token = gscMatch ? gscMatch[1].trim() : gscInput.trim();
      lines.push(`<!-- Google Search Console -->\n<meta name="google-site-verification" content="${token}" />`);
    }
    if (gaInput.trim()) {
      const gaMatch = gaInput.trim().match(/\b(G-[A-Z0-9]{6,20}|GT-[A-Z0-9]{6,20}|UA-\d{4,10}-\d{1,4})\b/);
      const gaId = gaMatch ? gaMatch[1] : gaInput.trim();
      lines.push(
        `<!-- Google Analytics -->\n<script async src="https://www.googletagmanager.com/gtag/js?id=${gaId}"></script>`,
      );
    }
    if (adsenseInput.trim()) {
      const pubMatch = adsenseInput.trim().match(/\b(ca-pub-\d{10,20})\b/);
      const clientId = pubMatch ? pubMatch[1] : adsenseInput.trim();
      lines.push(
        `<!-- Google AdSense -->\n<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${clientId}" crossorigin="anonymous"></script>`,
      );
    }
    customMetaTags.forEach((m) => {
      if (m.name.trim() && m.content.trim()) {
        lines.push(`<meta name="${m.name.trim()}" content="${m.content.trim()}" />`);
      }
    });
    return lines.length > 0
      ? lines
      : ['<!-- Belum ada tag GSC, GA4, atau AdSense yang diisi -->'];
  }, [enabled, gscInput, gaInput, adsenseInput, customMetaTags]);

  function addCustomMetaRow() {
    if (customMetaTags.length >= 10) return;
    setCustomMetaTags((prev) => [...prev, { name: '', content: '' }]);
  }

  function updateCustomMetaRow(index: number, field: 'name' | 'content', value: string) {
    setCustomMetaTags((prev) =>
      prev.map((row, idx) => (idx === index ? { ...row, [field]: value } : row)),
    );
  }

  function removeCustomMetaRow(index: number) {
    setCustomMetaTags((prev) => prev.filter((_, idx) => idx !== index));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!firebaseUser) {
      setAuthModalOpen(true);
      return;
    }
    if (!firebaseUser.emailVerified) {
      setError('Verifikasi email Anda terlebih dahulu sebelum menyimpan pengaturan header ke Firestore.');
      return;
    }
    setError('');
    setNotice('');
    setSaving(true);
    try {
      const gscVerificationToken = normalizeGscToken(gscInput);
      const gaMeasurementId = normalizeGaId(gaInput);
      const adsenseClientId = normalizeAdsenseId(adsenseInput);
      const cleanedMeta = customMetaTags
        .filter((m) => m.name.trim() && m.content.trim())
        .slice(0, 10)
        .map((m) => ({ name: m.name.trim().slice(0, 64), content: m.content.trim().slice(0, 256) }));

      const nextSettings: SiteHeaderSettingsDto = {
        enabled,
        gscVerificationToken,
        gaMeasurementId,
        adsenseClientId,
        customMetaTags: cleanedMeta,
        updatedAt: new Date().toISOString(),
        updatedBy: user?.name || firebaseUser.displayName || firebaseUser.email || 'Admin',
      };

      await syncSiteHeaderSettings(nextSettings);
      await refreshSiteConfig();
      await pushNotificationToFirestore({
        type: 'security',
        title: 'Header SEO & Tracking Diperbarui',
        message: 'Konfigurasi GSC/GA4/AdSense disimpan ke Cloud Firestore.',
      });

      setEnabled(nextSettings.enabled);
      setGscInput(nextSettings.gscVerificationToken);
      setGaInput(nextSettings.gaMeasurementId);
      setAdsenseInput(nextSettings.adsenseClientId);
      setCustomMetaTags(nextSettings.customMetaTags);

      setNotice(
        'Pengaturan header GSC/GA/AdSense tersimpan di Cloud Firestore dan langsung terhubung ke <head> frontend.',
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan pengaturan header.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-display font-bold text-slate-900 dark:text-slate-100">
            Pengaturan Header SEO & Tracking
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Kelola kode Google Search Console, Google Analytics, dan Google AdSense di Cloud Firestore agar langsung terhubung ke frontend.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('/apps/ads')}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
        >
          <Code2 className="w-4 h-4 text-emerald-600" />
          <span>Kelola Slot Iklan AdSense</span>
        </button>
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

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-2 bg-white dark:bg-[#111E21] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5"
        >
          <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
            <div>
              <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Status Koneksi Otomatis &lt;head&gt;
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Saat aktif, tag tervalidasi otomatis dipasang dari Cloud Firestore saat frontend dimuat.
              </p>
            </div>
            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer shrink-0">
              <input
                id="header-enabled-toggle"
                type="checkbox"
                checked={enabled}
                onChange={(e) => setEnabled(e.target.checked)}
                className="w-4 h-4 accent-emerald-600 rounded"
              />
              <span>{enabled ? 'Aktif' : 'Nonaktif'}</span>
            </label>
          </div>

          <div>
            <label
              htmlFor="gsc-verification-input"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
            >
              Google Search Console (Token atau Tag &lt;meta&gt; Verifikasi)
            </label>
            <input
              id="gsc-verification-input"
              type="text"
              value={gscInput}
              onChange={(e) => setGscInput(e.target.value)}
              placeholder='<meta name="google-site-verification" content="abc123XYZ..." /> atau abc123XYZ'
              className="w-full px-3.5 py-2.5 text-sm font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
              Anda dapat menempelkan tag penuh &lt;meta name="google-site-verification"&gt; maupun token verifikasinya langsung.
            </p>
          </div>

          <div>
            <label
              htmlFor="ga-measurement-input"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
            >
              Google Analytics (GA4 Measurement ID atau Snippet gtag.js)
            </label>
            <textarea
              id="ga-measurement-input"
              rows={2}
              value={gaInput}
              onChange={(e) => setGaInput(e.target.value)}
              placeholder='G-HAZE2026XY atau <script async src="https://www.googletagmanager.com/gtag/js?id=G-HAZE2026XY"></script>'
              className="w-full px-3.5 py-2 text-sm font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          <div>
            <label
              htmlFor="adsense-client-input"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
            >
              Google AdSense Header Script (Publisher ID ca-pub-... atau Snippet &lt;script&gt;)
            </label>
            <textarea
              id="adsense-client-input"
              rows={2}
              value={adsenseInput}
              onChange={(e) => setAdsenseInput(e.target.value)}
              placeholder='ca-pub-1234567890123456 atau <script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-1234567890123456" crossorigin="anonymous"></script>'
              className="w-full px-3.5 py-2 text-sm font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                Meta Tag Verifikasi Tambahan (Bing, Yandex, Pinterest, dll)
              </p>
              <button
                type="button"
                onClick={addCustomMetaRow}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Tambah Meta</span>
              </button>
            </div>

            {customMetaTags.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Belum ada tag meta tambahan. Klik "Tambah Meta" bila diperlukan.
              </p>
            ) : (
              <div className="space-y-2">
                {customMetaTags.map((row, idx) => (
                  <div key={idx} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                    <input
                      type="text"
                      aria-label={`Custom meta name ${idx + 1}`}
                      value={row.name}
                      onChange={(e) => updateCustomMetaRow(idx, 'name', e.target.value)}
                      placeholder="name (mis. msvalidate.01)"
                      className="sm:col-span-4 px-3 py-2 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                    />
                    <input
                      type="text"
                      aria-label={`Custom meta content ${idx + 1}`}
                      value={row.content}
                      onChange={(e) => updateCustomMetaRow(idx, 'content', e.target.value)}
                      placeholder="content token"
                      className="sm:col-span-7 px-3 py-2 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                    />
                    <button
                      type="button"
                      onClick={() => removeCustomMetaRow(idx)}
                      aria-label={`Remove custom meta ${idx + 1}`}
                      className="sm:col-span-1 p-2 text-slate-400 hover:text-red-600 rounded-lg justify-self-end"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-slate-100 dark:border-slate-800">
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {firebaseUser
                ? canManage
                  ? `Terakhir disimpan oleh ${headerSettings?.updatedBy || 'System'}`
                  : 'Peran Anda tidak memiliki izin seo:manage'
                : 'Masuk sebagai Admin untuk menyimpan pengaturan header'}
            </span>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50 whitespace-nowrap"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{saving ? 'Menyimpan...' : 'Simpan & Hubungkan ke Frontend'}</span>
            </button>
          </div>
        </form>

        {/* Live Frontend <head> Connection Inspector */}
        <div className="space-y-4">
          <div className="bg-white dark:bg-[#111E21] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Globe className="w-4 h-4 text-emerald-600" />
                <h2 className="text-sm font-display font-semibold text-slate-900 dark:text-slate-100">
                  Status Koneksi Frontend &lt;head&gt;
                </h2>
              </div>
              <span className="text-xs font-mono text-emerald-600 dark:text-emerald-400 tabular-nums">
                {mountedTags.length} aktif
              </span>
            </div>

            <div className="divide-y divide-slate-100 dark:divide-slate-800" data-testid="live-head-status">
              {mountedTags.length === 0 ? (
                <p className="py-4 text-xs text-slate-500 dark:text-slate-400">
                  Belum ada tag GSC, GA4, atau AdSense yang terpasang di DOM &lt;head&gt;.
                </p>
              ) : (
                mountedTags.map((item) => (
                  <div key={item.key} className="py-2.5 flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-800 dark:text-slate-200 uppercase">
                        {item.key}
                      </p>
                      <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 break-all mt-0.5">
                        {item.detail}
                      </p>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="bg-white dark:bg-[#111E21] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
              <h2 className="text-sm font-display font-semibold text-slate-900 dark:text-slate-100">
                Pratinjau Output &lt;head&gt; Tervalidasi
              </h2>
            </div>
            <pre className="p-3 rounded-lg bg-slate-950 text-emerald-300 text-[11px] font-mono overflow-x-auto whitespace-pre-wrap break-all leading-relaxed">
              {generatedPreviewLines.join('\n\n')}
            </pre>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Hanya domain resmi Google Analytics dan Google AdSense serta meta verifikasi tersanitasi yang diizinkan masuk ke DOM.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
