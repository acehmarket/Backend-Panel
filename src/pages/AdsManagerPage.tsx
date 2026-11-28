import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Code2, Eye, Image as ImageIcon, Plus, Power, Save, Trash2 } from 'lucide-react';
import { AdSlotRenderer } from '../components/AdSlotRenderer';
import { useAuth } from '../context/AuthContext';
import {
  deleteAdSlotFromFirestore,
  fetchAllAdSlotsFromFirestore,
  fetchGalleryFromFirestore,
  pushNotificationToFirestore,
  saveAdSlotToFirestore,
} from '../lib/firestoreStore';
import type {
  AdFormatType,
  AdPlacement,
  AdSizePreset,
  AdSlotDto,
  GalleryItemDto,
  RoutePath,
} from '../types/editorial';

interface AdsManagerPageProps {
  onNavigate: (path: RoutePath) => void;
}

const SIZE_PRESETS: { value: AdSizePreset; label: string; width: number; height: number }[] = [
  { value: '728x90', label: 'Leaderboard (728 × 90)', width: 728, height: 90 },
  { value: '300x250', label: 'Medium Rectangle (300 × 250)', width: 300, height: 250 },
  { value: '336x280', label: 'Large Rectangle (336 × 280)', width: 336, height: 280 },
  { value: '160x600', label: 'Wide Skyscraper (160 × 600)', width: 160, height: 600 },
  { value: '320x100', label: 'Mobile Banner (320 × 100)', width: 320, height: 100 },
  { value: '970x250', label: 'Billboard (970 × 250)', width: 970, height: 250 },
  { value: 'responsive', label: 'Responsive Auto Width', width: 728, height: 90 },
  { value: 'custom', label: 'Ukuran Kustom (W × H)', width: 468, height: 60 },
];

const PLACEMENTS: { value: AdPlacement; label: string }[] = [
  { value: 'header_banner', label: 'Header Leaderboard' },
  { value: 'sidebar_rect', label: 'Sidebar Rectangle' },
  { value: 'in_article', label: 'In-Article (Dalam Berita)' },
  { value: 'footer_banner', label: 'Footer Banner' },
];

