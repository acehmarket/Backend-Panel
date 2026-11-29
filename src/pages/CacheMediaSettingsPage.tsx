import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Database,
  HardDrive,
  Image as ImageIcon,
  Layers,
  RefreshCw,
  RotateCcw,
  Save,
  Sliders,
  Sparkles,
  Trash2,
  Upload,
  Zap,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  clearBrowserCaches,
  fetchServerCacheStats,
  getCompressionSettings,
  inspectBrowserCaches,
  saveCompressionSettings,
} from '../lib/cacheManager';
import {
  DEFAULT_COMPRESSION_SETTINGS,
  formatBytes,
} from '../lib/imageCompressionUtils';
import { compressImageBeforeUpload } from '../lib/imageCompressor';
import type {
  CacheClearScope,
  CacheStatsDto,
  ImageCompressionSettings,
  ImageCompressionStats,
  ImageOutputFormat,
} from '../types/editorial';

const BUCKET_LABELS: Record<string, { label: string; desc: string }> = {
  analytics: {
    label: 'API Analytics',
    desc: 'Ringkasan metrik redaksi & funnel publikasi (/api/v1/analytics)',
  },
  site_config: {
    label: 'Site Config & Ads',
    desc: 'Konfigurasi identitas media, menu header SEO, dan slot iklan aktif',
  },
  database_sql: {
    label: 'Schema & Seed SQL',
    desc: 'Cache pembacaan file database/schema.sql & database/seed.sql',
  },
  guides: {
    label: 'Laman Panduan',
    desc: 'Daftar panduan redaksi dan dokumentasi operasional internal',
  },
};

const SCOPE_OPTIONS: { id: Exclude<CacheClearScope, 'all'>; label: string; desc: string }[] = [
  {
    id: 'api_cache',
    label: 'API Cache Server',
    desc: 'Bersihkan cache analytics, site_config, dan panduan di memori server',
  },
  {
    id: 'sql_cache',
    label: 'SQL File Cache',
    desc: 'Muat ulang file schema.sql dan seed.sql dari disk saat request berikutnya',
  },
  {
    id: 'browser_cache',
    label: 'Browser CacheStorage',
    desc: 'Hapus seluruh Cache API / Service Worker bucket pada browser ini',
  },
  {
    id: 'storage_cache',
    label: 'App Local & Session Cache',
    desc: 'Bersihkan cache sementara di localStorage & sessionStorage (sesi login tetap aman)',
  },
];

async function buildSampleTestImageFile(): Promise<File> {
  const canvas = document.createElement('canvas');
  canvas.width = 2000;
  canvas.height = 1333;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 2000, 1333);
    grad.addColorStop(0, '#0f292c');
    grad.addColorStop(0.5, '#134e4a');
    grad.addColorStop(1, '#065f46');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 2000, 1333);

    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.lineWidth = 3;
    for (let x = 0; x <= 2000; x += 125) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, 1333);
      ctx.stroke();
    }
    for (let y = 0; y <= 1333; y += 125) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(2000, y);
      ctx.stroke();
    }

    ctx.fillStyle = 'rgba(16, 185, 129, 0.28)';
    ctx.beginPath();
    ctx.arc(1500, 520, 340, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 78px sans-serif';
    ctx.fillText('HAZE EDITORIAL MEDIA', 140, 380);
    ctx.font = '40px sans-serif';
    ctx.fillStyle = '#a7f3d0';
    ctx.fillText('Simulasi Uji Kompresi Otomatis 2000 x 1333 px', 140, 455);
  }

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Gagal membuat gambar uji sampel.'))),
      'image/png',
    );
  });

  return new File([blob], 'sample-newsroom-2000x1333.png', { type: 'image/png' });
}

