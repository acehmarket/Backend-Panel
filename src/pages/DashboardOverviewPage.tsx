import React, { useEffect, useState } from 'react';
import { ArrowRight, Globe, Lock, TrendingUp, Users } from 'lucide-react';
import { AdSlotRenderer } from '../components/AdSlotRenderer';
import { useAuth } from '../context/AuthContext';
import { computeAnalyticsFromFirestore } from '../lib/firestoreStore';
import type { AnalyticsSummaryDto, RoutePath } from '../types/editorial';

interface DashboardOverviewPageProps {
  onNavigate: (path: RoutePath) => void;
}

export function DashboardOverviewPage({ onNavigate }: DashboardOverviewPageProps) {
  const { user, firebaseUser, notifications, articleRevision, headerSettings, activeAdSlots, setAuthModalOpen } = useAuth();
  const [analytics, setAnalytics] = useState<AnalyticsSummaryDto | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const computed = await computeAnalyticsFromFirestore();
        if (active) setAnalytics(computed);
      } catch (err) {
        console.error('Failed to compute Firestore dashboard analytics:', err);
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [articleRevision, firebaseUser]);

  const maxWeekly = Math.max(
    ...(analytics?.weeklyTraffic.map((d) => d.views) ?? [10000]),
    1,
  );
  const maxGrowth = Math.max(
    ...(analytics?.readerGrowth.map((g) => g.readers) ?? [50000]),
    1,
  );

  const ringRadius = 52;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const targetPct = analytics?.monthlyTargetPercent ?? 72;
  const ringOffset = ringCircumference - (targetPct / 100) * ringCircumference;

  return (
    <div className="space-y-6">
      {/* Dark Emerald Hero Welcome Banner (Haze Style) */}
      <section className="relative overflow-hidden rounded-xl bg-gradient-to-r from-[#0D2A26] via-[#133831] to-[#17463D] text-white p-6 lg:p-7">
        <svg
          className="absolute inset-0 w-full h-full opacity-15 pointer-events-none"
          viewBox="0 0 1200 200"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <path
            d="M0,120 C240,180 420,40 720,110 C960,165 1100,70 1200,90 L1200,200 L0,200 Z"
            fill="#10B981"
          />
        </svg>
        <div className="relative flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-display font-bold tracking-tight text-white">
              Selamat datang{user ? `, ${user.name}` : ' di Haze Editorial'}
            </h1>
            <p className="text-sm text-emerald-100/85 mt-1">
              {analytics
                ? `${analytics.publishedArticles} artikel terbit · ${analytics.activeUsers} jurnalis aktif · ${analytics.encryptedFieldsCount} field PII terenkripsi AES-256-GCM`
                : 'Memuat ringkasan redaksi dan metrik microservices...'}
            </p>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            {!user && (
              <button
                type="button"
                onClick={() => setAuthModalOpen(true)}
                className="px-4 py-2 text-xs font-medium rounded-lg bg-emerald-500 text-white hover:bg-emerald-400 transition-colors whitespace-nowrap"
              >
                Masuk / Daftar
              </button>
            )}
            <button
              type="button"
              onClick={() => onNavigate('/dashboard/analytics')}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg bg-white/15 hover:bg-white/25 text-white border border-white/15 transition-colors whitespace-nowrap"
            >
              <span>View Analytics</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </section>

      {/* Primary Row: Total Readership Area Chart + Monthly Editorial Target Ring */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white dark:bg-[#111E21] border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex flex-col justify-between">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-sm font-medium text-slate-500 dark:text-slate-400">
                Total Pembaca Bulanan
              </p>
              <p className="text-3xl font-display font-bold text-slate-900 dark:text-slate-100 mt-1 tabular-nums">
                {loading ? '—' : analytics?.totalReaders.toLocaleString()}
              </p>
              <p className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-600 dark:text-emerald-400 mt-1">
                <TrendingUp className="w-3.5 h-3.5" />
                <span>+12.5% dibanding bulan lalu</span>
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('/apps/editor')}
              className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
            >
              Tulis Artikel
            </button>
          </div>

          <div className="mt-6 h-40">
            <svg viewBox="0 0 600 140" className="w-full h-full" preserveAspectRatio="none">
              <defs>
                <linearGradient id="readershipGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#059669" stopOpacity="0.22" />
                  <stop offset="100%" stopColor="#059669" stopOpacity="0.01" />
                </linearGradient>
              </defs>
              <path
                d="M0,105 C80,95 140,85 210,78 C290,70 360,92 430,68 C500,45 550,52 600,38 L600,140 L0,140 Z"
                fill="url(#readershipGrad)"
              />
              <path
                d="M0,105 C80,95 140,85 210,78 C290,70 360,92 430,68 C500,45 550,52 600,38"
                fill="none"
                stroke="#059669"
                strokeWidth="2.5"
              />
            </svg>
          </div>
        </div>

        <div className="bg-white dark:bg-[#111E21] border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex flex-col items-center justify-center text-center">
          <div className="relative w-32 h-32 flex items-center justify-center">
            <svg className="w-32 h-32 -rotate-90" viewBox="0 0 128 128">
              <circle
                cx="64"
                cy="64"
                r={ringRadius}
                fill="none"
                stroke="currentColor"
                strokeWidth="10"
                className="text-slate-100 dark:text-slate-800"
              />
              <circle
                cx="64"
                cy="64"
                r={ringRadius}
                fill="none"
                stroke="#059669"
                strokeWidth="10"
                strokeLinecap="round"
                strokeDasharray={ringCircumference}
                strokeDashoffset={ringOffset}
              />
            </svg>
            <span className="absolute text-2xl font-display font-bold text-slate-900 dark:text-slate-100 tabular-nums">
              {targetPct}%
            </span>
          </div>
          <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 mt-4">
            Target Publikasi Bulanan
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
            {analytics ? `${analytics.publishedArticles} terbit dari target editorial` : 'Memuat...'}
          </p>
        </div>
      </div>

      {/* Second Row: Weekly Traffic Bars, Subscriber Growth, Editorial Conversion Funnel */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Weekly Articles & Views */}
        <div className="bg-white dark:bg-[#111E21] border border-slate-200 dark:border-slate-800 rounded-xl p-6">
          <div className="flex items-center justify-between">
            <p className="text-sm font-medium text-slate-500 dark:text-slate-400">
              Artikel & Trafik Mingguan
            </p>
            <span className="text-xs font-medium text-emerald-600 dark:text-emerald-400 tabular-nums">
              +8.2%
            </span>
          </div>
          <p className="text-2xl font-display font-bold text-slate-900 dark:text-slate-100 mt-1 tabular-nums">
            {analytics?.totalArticles ?? 0}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {analytics?.publishedArticles ?? 0} terbit · {analytics?.reviewArticles ?? 0} review ·{' '}
            {analytics?.draftArticles ?? 0} draf
          </p>

          <div className="mt-6 flex items-end justify-between gap-2 h-32">
            {(analytics?.weeklyTraffic ?? []).map((item) => {
              const heightPct = Math.max(18, Math.round((item.views / maxWeekly) * 100));
              return (
                <div key={item.day} className="flex-1 flex flex-col items-center gap-1.5 h-full justify-end">
                  <div
                    className="w-full bg-emerald-600 rounded-t-md transition-all"
                    style={{ height: `${heightPct}%` }}
                    title={`${item.day}: ${item.views.toLocaleString()} views`}
                  />
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">{item.day}</span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Active Contributors & Encrypted Users */}
        <div className="bg-white dark:bg-[#111E21] border border-slate-200 dark:border-slate-800 rounded-xl p-6">
          <div className="flex items-center justify-between">
            <p className="text-sm font-medium text-slate-500 dark:text-slate-400">
              Pengguna & Enkripsi PII
            </p>
            <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600 dark:text-emerald-400">
              <Lock className="w-3 h-3" />
              <span>AES-256</span>
            </span>
          </div>
          <p className="text-2xl font-display font-bold text-slate-900 dark:text-slate-100 mt-1 tabular-nums">
            {analytics?.totalUsers ?? 0}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {analytics?.activeUsers ?? 0} aktif · {analytics?.encryptedFieldsCount ?? 0} kolom PII terenkripsi
          </p>

          <div className="mt-6 space-y-2.5">
            {(analytics?.readerGrowth ?? []).slice(-4).map((pt) => {
              const widthPct = Math.round((pt.readers / maxGrowth) * 100);
              return (
                <div key={pt.month} className="flex items-center gap-3">
                  <span className="w-8 text-xs text-slate-500 dark:text-slate-400">{pt.month}</span>
                  <div className="flex-1 h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-emerald-600 rounded-full"
                      style={{ width: `${widthPct}%` }}
                    />
                  </div>
                  <span className="text-xs font-mono text-slate-700 dark:text-slate-300 tabular-nums">
                    {(pt.readers / 1000).toFixed(1)}k
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Editorial Conversion Funnel */}
        <div className="bg-white dark:bg-[#111E21] border border-slate-200 dark:border-slate-800 rounded-xl p-6">
          <div className="flex items-center justify-between">
            <p className="text-sm font-medium text-slate-500 dark:text-slate-400">
              Corong Konversi Pembaca
            </p>
            <span className="text-xs text-slate-400">Bulan ini</span>
          </div>
          <p className="text-2xl font-display font-bold text-slate-900 dark:text-slate-100 mt-1 tabular-nums">
            8.92%
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Rasio pengunjung ke pelanggan terdaftar
          </p>

          <div className="mt-5 space-y-3">
            {(analytics?.funnel ?? []).map((step, idx) => {
              const barColors = [
                'bg-emerald-600',
                'bg-teal-600',
                'bg-sky-600',
                'bg-indigo-600',
              ];
              return (
                <div key={step.stage} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-700 dark:text-slate-300">{step.stage}</span>
                    <span className="font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                      {step.count.toLocaleString()}
                    </span>
                  </div>
                  <div className="h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full ${barColors[idx % barColors.length]}`}
                      style={{ width: `${step.pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Third Row: Top Articles & Real-time WebSocket Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-[#111E21] border border-slate-200 dark:border-slate-800 rounded-xl p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-display font-semibold text-slate-900 dark:text-slate-100">
              Artikel Terpopuler
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('/apps/editor')}
              className="text-xs font-medium text-emerald-600 hover:text-emerald-700"
            >
              Kelola di Editor
            </button>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {(analytics?.topArticles ?? []).map((art) => (
              <div key={art.id} className="py-3 flex items-center justify-between gap-4">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="text-xs font-mono font-semibold text-slate-400 w-5 shrink-0 tabular-nums">
                    #{art.rank}
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                      {art.title}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {art.category} · {art.authorName} · {art.status}
                    </p>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                    {art.views.toLocaleString()}
                  </p>
                  <p className="text-[11px] text-slate-400">pembaca</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white dark:bg-[#111E21] border border-slate-200 dark:border-slate-800 rounded-xl p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-display font-semibold text-slate-900 dark:text-slate-100">
              Aktivitas Langsung (WebSocket)
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('/users')}
              className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600 hover:text-emerald-700"
            >
              <Users className="w-3.5 h-3.5" />
              <span>Direktori Pengguna</span>
            </button>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {notifications.slice(0, 6).map((n) => (
              <div key={n.id} className="py-3 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                    {n.title}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-1">
                    {n.message}
                  </p>
                </div>
                <span className="text-xs text-slate-400 tabular-nums shrink-0">
                  {new Date(n.createdAt).toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Fourth Row: Frontend Header SEO Connection & Active Ad Slots */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="bg-white dark:bg-[#111E21] border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex flex-col justify-between gap-4">
          <div>
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-display font-semibold text-slate-900 dark:text-slate-100">
                Koneksi Header Frontend
              </h2>
              <Globe className="w-4 h-4 text-emerald-600" />
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Otomatis menyinkronkan kode verifikasi & tracking dari backend ke &lt;head&gt;.
            </p>

            <div className="mt-4 divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              <div className="py-2 flex items-center justify-between">
                <span className="text-slate-500 dark:text-slate-400">Google Search Console</span>
                <span className="font-mono text-slate-800 dark:text-slate-200">
                  {headerSettings?.gscVerificationToken ? 'Terhubung' : 'Belum diisi'}
                </span>
              </div>
              <div className="py-2 flex items-center justify-between">
                <span className="text-slate-500 dark:text-slate-400">Google Analytics (GA4)</span>
                <span className="font-mono text-slate-800 dark:text-slate-200">
                  {headerSettings?.gaMeasurementId || 'Belum diisi'}
                </span>
              </div>
              <div className="py-2 flex items-center justify-between">
                <span className="text-slate-500 dark:text-slate-400">Google AdSense</span>
                <span className="font-mono text-slate-800 dark:text-slate-200">
                  {headerSettings?.adsenseClientId || 'Belum diisi'}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 pt-2">
            <button
              type="button"
              onClick={() => onNavigate('/settings/header')}
              className="flex-1 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              Atur Header SEO
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/apps/ads')}
              className="flex-1 px-3 py-2 text-xs font-medium rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 whitespace-nowrap"
            >
              Kelola AdSense
            </button>
          </div>
        </div>

        <div className="lg:col-span-2 bg-white dark:bg-[#111E21] border border-slate-200 dark:border-slate-800 rounded-xl p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-display font-semibold text-slate-900 dark:text-slate-100">
                Slot Iklan Aktif Frontend ({activeAdSlots.length})
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Iklan AdSense ukuran & gambar displai manual yang aktif di halaman publik.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('/apps/ads')}
              className="text-xs font-medium text-emerald-600 hover:text-emerald-700 whitespace-nowrap"
            >
              Tambah / Edit Iklan
            </button>
          </div>
          {activeAdSlots.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {activeAdSlots.slice(0, 2).map((slot) => (
                <AdSlotRenderer key={slot.id} slot={slot} compactPreview />
              ))}
            </div>
          ) : (
            <p className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
              Belum ada slot iklan aktif. Tambahkan unit HTML AdSense atau Display Image melalui menu AdSense & Ads.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