export function AdsManagerPage({ onNavigate }: AdsManagerPageProps) {
  const {
    firebaseUser,
    headerSettings,
    hasPermission,
    setAuthModalOpen,
    refreshSiteConfig,
  } = useAuth();

  const [slots, setSlots] = useState<AdSlotDto[]>([]);
  const [gallery, setGallery] = useState<GalleryItemDto[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [formatType, setFormatType] = useState<AdFormatType>('html_size');
  const [placement, setPlacement] = useState<AdPlacement>('in_article');
  const [sizePreset, setSizePreset] = useState<AdSizePreset>('300x250');
  const [customWidth, setCustomWidth] = useState(300);
  const [customHeight, setCustomHeight] = useState(250);
  const [active, setActive] = useState(true);

  // AdSense HTML fields
  const [rawHtml, setRawHtml] = useState('');
  const [adsenseClientId, setAdsenseClientId] = useState('');
  const [adsenseSlotId, setAdsenseSlotId] = useState('');

  // Manual Image fields
  const [imageUrl, setImageUrl] = useState(
    '/src/assets/images/gallery_newsroom_desk_1795834434436.jpg',
  );
  const [targetUrl, setTargetUrl] = useState('https://haze.press');
  const [altText, setAltText] = useState('Haze Editorial Sponsored Banner');
  const [sponsorLabel, setSponsorLabel] = useState('Display Partner');

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadAll = useCallback(async () => {
    try {
      const [adsList, galList] = await Promise.all([
        fetchAllAdSlotsFromFirestore(),
        fetchGalleryFromFirestore().catch(() => []),
      ]);
      setSlots(adsList);
      setGallery(galList);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat daftar slot iklan dari Firestore.');
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll, firebaseUser]);

  useEffect(() => {
    if (!adsenseClientId && headerSettings?.adsenseClientId) {
      setAdsenseClientId(headerSettings.adsenseClientId);
    }
  }, [headerSettings, adsenseClientId]);

  function resetForm() {
    setEditingId(null);
    setName('');
    setFormatType('html_size');
    setPlacement('in_article');
    setSizePreset('300x250');
    setCustomWidth(300);
    setCustomHeight(250);
    setActive(true);
    setRawHtml('');
    setAdsenseClientId(headerSettings?.adsenseClientId || '');
    setAdsenseSlotId('');
    setImageUrl('/src/assets/images/gallery_newsroom_desk_1795834434436.jpg');
    setTargetUrl('https://haze.press');
    setAltText('Haze Editorial Sponsored Banner');
    setSponsorLabel('Display Partner');
    setError('');
  }

  function loadSlotIntoForm(slot: AdSlotDto) {
    setEditingId(slot.id);
    setName(slot.name);
    setFormatType(slot.formatType);
    setPlacement(slot.placement);
    setSizePreset(slot.sizePreset);
    setCustomWidth(slot.width);
    setCustomHeight(slot.height);
    setActive(slot.active);
    setRawHtml(slot.sanitizedHtmlSnippet);
    setAdsenseClientId(slot.adsenseClientId);
    setAdsenseSlotId(slot.adsenseSlotId);
    setImageUrl(slot.imageUrl || '/src/assets/images/gallery_newsroom_desk_1795834434436.jpg');
    setTargetUrl(slot.targetUrl || 'https://haze.press');
    setAltText(slot.altText || slot.name);
    setSponsorLabel(slot.sponsorLabel || 'Display Partner');
    setError('');
    setNotice('');
  }

  function handlePresetChange(nextPreset: AdSizePreset) {
    setSizePreset(nextPreset);
    const match = SIZE_PRESETS.find((p) => p.value === nextPreset);
    if (match && nextPreset !== 'custom') {
      setCustomWidth(match.width);
      setCustomHeight(match.height);
    }
  }

  function handleRawHtmlChange(nextHtml: string) {
    setRawHtml(nextHtml);
    const clientMatch = nextHtml.match(/data-ad-client\s*=\s*["'](ca-pub-\d{10,20})["']/i);
    const slotMatch = nextHtml.match(/data-ad-slot\s*=\s*["'](\d{5,20})["']/i);
    const wMatch = nextHtml.match(/width\s*:\s*(\d{2,4})px/i);
    const hMatch = nextHtml.match(/height\s*:\s*(\d{2,4})px/i);

    if (clientMatch) setAdsenseClientId(clientMatch[1]);
    if (slotMatch) setAdsenseSlotId(slotMatch[1]);
    if (wMatch && hMatch) {
      const w = Number(wMatch[1]);
      const h = Number(hMatch[1]);
      const presetKey = `${w}x${h}` as AdSizePreset;
      const found = SIZE_PRESETS.find((p) => p.value === presetKey);
      if (found) {
        setSizePreset(found.value);
        setCustomWidth(found.width);
        setCustomHeight(found.height);
      } else {
        setSizePreset('custom');
        setCustomWidth(w);
        setCustomHeight(h);
      }
    }
  }

  const resolvedDims = useMemo(() => {
    if (sizePreset === 'custom') {
      return { width: Number(customWidth) || 300, height: Number(customHeight) || 250 };
    }
    const found = SIZE_PRESETS.find((p) => p.value === sizePreset);
    return found ? { width: found.width, height: found.height } : { width: 300, height: 250 };
  }, [sizePreset, customWidth, customHeight]);

  const previewSlot: AdSlotDto = useMemo(
    () => ({
      id: editingId ?? 'preview',
      name: name.trim() || 'Pratinjau Slot Iklan',
      formatType,
      placement,
      sizePreset,
      width: resolvedDims.width,
      height: resolvedDims.height,
      responsive: sizePreset === 'responsive',
      active: true,
      adsenseClientId: adsenseClientId.trim() || 'ca-pub-0000000000000000',
      adsenseSlotId: adsenseSlotId.trim() || '1234567890',
      adsenseFormat: sizePreset === 'responsive' ? 'auto' : 'rectangle',
      fullWidthResponsive: sizePreset === 'responsive',
      sanitizedHtmlSnippet: rawHtml,
      imageUrl: imageUrl.trim(),
      targetUrl: targetUrl.trim() || 'https://haze.press',
      altText: altText.trim() || name.trim() || 'Banner Display',
      sponsorLabel: sponsorLabel.trim() || 'Display Partner',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    }),
    [
      editingId,
      name,
      formatType,
      placement,
      sizePreset,
      resolvedDims,
      adsenseClientId,
      adsenseSlotId,
      rawHtml,
      imageUrl,
      targetUrl,
      altText,
      sponsorLabel,
    ],
  );

  async function handleSaveSlot(e: React.FormEvent) {
    e.preventDefault();
    if (!firebaseUser) {
      setAuthModalOpen(true);
      return;
    }
    if (!firebaseUser.emailVerified) {
      setError('Verifikasi email Anda terlebih dahulu sebelum menyimpan slot iklan ke Firestore.');
      return;
    }
    setError('');
    setNotice('');
    setSaving(true);
    try {
      const cleanClient = adsenseClientId.trim();
      const cleanSlot = adsenseSlotId.trim();
      if (formatType === 'html_size' && (!/^ca-pub-\d{10,20}$/.test(cleanClient) || !/^\d{5,20}$/.test(cleanSlot))) {
        throw new Error('Masukkan Publisher ID (ca-pub-...) dan Slot ID numerik yang valid.');
      }
      if (formatType === 'manual_image' && !imageUrl.trim()) {
        throw new Error('URL gambar iklan displai wajib diisi.');
      }

      const safeSnippet =
        formatType === 'html_size'
          ? `<ins class="adsbygoogle" style="${sizePreset === 'responsive' ? 'display:block' : `display:inline-block;width:${resolvedDims.width}px;height:${resolvedDims.height}px`}" data-ad-client="${cleanClient}" data-ad-slot="${cleanSlot}"></ins>`
          : '';

      const saved = await saveAdSlotToFirestore(editingId, {
        name,
        formatType,
        placement,
        sizePreset,
        width: resolvedDims.width,
        height: resolvedDims.height,
        responsive: sizePreset === 'responsive',
        active,
        adsenseClientId: formatType === 'html_size' ? cleanClient : '',
        adsenseSlotId: formatType === 'html_size' ? cleanSlot : '',
        adsenseFormat: sizePreset === 'responsive' ? 'auto' : 'rectangle',
        fullWidthResponsive: sizePreset === 'responsive',
        sanitizedHtmlSnippet: safeSnippet,
        imageUrl: formatType === 'manual_image' ? imageUrl.trim() : '',
        targetUrl: formatType === 'manual_image' ? targetUrl.trim() : '',
        altText: formatType === 'manual_image' ? altText.trim() : '',
        sponsorLabel: formatType === 'manual_image' ? sponsorLabel.trim() : '',
      });

      if (editingId) {
        setSlots((prev) => prev.map((s) => (s.id === saved.id ? saved : s)));
      } else {
        setSlots((prev) => [saved, ...prev]);
      }

      await refreshSiteConfig();
      await pushNotificationToFirestore({
        type: 'security',
        title: 'Slot Iklan Diperbarui',
        message: `Slot iklan "${saved.name}" disimpan ke Cloud Firestore.`,
      });
      setNotice(
        `Slot iklan "${saved.name}" (${saved.formatType === 'html_size' ? 'AdSense Ukuran' : 'Image Manual'}) disimpan ke Cloud Firestore.`,
      );
      if (!editingId) resetForm();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan slot iklan ke Firestore.');
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleActive(slot: AdSlotDto) {
    if (!firebaseUser) {
      setAuthModalOpen(true);
      return;
    }
    try {
      const updated = await saveAdSlotToFirestore(slot.id, {
        ...slot,
        active: !slot.active,
      });
      setSlots((prev) => prev.map((s) => (s.id === slot.id ? updated : s)));
      await refreshSiteConfig();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memperbarui status iklan.');
    }
  }

  async function handleDelete(slot: AdSlotDto) {
    if (!firebaseUser) {
      setAuthModalOpen(true);
      return;
    }
    try {
      await deleteAdSlotFromFirestore(slot.id);
      setSlots((prev) => prev.filter((s) => s.id !== slot.id));
      if (editingId === slot.id) resetForm();
      await refreshSiteConfig();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghapus slot iklan.');
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-display font-bold text-slate-900 dark:text-slate-100">
            Manajemen Kode AdSense & Iklan Displai
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Atur unit iklan berdasarkan ukuran standar AdSense atau unggah gambar iklan displai manual di Cloud Firestore.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('/settings/header')}
            className="px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            Header GSC / GA / AdSense
          </button>
          <button
            type="button"
            onClick={resetForm}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-slate-900 dark:bg-slate-800 text-white hover:bg-slate-800 whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Slot Baru</span>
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

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <form
          onSubmit={handleSaveSlot}
          className="lg:col-span-2 bg-white dark:bg-[#111E21] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5"
        >
          {/* Format Mode Switch */}
          <div>
            <p className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
              Format Iklan
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setFormatType('html_size')}
                className={`flex items-center gap-3 p-3.5 rounded-lg border text-left transition-colors ${
                  formatType === 'html_size'
                    ? 'border-emerald-600 bg-emerald-50/60 dark:bg-emerald-950/30 text-slate-900 dark:text-slate-100'
                    : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                }`}
              >
                <Code2 className="w-5 h-5 text-emerald-600 shrink-0" />
                <div>
                  <p className="text-sm font-semibold">HTML Ads Berdasarkan Ukuran</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Tempel kode &lt;ins class="adsbygoogle"&gt; + pilih ukuran IAB
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setFormatType('manual_image')}
                className={`flex items-center gap-3 p-3.5 rounded-lg border text-left transition-colors ${
                  formatType === 'manual_image'
                    ? 'border-emerald-600 bg-emerald-50/60 dark:bg-emerald-950/30 text-slate-900 dark:text-slate-100'
                    : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                }`}
              >
                <ImageIcon className="w-5 h-5 text-emerald-600 shrink-0" />
                <div>
                  <p className="text-sm font-semibold">Image Manual (Iklan Displai)</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Pilih banner gambar + URL klik tujuan sponsor
                  </p>
                </div>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="ad-name" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Nama Slot Iklan
              </label>
              <input
                id="ad-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Contoh: Leaderboard Atas 728x90"
                className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
              />
            </div>

            <div>
              <label htmlFor="ad-placement" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Posisi Penempatan Frontend
              </label>
              <select
                id="ad-placement"
                value={placement}
                onChange={(e) => setPlacement(e.target.value as AdPlacement)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
              >
                {PLACEMENTS.map((p) => (
                  <option key={p.value} value={p.value}>
                    {p.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className={sizePreset === 'custom' ? 'sm:col-span-1' : 'sm:col-span-3'}>
              <label htmlFor="ad-size-preset" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Ukuran Iklan (Berdasarkan Ukuran)
              </label>
              <select
                id="ad-size-preset"
                value={sizePreset}
                onChange={(e) => handlePresetChange(e.target.value as AdSizePreset)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
              >
                {SIZE_PRESETS.map((preset) => (
                  <option key={preset.value} value={preset.value}>
                    {preset.label}
                  </option>
                ))}
              </select>
            </div>

            {sizePreset === 'custom' && (
              <>
                <div>
                  <label htmlFor="ad-width" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Lebar (px)
                  </label>
                  <input
                    id="ad-width"
                    type="number"
                    min={100}
                    max={1200}
                    value={customWidth}
                    onChange={(e) => setCustomWidth(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                  />
                </div>
                <div>
                  <label htmlFor="ad-height" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Tinggi (px)
                  </label>
                  <input
                    id="ad-height"
                    type="number"
                    min={50}
                    max={900}
                    value={customHeight}
                    onChange={(e) => setCustomHeight(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                  />
                </div>
              </>
            )}
          </div>

          {formatType === 'html_size' ? (
            <div className="space-y-4 pt-2 border-t border-slate-100 dark:border-slate-800">
              <div>
                <label htmlFor="ad-raw-html" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Tempel Kode HTML AdSense (&lt;ins class="adsbygoogle"&gt;...)
                </label>
                <textarea
                  id="ad-raw-html"
                  rows={4}
                  value={rawHtml}
                  onChange={(e) => handleRawHtmlChange(e.target.value)}
                  placeholder='<ins class="adsbygoogle" style="display:inline-block;width:300px;height:250px" data-ad-client="ca-pub-1234567890123456" data-ad-slot="9876543210"></ins>'
                  className="w-full px-3.5 py-2.5 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="ad-client-id" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    AdSense Publisher ID (data-ad-client)
                  </label>
                  <input
                    id="ad-client-id"
                    type="text"
                    value={adsenseClientId}
                    onChange={(e) => setAdsenseClientId(e.target.value)}
                    placeholder="ca-pub-1234567890123456"
                    className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                  />
                </div>
                <div>
                  <label htmlFor="ad-slot-id" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    AdSense Slot ID (data-ad-slot)
                  </label>
                  <input
                    id="ad-slot-id"
                    type="text"
                    value={adsenseSlotId}
                    onChange={(e) => setAdsenseSlotId(e.target.value)}
                    placeholder="9876543210"
                    className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                  />
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-4 pt-2 border-t border-slate-100 dark:border-slate-800">
              <div>
                <label htmlFor="ad-image-url" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  URL Gambar Iklan Displai
                </label>
                <input
                  id="ad-image-url"
                  type="text"
                  value={imageUrl}
                  onChange={(e) => setImageUrl(e.target.value)}
                  placeholder="/src/assets/images/gallery_newsroom_desk_1795834434436.jpg"
                  className="w-full px-3.5 py-2 text-sm font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                />
                {gallery.length > 0 && (
                  <div className="mt-2">
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mb-1.5">
                      Atau pilih cepat dari Galeri Redaksi:
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {gallery.slice(0, 5).map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            setImageUrl(item.imageUrl);
                            if (!altText.trim()) setAltText(item.title);
                          }}
                          className={`rounded-lg overflow-hidden border-2 transition-colors ${
                            imageUrl === item.imageUrl
                              ? 'border-emerald-600'
                              : 'border-slate-200 dark:border-slate-700 hover:border-emerald-400'
                          }`}
                          title={item.title}
                        >
                          <img
                            src={item.imageUrl}
                            alt={item.title}
                            referrerPolicy="no-referrer"
                            className="w-16 h-10 object-cover"
                          />
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="ad-target-url" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    URL Tujuan Klik (https://)
                  </label>
                  <input
                    id="ad-target-url"
                    type="url"
                    value={targetUrl}
                    onChange={(e) => setTargetUrl(e.target.value)}
                    placeholder="https://haze.press/sponsor"
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                  />
                </div>
                <div>
                  <label htmlFor="ad-alt-text" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Teks Alt & Keterangan Banner
                  </label>
                  <input
                    id="ad-alt-text"
                    type="text"
                    value={altText}
                    onChange={(e) => setAltText(e.target.value)}
                    placeholder="Sponsor Kampanye Redaksi"
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="ad-sponsor-label" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Label Pengiklan (Opsional)
                </label>
                <input
                  id="ad-sponsor-label"
                  type="text"
                  value={sponsorLabel}
                  onChange={(e) => setSponsorLabel(e.target.value)}
                  placeholder="Sponsored Display"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                />
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-slate-100 dark:border-slate-800">
            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={active}
                onChange={(e) => setActive(e.target.checked)}
                className="w-4 h-4 accent-emerald-600 rounded"
              />
              <span>Tayangkan langsung di frontend (Aktif)</span>
            </label>

            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50 whitespace-nowrap"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{saving ? 'Menyimpan...' : editingId ? 'Perbarui Slot Iklan' : 'Simpan Slot Iklan'}</span>
            </button>
          </div>
        </form>

        {/* Live Render Preview Card */}
        <div className="bg-white dark:bg-[#111E21] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Eye className="w-4 h-4 text-emerald-600" />
            <h2 className="text-sm font-display font-semibold text-slate-900 dark:text-slate-100">
              Pratinjau Langsung Iklan
            </h2>
          </div>

          <AdSlotRenderer slot={previewSlot} compactPreview />

          <div className="text-xs text-slate-500 dark:text-slate-400 space-y-1 pt-2 border-t border-slate-100 dark:border-slate-800">
            <p>
              Format: <span className="font-medium text-slate-700 dark:text-slate-200">{formatType === 'html_size' ? 'HTML AdSense Ukuran' : 'Image Manual Displai'}</span>
            </p>
            <p className="tabular-nums">
              Dimensi: <span className="font-mono text-slate-700 dark:text-slate-200">{sizePreset === 'responsive' ? 'Responsive Auto' : `${resolvedDims.width} × ${resolvedDims.height} px`}</span>
            </p>
          </div>
        </div>
      </div>

      {/* Configured Ad Slots List */}
      <div className="bg-white dark:bg-[#111E21] border border-slate-200 dark:border-slate-800 rounded-xl p-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-base font-display font-semibold text-slate-900 dark:text-slate-100">
            Slot Iklan Terkonfigurasi ({slots.length})
          </h2>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            {hasPermission('ads:manage') ? 'Hak akses ads:manage aktif' : 'Mode lihat'}
          </span>
        </div>

        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {slots.map((slot) => (
            <div key={slot.id} className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => loadSlotIntoForm(slot)}
                    className="text-sm font-semibold text-slate-900 dark:text-slate-100 hover:text-emerald-600 text-left"
                  >
                    {slot.name}
                  </button>
                  <span className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                    {slot.responsive ? 'Responsive' : `${slot.width}×${slot.height}`}
                  </span>
                  <span
                    className={`text-xs font-medium ${
                      slot.active ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400'
                    }`}
                  >
                    · {slot.active ? 'Aktif' : 'Dijeda'}
                  </span>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  {slot.formatType === 'html_size'
                    ? `AdSense (${slot.adsenseClientId} / Slot ${slot.adsenseSlotId})`
                    : `Display Image (${slot.targetUrl})`}
                  {' · Posisi: '}
                  {PLACEMENTS.find((p) => p.value === slot.placement)?.label ?? slot.placement}
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => loadSlotIntoForm(slot)}
                  className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  Edit
                </button>
                <button
                  type="button"
                  onClick={() => void handleToggleActive(slot)}
                  aria-label={`Toggle status ${slot.name}`}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <Power className="w-3.5 h-3.5" />
                  <span>{slot.active ? 'Jeda' : 'Aktifkan'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleDelete(slot)}
                  aria-label={`Delete ad slot ${slot.name}`}
                  className="p-1.5 text-slate-400 hover:text-red-600 rounded-lg"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
          {slots.length === 0 && (
            <p className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
              Belum ada slot iklan yang dibuat di Firestore.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