export function CacheMediaSettingsPage() {
  const { user, hasPermission, cacheEpoch, clearAllAppCache, setAuthModalOpen } = useAuth();

  const [serverStats, setServerStats] = useState<CacheStatsDto | null>(null);
  const [browserStats, setBrowserStats] = useState<{
    cacheBuckets: string[];
    appStorageKeys: number;
    estimatedStorageBytes: number;
  }>({ cacheBuckets: [], appStorageKeys: 0, estimatedStorageBytes: 0 });
  const [loadingStats, setLoadingStats] = useState(true);
  const [clearing, setClearing] = useState(false);
  const [selectedScopes, setSelectedScopes] = useState<Exclude<CacheClearScope, 'all'>[]>([
    'api_cache',
    'sql_cache',
    'browser_cache',
    'storage_cache',
  ]);
  const [cacheNotice, setCacheNotice] = useState<{ type: 'ok' | 'warn'; text: string } | null>(null);

  const [compressionPrefs, setCompressionPrefs] = useState<ImageCompressionSettings>(() =>
    getCompressionSettings(),
  );
  const [prefsNotice, setPrefsNotice] = useState<string>('');

  const [testingImage, setTestingImage] = useState(false);
  const [testError, setTestError] = useState('');
  const [testPreview, setTestPreview] = useState<{
    originalUrl: string;
    compressedUrl: string;
    originalName: string;
    compressedName: string;
    stats: ImageCompressionStats;
  } | null>(null);

  const loadStats = useCallback(async () => {
    setLoadingStats(true);
    try {
      const [srv, brw] = await Promise.all([fetchServerCacheStats(), inspectBrowserCaches()]);
      setServerStats(srv);
      setBrowserStats(brw);
    } catch (err) {
      setCacheNotice({
        type: 'warn',
        text: err instanceof Error ? err.message : 'Gagal memuat statistik cache.',
      });
    } finally {
      setLoadingStats(false);
    }
  }, []);

  useEffect(() => {
    void loadStats();
  }, [loadStats, cacheEpoch]);

  useEffect(() => {
    return () => {
      if (testPreview) {
        URL.revokeObjectURL(testPreview.originalUrl);
        URL.revokeObjectURL(testPreview.compressedUrl);
      }
    };
  }, [testPreview]);

  const toggleScope = (scope: Exclude<CacheClearScope, 'all'>) => {
    setSelectedScopes((prev) =>
      prev.includes(scope) ? prev.filter((item) => item !== scope) : [...prev, scope],
    );
  };

  const handleClearCaches = async (scopesToRun: CacheClearScope[]) => {
    if (scopesToRun.length === 0) {
      setCacheNotice({ type: 'warn', text: 'Pilih minimal satu cakupan cache untuk dibersihkan.' });
      return;
    }

    setClearing(true);
    setCacheNotice(null);
    try {
      const canClearServer = Boolean(user && hasPermission('settings:manage'));
      const wantsServer = scopesToRun.some(
        (s) => s === 'all' || s === 'api_cache' || s === 'sql_cache',
      );

      if (canClearServer && wantsServer) {
        const result = await clearAllAppCache(scopesToRun);
        await loadStats();
        setCacheNotice({
          type: 'ok',
          text: `Cache dibersihkan (${result.clearedEntries} entri server, epoch #${result.cacheEpoch}). Sinyal invalidasi WebSocket telah dikirim ke seluruh tab aktif.`,
        });
      } else {
        const browserOnly = await clearBrowserCaches(scopesToRun);
        await loadStats();
        setCacheNotice({
          type: wantsServer ? 'warn' : 'ok',
          text: wantsServer
            ? `Cache browser dibersihkan (${browserOnly.deletedCacheBuckets} bucket, ${browserOnly.clearedStorageKeys} kunci storage). Masuk sebagai Admin (settings:manage) untuk ikut membersihkan cache memori server.`
            : `Cache browser dibersihkan (${browserOnly.deletedCacheBuckets} bucket, ${browserOnly.clearedStorageKeys} kunci storage).`,
        });
      }
    } catch (err) {
      setCacheNotice({
        type: 'warn',
        text: err instanceof Error ? err.message : 'Gagal membersihkan cache.',
      });
    } finally {
      setClearing(false);
    }
  };

  const handleSaveCompressionPrefs = (e: React.FormEvent) => {
    e.preventDefault();
    const saved = saveCompressionSettings(compressionPrefs);
    setCompressionPrefs(saved);
    setPrefsNotice(
      saved.enabled
        ? `Pengaturan disimpan: Maks ${saved.maxWidth}×${saved.maxHeight}px, kualitas ${Math.round(saved.quality * 100)}%, format ${saved.outputFormat === 'original' ? 'sesuai asli' : saved.outputFormat.replace('image/', '').toUpperCase()}.`
        : 'Kompresi otomatis dinonaktifkan; file gambar akan diunggah apa adanya.',
    );
  };

  const handleResetCompressionPrefs = () => {
    const reset = saveCompressionSettings(DEFAULT_COMPRESSION_SETTINGS);
    setCompressionPrefs(reset);
    setPrefsNotice('Pengaturan kompresi dikembalikan ke standar optimal redaksi.');
  };

  const runCompressionTest = async (file: File) => {
    setTestingImage(true);
    setTestError('');
    try {
      const result = await compressImageBeforeUpload(file, compressionPrefs);
      const originalUrl = URL.createObjectURL(file);
      const compressedUrl = URL.createObjectURL(result.blob);
      setTestPreview((prev) => {
        if (prev) {
          URL.revokeObjectURL(prev.originalUrl);
          URL.revokeObjectURL(prev.compressedUrl);
        }
        return {
          originalUrl,
          compressedUrl,
          originalName: file.name,
          compressedName: result.filename,
          stats: result.stats,
        };
      });
    } catch (err) {
      setTestError(err instanceof Error ? err.message : 'Gagal menjalankan simulasi kompresi.');
    } finally {
      setTestingImage(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-display font-bold tracking-tight text-slate-900 dark:text-white">
            Manajemen Cache &amp; Kompresi Gambar Otomatis
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Bersihkan cache API server, cache SQL, serta penyimpanan browser secara terpusat dan atur optimasi gambar otomatis sebelum upload.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void loadStats()}
            disabled={loadingStats}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#111E21] text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors"
          >
            <RefreshCw className={`w-4 h-4 ${loadingStats ? 'animate-spin' : ''}`} />
            <span>Refresh Statistik</span>
          </button>
          <button
            type="button"
            onClick={() => void handleClearCaches(['all'])}
            disabled={clearing}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold transition-colors disabled:opacity-60"
          >
            <Trash2 className="w-4 h-4" />
            <span>{clearing ? 'Membersihkan...' : 'Bersihkan Semua Cache'}</span>
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-[#111E21] border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Cache Epoch Global
            </span>
            <Zap className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="text-2xl font-display font-bold text-slate-900 dark:text-white mt-2 tabular-nums">
            #{serverStats?.cacheEpoch ?? cacheEpoch}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 truncate">
            {serverStats?.lastClearedAt
              ? `Terakhir: ${new Date(serverStats.lastClearedAt).toLocaleTimeString([], {
                  hour: '2-digit',
                  minute: '2-digit',
                })} (${serverStats.lastClearedBy ?? 'System'})`
              : 'Belum ada pembersihan manual'}
          </p>
        </div>

        <div className="bg-white dark:bg-[#111E21] border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Cache Memori Server
            </span>
            <Database className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="text-2xl font-display font-bold text-slate-900 dark:text-white mt-2 tabular-nums">
            {serverStats?.totalEntries ?? 0} entri
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
            Estimasi {formatBytes(serverStats?.totalEstimatedBytes ?? 0)} di RAM
          </p>
        </div>

        <div className="bg-white dark:bg-[#111E21] border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Cache Browser &amp; Storage
            </span>
            <Layers className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="text-2xl font-display font-bold text-slate-900 dark:text-white mt-2 tabular-nums">
            {browserStats.cacheBuckets.length} bucket · {browserStats.appStorageKeys} key
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
            Estimasi {formatBytes(browserStats.estimatedStorageBytes)} (auth terjaga)
          </p>
        </div>

        <div className="bg-white dark:bg-[#111E21] border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Media Terupload
            </span>
            <HardDrive className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="text-2xl font-display font-bold text-slate-900 dark:text-white mt-2 tabular-nums">
            {serverStats?.uploads.fileCount ?? 0} berkas
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
            Total {formatBytes(serverStats?.uploads.totalBytes ?? 0)} terkompresi
          </p>
        </div>
      </div>

      {/* Section 1: Clear Cache Management */}
      <section className="bg-white dark:bg-[#111E21] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
          <div>
            <h2 className="text-base font-display font-semibold text-slate-900 dark:text-white">
              Kontrol Pembersihan Cache Terarah
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Pilih lapisan cache yang ingin dihapus. Pembersihan server otomatis menyinkronkan tab lain melalui WebSocket.
            </p>
          </div>
          {!user && (
            <button
              type="button"
              onClick={() => setAuthModalOpen(true)}
              className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline self-start sm:self-center"
            >
              Masuk Admin untuk Clear Cache Server →
            </button>
          )}
        </div>

        {cacheNotice && (
          <div
            className={`px-4 py-3 rounded-lg border text-xs flex items-start gap-2.5 ${
              cacheNotice.type === 'ok'
                ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200'
                : 'bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200'
            }`}
          >
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{cacheNotice.text}</span>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {SCOPE_OPTIONS.map((opt) => {
            const checked = selectedScopes.includes(opt.id);
            return (
              <label
                key={opt.id}
                className={`flex items-start gap-3 p-3.5 rounded-lg border cursor-pointer transition-colors ${
                  checked
                    ? 'border-emerald-500/60 bg-emerald-50/40 dark:bg-emerald-950/20'
                    : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40'
                }`}
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => toggleScope(opt.id)}
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                />
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {opt.label}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {opt.desc}
                  </p>
                </div>
              </label>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Kunci autentikasi Firebase (<code className="font-mono">firebase:*</code>) dan preferensi kompresi Anda dikecualikan agar sesi tidak terputus.
          </p>
          <button
            type="button"
            disabled={clearing || selectedScopes.length === 0}
            onClick={() => void handleClearCaches(selectedScopes)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-emerald-600 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 text-sm font-semibold transition-colors disabled:opacity-50"
          >
            <Trash2 className="w-4 h-4" />
            <span>Bersihkan Cache Terpilih ({selectedScopes.length})</span>
          </button>
        </div>

        {/* Server Buckets Table */}
        <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-lg">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-slate-900/60 text-slate-600 dark:text-slate-300 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="px-4 py-2.5 font-semibold">Bucket Cache Server</th>
                <th className="px-4 py-2.5 font-semibold text-right">Entri Aktif</th>
                <th className="px-4 py-2.5 font-semibold text-right">Cache Hit</th>
                <th className="px-4 py-2.5 font-semibold text-right">Cache Miss</th>
                <th className="px-4 py-2.5 font-semibold text-right">Estimasi Memori</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {(serverStats?.buckets ?? []).map((b) => {
                const meta = BUCKET_LABELS[b.bucket] ?? { label: b.bucket, desc: '' };
                return (
                  <tr key={b.bucket} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900 dark:text-slate-100">{meta.label}</p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">{meta.desc}</p>
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-800 dark:text-slate-200">
                      {b.entries}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                      {b.hits}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-600 dark:text-slate-400">
                      {b.misses}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-800 dark:text-slate-200">
                      {formatBytes(b.estimatedBytes)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Section 2: Automatic Image Compression Settings + Live Tester */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <form
          onSubmit={handleSaveCompressionPrefs}
          className="lg:col-span-6 bg-white dark:bg-[#111E21] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-5"
        >
          <div className="flex items-start justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
            <div>
              <h2 className="text-base font-display font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <Sliders className="w-4 h-4 text-emerald-600" />
                <span>Pengaturan Kompresi Gambar Otomatis</span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Berlaku otomatis di Editor Artikel, Halaman Statis, Pengaturan Logo/Ikon, dan Galeri Media.
              </p>
            </div>
          </div>

          <label className="flex items-center justify-between gap-3 p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 cursor-pointer">
            <div>
              <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Aktifkan Kompresi Otomatis Saat Upload
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Resize proporsional &amp; konversi WebP/JPEG di browser sebelum dikirim ke server.
              </p>
            </div>
            <input
              type="checkbox"
              checked={compressionPrefs.enabled}
              onChange={(e) =>
                setCompressionPrefs((p) => ({ ...p, enabled: e.target.checked }))
              }
              className="h-5 w-5 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
            />
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="comp-max-dim"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Resolusi Maksimal (px)
              </label>
              <select
                id="comp-max-dim"
                value={compressionPrefs.maxWidth}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  setCompressionPrefs((p) => ({ ...p, maxWidth: v, maxHeight: v }));
                }}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
              >
                <option value={1200}>1200 × 1200 px (Ringan)</option>
                <option value={1600}>1600 × 1600 px (Standar)</option>
                <option value={1920}>1920 × 1920 px (Full HD)</option>
                <option value={2560}>2560 × 2560 px (Tajam 2K)</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="comp-format"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Format Output Kompresi
              </label>
              <select
                id="comp-format"
                value={compressionPrefs.outputFormat}
                onChange={(e) =>
                  setCompressionPrefs((p) => ({
                    ...p,
                    outputFormat: e.target.value as ImageOutputFormat,
                  }))
                }
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
              >
                <option value="image/webp">WebP (Ukuran Paling Hemat)</option>
                <option value="image/jpeg">JPEG (Kompatibilitas Luas)</option>
                <option value="original">Pertahankan Format Asli</option>
              </select>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label
                htmlFor="comp-quality"
                className="text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Kualitas Kompresi ({Math.round(compressionPrefs.quality * 100)}%)
              </label>
              <div className="flex items-center gap-1.5">
                {[0.72, 0.82, 0.9].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setCompressionPrefs((p) => ({ ...p, quality: preset }))}
                    className={`px-2 py-0.5 text-[11px] font-medium rounded border ${
                      Math.abs(compressionPrefs.quality - preset) < 0.01
                        ? 'border-emerald-600 bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {Math.round(preset * 100)}%
                  </button>
                ))}
              </div>
            </div>
            <input
              id="comp-quality"
              type="range"
              min={0.5}
              max={0.95}
              step={0.01}
              value={compressionPrefs.quality}
              onChange={(e) =>
                setCompressionPrefs((p) => ({ ...p, quality: Number(e.target.value) }))
              }
              className="w-full accent-emerald-600"
            />
          </div>

          <div>
            <label
              htmlFor="comp-min-bytes"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
            >
              Lewati Kompresi Jika Ukuran Sudah Kecil
            </label>
            <select
              id="comp-min-bytes"
              value={compressionPrefs.minBytesToCompress}
              onChange={(e) =>
                setCompressionPrefs((p) => ({
                  ...p,
                  minBytesToCompress: Number(e.target.value),
                }))
              }
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
            >
              <option value={0}>Selalu Kompres Semua Gambar</option>
              <option value={15 * 1024}>Lewati &lt; 15 KB (Standar)</option>
              <option value={25 * 1024}>Lewati &lt; 25 KB</option>
              <option value={50 * 1024}>Lewati &lt; 50 KB</option>
              <option value={100 * 1024}>Lewati &lt; 100 KB</option>
            </select>
          </div>

          {prefsNotice && (
            <p className="text-xs px-3 py-2 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200">
              {prefsNotice}
            </p>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
            <button
              type="button"
              onClick={handleResetCompressionPrefs}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/60"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Default</span>
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold transition-colors"
            >
              <Save className="w-4 h-4" />
              <span>Simpan Pengaturan Kompresi</span>
            </button>
          </div>
        </form>

        {/* Live Compression Tester */}
        <section className="lg:col-span-6 bg-white dark:bg-[#111E21] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
          <div className="border-b border-slate-200 dark:border-slate-800 pb-4">
            <h2 className="text-base font-display font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-emerald-600" />
              <span>Uji Kompresi Gambar Lokal</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Simulasikan hasil kompresi dan penghematan bandwidth secara langsung di browser tanpa mengirim file ke server.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <label className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-900 dark:bg-emerald-600 hover:opacity-90 text-white text-xs font-semibold cursor-pointer">
              <Upload className="w-3.5 h-3.5" />
              <span>{testingImage ? 'Memproses...' : 'Pilih File Gambar'}</span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void runCompressionTest(f);
                  e.target.value = '';
                }}
              />
            </label>

            <button
              type="button"
              disabled={testingImage}
              onClick={async () => {
                setTestingImage(true);
                setTestError('');
                try {
                  const sample = await buildSampleTestImageFile();
                  await runCompressionTest(sample);
                } catch (err) {
                  setTestError(err instanceof Error ? err.message : 'Gagal membuat gambar uji.');
                  setTestingImage(false);
                }
              }}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/60"
            >
              <ImageIcon className="w-3.5 h-3.5 text-emerald-600" />
              <span>Uji Dengan Sampel 2000×1333</span>
            </button>
          </div>

          {testError && (
            <p className="text-xs px-3 py-2 rounded-lg bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-300">
              {testError}
            </p>
          )}

          {testPreview ? (
            <div className="space-y-4">
              <div className="grid grid-cols-3 gap-2.5 text-center">
                <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800">
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">Ukuran Awal</p>
                  <p className="text-sm font-bold text-slate-900 dark:text-white tabular-nums mt-0.5">
                    {formatBytes(testPreview.stats.originalBytes)}
                  </p>
                </div>
                <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800">
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">Hasil Kompresi</p>
                  <p className="text-sm font-bold text-emerald-700 dark:text-emerald-400 tabular-nums mt-0.5">
                    {formatBytes(testPreview.stats.compressedBytes)}
                  </p>
                </div>
                <div className="p-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800">
                  <p className="text-[11px] text-emerald-700 dark:text-emerald-300">Penghematan</p>
                  <p className="text-sm font-bold text-emerald-700 dark:text-emerald-300 tabular-nums mt-0.5">
                    {testPreview.stats.savedPercent}%
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <div className="aspect-video rounded-lg overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900">
                    <img
                      src={testPreview.originalUrl}
                      alt="Pratinjau gambar asli"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    Asli: {testPreview.stats.originalWidth || '?'}×{testPreview.stats.originalHeight || '?'} ·{' '}
                    {testPreview.stats.originalMimeType}
                  </p>
                </div>

                <div className="space-y-1.5">
                  <div className="aspect-video rounded-lg overflow-hidden border border-emerald-500/40 bg-slate-100 dark:bg-slate-900">
                    <img
                      src={testPreview.compressedUrl}
                      alt="Pratinjau hasil kompresi"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <p className="text-[11px] text-emerald-700 dark:text-emerald-400 truncate">
                    Output: {testPreview.stats.width || '?'}×{testPreview.stats.height || '?'} ·{' '}
                    {testPreview.stats.outputMimeType}
                  </p>
                </div>
              </div>
            </div>
          ) : (
            <div className="rounded-lg border border-dashed border-slate-300 dark:border-slate-700 p-8 text-center">
              <ImageIcon className="w-8 h-8 text-slate-400 mx-auto mb-2" />
              <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
                Pilih gambar dari perangkat atau klik tombol Sampel 2000×1333 untuk melihat hasil kompresi otomatis.
              </p>
              <p className="text-[11px] text-slate-400 mt-1">
                Mendukung JPEG, PNG, dan WebP; file GIF animasi otomatis dipertahankan agar tidak rusak.
              </p>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
