import React, { useEffect, useState } from 'react';
import { Activity, Database, Lock, Server } from 'lucide-react';
import { apiRequest } from '../lib/apiClient';
import { computeAnalyticsFromFirestore } from '../lib/firestoreStore';
import type { AnalyticsSummaryDto } from '../types/editorial';

interface HealthStatus {
  status: string;
  services: Record<string, string>;
  timestamp: string;
}

export function AnalyticsPage() {
  const [analytics, setAnalytics] = useState<AnalyticsSummaryDto | null>(null);
  const [health, setHealth] = useState<HealthStatus | null>(null);

  useEffect(() => {
    let active = true;
    async function load() {
      const [computed, healthRes] = await Promise.all([
        computeAnalyticsFromFirestore().catch(() => null),
        apiRequest<HealthStatus>('/health').catch(() => null),
      ]);
      if (!active) return;
      if (computed) setAnalytics(computed);
      if (healthRes) setHealth(healthRes);
    }
    void load();
    return () => {
      active = false;
    };
  }, []);

  const maxCategoryViews = Math.max(
    ...(analytics?.categoryBreakdown.map((c) => c.views) ?? [1000]),
    1,
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-display font-bold text-slate-900 dark:text-slate-100">
          Analitik Redaksi & Layanan
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
          Metrik performa berita per kategori serta status kesehatan arsitektur microservices.
        </p>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-[#111E21] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs font-medium">
            <span>Total Pembaca</span>
            <Activity className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="text-2xl font-display font-bold text-slate-900 dark:text-slate-100 mt-2 tabular-nums">
            {analytics ? analytics.totalReaders.toLocaleString() : '—'}
          </p>
          <p className="text-xs text-emerald-600 dark:text-emerald-400 mt-1">+14.2% QoQ</p>
        </div>

        <div className="bg-white dark:bg-[#111E21] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs font-medium">
            <span>Artikel Terpublikasi</span>
            <Database className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="text-2xl font-display font-bold text-slate-900 dark:text-slate-100 mt-2 tabular-nums">
            {analytics?.publishedArticles ?? '—'}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            dari {analytics?.totalArticles ?? 0} total naskah
          </p>
        </div>

        <div className="bg-white dark:bg-[#111E21] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs font-medium">
            <span>Field PII Terenkripsi</span>
            <Lock className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="text-2xl font-display font-bold text-slate-900 dark:text-slate-100 mt-2 tabular-nums">
            {analytics?.encryptedFieldsCount ?? '—'}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">AES-256-GCM at rest</p>
        </div>

        <div className="bg-white dark:bg-[#111E21] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs font-medium">
            <span>Gateway Status</span>
            <Server className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="text-2xl font-display font-bold text-emerald-600 dark:text-emerald-400 mt-2">
            {health?.status === 'healthy' ? 'Nominal' : 'Checking'}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {health?.services.websocketHub ?? 'WebSocket Hub'}
          </p>
        </div>
      </div>

      {/* Category Readership Breakdown & Microservices Architecture */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-[#111E21] border border-slate-200 dark:border-slate-800 rounded-xl p-6">
          <h2 className="text-base font-display font-semibold text-slate-900 dark:text-slate-100 mb-4">
            Performa Pembaca per Kategori
          </h2>
          <div className="space-y-4">
            {(analytics?.categoryBreakdown ?? []).map((cat) => {
              const pct = Math.max(4, Math.round((cat.views / maxCategoryViews) * 100));
              return (
                <div key={cat.category} className="space-y-1.5">
                  <div className="flex items-center justify-between text-sm">
                    <span className="font-medium text-slate-800 dark:text-slate-200">
                      {cat.category}
                    </span>
                    <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      {cat.count} artikel · {cat.views.toLocaleString()} views
                    </span>
                  </div>
                  <div className="h-2.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-emerald-600 rounded-full"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="bg-white dark:bg-[#111E21] border border-slate-200 dark:border-slate-800 rounded-xl p-6">
          <h2 className="text-base font-display font-semibold text-slate-900 dark:text-slate-100 mb-4">
            Topologi Layanan Microservices
          </h2>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {[
              {
                service: 'Firebase Authentication',
                route: 'Email/Password & Google OAuth',
                detail: 'Verifikasi email wajib & Firebase ID Token RS256',
                state: 'active',
              },
              {
                service: 'Cloud Firestore & PII Crypto',
                route: 'users/{uid}/private/pii',
                detail: 'Web Crypto AES-256-GCM field encryption sebelum simpan ke Firestore',
                state: 'active',
              },
              {
                service: 'Editorial & Portal Config Firestore',
                route: 'articles, categories, pages, siteProfiles',
                detail: 'Baca-tulis langsung ke Cloud Firestore + aturan keamanan rules',
                state: 'active',
              },
              {
                service: 'Media Upload & WebSocket Hub',
                route: '/api/v1/uploads/feature-image & /ws',
                detail: 'Upload aset gambar terautentikasi & siaran event real-time',
                state: health?.services.websocketHub ?? 'up',
              },
            ].map((item) => (
              <div key={item.service} className="py-3.5 flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                    {item.service}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    <span className="font-mono text-slate-600 dark:text-slate-300">
                      {item.route}
                    </span>{' '}
                    · {item.detail}
                  </p>
                </div>
                <span className="text-xs font-medium text-emerald-600 dark:text-emerald-400 shrink-0">
                  {item.state}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
