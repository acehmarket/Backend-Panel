import React, { useEffect, useState } from 'react';
import { BookOpen, Lock, Mail, Settings } from 'lucide-react';
import { AuthGateCard } from '../components/AuthGateCard';
import { useAuth } from '../context/AuthContext';
import { fetchArticlesFromFirestore } from '../lib/firestoreStore';
import type { ArticleDto, RoutePath } from '../types/editorial';

interface ProfilePageProps {
  onNavigate: (path: RoutePath) => void;
}

export function ProfilePage({ onNavigate }: ProfilePageProps) {
  const { user, firebaseUser, notifications } = useAuth();
  const [articles, setArticles] = useState<ArticleDto[]>([]);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const list = await fetchArticlesFromFirestore();
        if (active) setArticles(list);
      } catch {
        // Non-fatal
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, []);

  if (!firebaseUser || !user) {
    return (
      <div className="py-6">
        <AuthGateCard
          title="Profil Jurnalis & Editor"
          subtitle="Masuk dengan Firebase Auth untuk melihat profil lengkap, artikel Anda, dan status enkripsi akun di Firestore."
        />
      </div>
    );
  }

  const myArticles = articles.filter((a) => a.authorId === user.id);

  return (
    <div className="space-y-6">
      <div className="bg-white dark:bg-[#111E21] border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          {user.avatarUrl ? (
            <img
              src={user.avatarUrl}
              alt={user.name}
              referrerPolicy="no-referrer"
              className="w-16 h-16 rounded-full object-cover border border-slate-200 dark:border-slate-700"
            />
          ) : (
            <span className="w-16 h-16 rounded-full bg-emerald-600 text-white font-display font-bold text-xl flex items-center justify-center shrink-0">
              {user.name.slice(0, 2).toUpperCase()}
            </span>
          )}
          <div>
            <h1 className="text-xl font-display font-bold text-slate-900 dark:text-slate-100">
              {user.name}
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {user.roleName} · {user.department}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 flex flex-wrap items-center gap-3">
              <span className="inline-flex items-center gap-1">
                <Mail className="w-3.5 h-3.5" />
                <span>{user.email}</span>
              </span>
              <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                <Lock className="w-3.5 h-3.5" />
                <span>Firestore + PII AES-256-GCM</span>
              </span>
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('/settings/profile')}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
        >
          <Settings className="w-3.5 h-3.5" />
          <span>Edit Profil</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="bg-white dark:bg-[#111E21] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
          <h2 className="text-base font-display font-semibold text-slate-900 dark:text-slate-100">
            Tentang & Metadata Terenkripsi
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            {user.bio || 'Belum ada biografi editorial.'}
          </p>
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2 text-xs font-mono">
            <div className="flex justify-between">
              <span className="text-slate-500">Telepon (Masked)</span>
              <span className="text-slate-800 dark:text-slate-200">{user.maskedPhone}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">ID Pers (Masked)</span>
              <span className="text-slate-800 dark:text-slate-200">{user.maskedNationalId}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Alamat (Masked)</span>
              <span className="text-slate-800 dark:text-slate-200">{user.maskedAddress}</span>
            </div>
          </div>
        </div>

        <div className="lg:col-span-2 bg-white dark:bg-[#111E21] border border-slate-200 dark:border-slate-800 rounded-xl p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-display font-semibold text-slate-900 dark:text-slate-100">
              Publikasi & Aktivitas Redaksi
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('/apps/editor')}
              className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600 hover:text-emerald-700"
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>Buka Editor</span>
            </button>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {myArticles.length > 0 ? (
              myArticles.map((art) => (
                <div key={art.id} className="py-3 flex items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                      {art.title}
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {art.category} · {art.status} · {art.views.toLocaleString()} views
                    </p>
                  </div>
                  <span className="text-xs text-slate-400 tabular-nums shrink-0">
                    {new Date(art.updatedAt).toLocaleDateString()}
                  </span>
                </div>
              ))
            ) : (
              notifications.slice(0, 4).map((n) => (
                <div key={n.id} className="py-3 flex items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                      {n.title}
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5">{n.message}</p>
                  </div>
                  <span className="text-xs text-slate-400 tabular-nums shrink-0">
                    {new Date(n.createdAt).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
