import React, { useCallback, useEffect, useState } from 'react';
import { Eye, FileText, Globe, Plus, Send, Trash2 } from 'lucide-react';
import { SafeArticleBody } from '../components/SafeArticleBody';
import { WysiwygEditor } from '../components/WysiwygEditor';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/apiClient';
import { compressImageBeforeUpload } from '../lib/imageCompressor';
import { formatBytes } from '../lib/imageCompressionUtils';
import {
  addGalleryItemToFirestore,
  deleteStaticPageFromFirestore,
  fetchStaticPagesFromFirestore,
  pushNotificationToFirestore,
  saveStaticPageToFirestore,
} from '../lib/firestoreStore';
import type { StaticPageDto } from '../types/editorial';

function formatPageSlug(raw: string): string {
  return raw
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 100);
}

const TEMPLATE_LABELS: Record<StaticPageDto['template'], string> = {
  standard: 'Halaman Standar',
  editorial_info: 'Info Redaksi',
  legal: 'Kebijakan & Legal',
};

export function StaticPagesPage() {
  const {
    firebaseUser,
    hasPermission,
    setAuthModalOpen,
    getAuthBearerToken,
    articleRevision,
  } = useAuth();

  const [pages, setPages] = useState<StaticPageDto[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editorKey, setEditorKey] = useState<string>('page-new-0');
  const [previewMode, setPreviewMode] = useState(false);

  const [title, setTitle] = useState('');
  const [slug, setSlug] = useState('');
  const [slugCustomized, setSlugCustomized] = useState(false);
  const [template, setTemplate] = useState<StaticPageDto['template']>('standard');
  const [metaDescription, setMetaDescription] = useState('');
  const [showInMenu, setShowInMenu] = useState(true);
  const [body, setBody] = useState('');

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadPages = useCallback(async () => {
    try {
      const list = await fetchStaticPagesFromFirestore();
      setPages(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat daftar halaman statis dari Firestore.');
    }
  }, []);

  useEffect(() => {
    void loadPages();
  }, [loadPages, articleRevision, firebaseUser]);

  function resetPageForm() {
    setEditingId(null);
    setEditorKey(`page-new-${Date.now()}`);
    setTitle('');
    setSlug('');
    setSlugCustomized(false);
    setTemplate('standard');
    setMetaDescription('');
    setShowInMenu(true);
    setBody('');
    setPreviewMode(false);
    setError('');
    setNotice('');
  }

  function loadPageIntoEditor(page: StaticPageDto) {
    setEditingId(page.id);
    setEditorKey(`${page.id}-${page.updatedAt}`);
    setTitle(page.title);
    setSlug(page.slug);
    setSlugCustomized(true);
    setTemplate(page.template);
    setMetaDescription(page.metaDescription);
    setShowInMenu(page.showInMenu);
    setBody(page.body);
    setPreviewMode(false);
    setError('');
    setNotice('');
  }

  function handleTitleChange(nextTitle: string) {
    setTitle(nextTitle);
    if (!slugCustomized) {
      setSlug(formatPageSlug(nextTitle));
    }
  }

  async function uploadInlineImage(file: File): Promise<string | null> {
    if (!firebaseUser) {
      setAuthModalOpen(true);
      setError('Masuk dengan Firebase Auth diperlukan untuk mengunggah gambar.');
      return null;
    }
    if (file.size > 10 * 1024 * 1024) {
      setError('Ukuran gambar sumber maksimal 10 MB.');
      return null;
    }
    const bearerToken = await getAuthBearerToken();
    if (!bearerToken) {
      setError('Token autentikasi tidak tersedia.');
      return null;
    }
    const compressed = await compressImageBeforeUpload(file);
    if (compressed.blob.size > 5 * 1024 * 1024) {
      setError('Ukuran gambar setelah kompresi maksimal 5 MB.');
      return null;
    }
    const res = await apiRequest<{ url: string }>('/uploads/feature-image', {
      method: 'POST',
      token: bearerToken,
      body: {
        filename: compressed.filename,
        mimeType: compressed.mimeType,
        dataBase64: compressed.dataBase64,
        compression: compressed.stats,
      },
    });
    if (firebaseUser.emailVerified) {
      await addGalleryItemToFirestore({
        title: compressed.filename.replace(/\.[^.]+$/, '') || 'Media Halaman Statis',
        category: 'Editorial',
        imageUrl: res.url,
      }).catch(() => undefined);
    }
    if (compressed.stats.wasCompressed) {
      setNotice(
        `Gambar halaman dikompres otomatis (${formatBytes(compressed.stats.originalBytes)} → ${formatBytes(compressed.stats.compressedBytes)}, hemat ${compressed.stats.savedPercent}%).`,
      );
    }
    return res.url;
  }

  async function savePage(targetStatus: 'draft' | 'published') {
    if (!firebaseUser) {
      setAuthModalOpen(true);
      return;
    }
    if (!firebaseUser.emailVerified) {
      setError('Verifikasi email Anda terlebih dahulu sebelum menyimpan halaman ke Firestore.');
      return;
    }
    setError('');
    setNotice('');
    setSaving(true);
    try {
      const cleanSlug = formatPageSlug(slug || title);
      const saved = await saveStaticPageToFirestore(editingId, {
        title,
        slug: cleanSlug,
        metaDescription,
        body,
        template,
        showInMenu,
        status: targetStatus,
      });

      if (editingId) {
        setPages((prev) => prev.map((p) => (p.id === saved.id ? saved : p)));
      } else {
        setPages((prev) => [saved, ...prev]);
        setEditingId(saved.id);
      }
      setSlug(saved.slug);
      setSlugCustomized(true);

      await pushNotificationToFirestore({
        type: 'article',
        title: saved.status === 'published' ? 'Halaman Statis Diterbitkan' : 'Draf Halaman Disimpan',
        message: `Halaman "/halaman/${saved.slug}" disimpan ke Cloud Firestore.`,
      });

      setNotice(
        saved.status === 'published'
          ? `Halaman statis "/halaman/${saved.slug}" berhasil diterbitkan ke Cloud Firestore.`
          : `Draf halaman "/halaman/${saved.slug}" disimpan di Cloud Firestore.`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan halaman statis ke Firestore.');
    } finally {
      setSaving(false);
    }
  }

  async function deletePage(id: string) {
    if (!firebaseUser) return;
    setError('');
    try {
      await deleteStaticPageFromFirestore(id);
      setPages((prev) => prev.filter((p) => p.id !== id));
      if (editingId === id) {
        resetPageForm();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghapus halaman statis dari Firestore.');
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-display font-bold text-slate-900 dark:text-slate-100">
            Halaman Statis (Pages CMS)
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Buat dan kelola halaman informasi tetap seperti Tentang Redaksi, Pedoman Media Siber, Kebijakan Privasi, dan Kontak di Cloud Firestore.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setPreviewMode((p) => !p)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <Eye className="w-3.5 h-3.5" />
            <span>{previewMode ? 'Mode Tulis' : 'Pratinjau'}</span>
          </button>
          <button
            type="button"
            onClick={resetPageForm}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-slate-900 dark:bg-slate-800 text-white hover:bg-slate-800 whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Halaman Baru</span>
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
        {/* Composer / Preview */}
        <div className="lg:col-span-2 bg-white dark:bg-[#111E21] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
          {previewMode ? (
            <article className="space-y-4">
              <div className="flex flex-wrap items-center gap-2 text-xs text-emerald-600 dark:text-emerald-400 font-medium">
                <span>{TEMPLATE_LABELS[template]}</span>
                <span>·</span>
                <span className="font-mono">/halaman/{slug || 'slug-halaman'}</span>
                {showInMenu && (
                  <>
                    <span>·</span>
                    <span>Tampil di Menu Utama</span>
                  </>
                )}
              </div>
              <h2 className="text-2xl font-display font-bold text-slate-900 dark:text-slate-100">
                {title || 'Judul Halaman Belum Diisi'}
              </h2>
              {metaDescription && (
                <p className="text-sm text-slate-600 dark:text-slate-300 font-medium">
                  {metaDescription}
                </p>
              )}
              <div className="pt-4 border-t border-slate-100 dark:border-slate-800">
                <SafeArticleBody html={body} />
              </div>
            </article>
          ) : (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="page-title" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Judul Halaman Statis
                  </label>
                  <input
                    id="page-title"
                    type="text"
                    value={title}
                    onChange={(e) => handleTitleChange(e.target.value)}
                    placeholder="Contoh: Kebijakan Privasi"
                    className="w-full px-3.5 py-2 text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>

                <div>
                  <label htmlFor="page-slug" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    URL Slug Halaman
                  </label>
                  <div className="flex items-center rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 overflow-hidden focus-within:ring-2 focus-within:ring-emerald-500">
                    <span className="px-2.5 py-2 text-xs font-mono text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-800 border-r border-slate-200 dark:border-slate-700 shrink-0">
                      /halaman/
                    </span>
                    <input
                      id="page-slug"
                      type="text"
                      value={slug}
                      onChange={(e) => {
                        setSlugCustomized(true);
                        setSlug(formatPageSlug(e.target.value));
                      }}
                      placeholder="kebijakan-privasi"
                      className="w-full px-3 py-2 text-sm font-mono bg-transparent text-slate-900 dark:text-slate-100 focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
                <div>
                  <label htmlFor="page-template" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Template Halaman
                  </label>
                  <select
                    id="page-template"
                    value={template}
                    onChange={(e) => setTemplate(e.target.value as StaticPageDto['template'])}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                  >
                    <option value="standard">Halaman Standar</option>
                    <option value="editorial_info">Info Redaksi</option>
                    <option value="legal">Kebijakan & Legal</option>
                  </select>
                </div>

                <label className="flex items-center gap-2.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/50 cursor-pointer">
                  <input
                    id="page-show-menu"
                    type="checkbox"
                    checked={showInMenu}
                    onChange={(e) => setShowInMenu(e.target.checked)}
                    className="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500"
                  />
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-200">
                    Tampilkan tautan di menu navigasi situs
                  </span>
                </label>
              </div>

              <div>
                <label htmlFor="page-meta" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Meta Deskripsi SEO
                </label>
                <input
                  id="page-meta"
                  type="text"
                  value={metaDescription}
                  onChange={(e) => setMetaDescription(e.target.value)}
                  placeholder="Ringkasan singkat halaman untuk mesin pencari Google..."
                  className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                />
              </div>

              <div>
                <span className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Isi Halaman Statis (Mendukung Tempel Tabel dari Table Builder)
                </span>
                <WysiwygEditor
                  editorKey={editorKey}
                  value={body}
                  onChange={setBody}
                  onUploadInlineImage={uploadInlineImage}
                  placeholder="Tulis profil redaksi, pedoman media siber, syarat layanan, atau tempel tabel struktur..."
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                <span className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                  Permalink: /halaman/{slug || 'slug-otomatis'}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void savePage('draft')}
                    className="px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                  >
                    Simpan Draf
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void savePage('published')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50 whitespace-nowrap"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>{saving ? 'Menyimpan...' : editingId ? 'Perbarui & Terbitkan' : 'Terbitkan Halaman'}</span>
                  </button>
                </div>
              </div>
            </>
          )}
        </div>

        {/* Pages Directory */}
        <div className="bg-white dark:bg-[#111E21] border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col">
          <h2 className="text-base font-display font-semibold text-slate-900 dark:text-slate-100 mb-3">
            Daftar Halaman Statis ({pages.length})
          </h2>
          <div className="divide-y divide-slate-100 dark:divide-slate-800 overflow-y-auto max-h-[680px]">
            {pages.map((page) => (
              <div key={page.id} className="py-3 flex items-start justify-between gap-2">
                <button
                  type="button"
                  onClick={() => loadPageIntoEditor(page)}
                  className="text-left min-w-0 flex-1 hover:text-emerald-600 transition-colors"
                >
                  <p className="text-sm font-medium text-slate-900 dark:text-slate-100 line-clamp-1">
                    {page.title}
                  </p>
                  <p className="text-xs font-mono text-emerald-600 dark:text-emerald-400 mt-0.5 truncate">
                    /halaman/{page.slug}
                  </p>
                  <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                    <span className="px-1.5 py-0.5 text-[10px] font-medium rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
                      {TEMPLATE_LABELS[page.template]}
                    </span>
                    <span
                      className={`px-1.5 py-0.5 text-[10px] font-medium rounded ${
                        page.status === 'published'
                          ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                          : 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300'
                      }`}
                    >
                      {page.status}
                    </span>
                    {page.showInMenu && (
                      <span className="inline-flex items-center gap-0.5 text-[10px] text-slate-500 dark:text-slate-400">
                        <Globe className="w-3 h-3" />
                        Menu
                      </span>
                    )}
                  </div>
                </button>
                {firebaseUser && (hasPermission('articles:write') || page.authorId === firebaseUser.uid) && (
                  <button
                    type="button"
                    onClick={() => void deletePage(page.id)}
                    aria-label={`Hapus halaman ${page.title}`}
                    className="p-1.5 text-slate-400 hover:text-red-600 rounded"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            ))}
            {pages.length === 0 && (
              <div className="py-8 text-center text-xs text-slate-500">
                <FileText className="w-6 h-6 mx-auto mb-2 text-slate-400" />
                Belum ada halaman statis di Firestore.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
