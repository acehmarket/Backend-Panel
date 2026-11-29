import React, { useCallback, useEffect, useState } from 'react';
import { Check, Eye, FileText, Hash, Pencil, Plus, Send, Trash2, Upload, X } from 'lucide-react';
import { AdSlotRenderer } from '../components/AdSlotRenderer';
import { SafeArticleBody } from '../components/SafeArticleBody';
import { WysiwygEditor } from '../components/WysiwygEditor';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/apiClient';
import {
  addGalleryItemToFirestore,
  deleteArticleFromFirestore,
  deleteCategoryFromFirestore,
  fetchArticlesFromFirestore,
  fetchCategoriesFromFirestore,
  fetchGalleryFromFirestore,
  pushNotificationToFirestore,
  saveArticleToFirestore,
  saveCategoryToFirestore,
} from '../lib/firestoreStore';
import { normalizeTagInput } from '../lib/sanitizeClientHtml';
import { compressImageBeforeUpload } from '../lib/imageCompressor';
import { formatBytes } from '../lib/imageCompressionUtils';
import type { ArticleDto, CategoryDto, GalleryItemDto, ImageCompressionStats } from '../types/editorial';

const SUGGESTED_TAGS = [
  'breaking-news',
  'teknologi',
  'investigasi',
  'kebijakan',
  'ekonomi-digital',
  'keamanan-data',
];

function formatClientSlug(raw: string): string {
  return raw
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 100);
}

const MAX_FEATURE_IMAGE_BYTES = 5 * 1024 * 1024;
const ALLOWED_UPLOAD_MIMES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif',
]);

export function EditorPage() {
  const {
    firebaseUser,
    hasPermission,
    setAuthModalOpen,
    getAuthBearerToken,
    articleRevision,
    activeAdSlots,
  } = useAuth();
  const inArticleAds = activeAdSlots.filter(
    (s) => s.placement === 'in_article' || s.placement === 'header_banner',
  );

  const [articles, setArticles] = useState<ArticleDto[]>([]);
  const [categories, setCategories] = useState<CategoryDto[]>([]);
  const [gallery, setGallery] = useState<GalleryItemDto[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editorKey, setEditorKey] = useState<string>('new-0');
  const [previewMode, setPreviewMode] = useState(false);

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<string>('Technology');
  const [excerpt, setExcerpt] = useState('');
  const [body, setBody] = useState('');
  const [coverImage, setCoverImage] = useState(
    '/src/assets/images/gallery_newsroom_desk_1795834434436.jpg',
  );
  const [tags, setTags] = useState<string[]>([]);
  const [tagDraft, setTagDraft] = useState('');

  // Rubric Category + Slug inline manager state
  const [rubricPanelOpen, setRubricPanelOpen] = useState(false);
  const [rubricMode, setRubricMode] = useState<'create' | 'edit'>('create');
  const [editingCategoryId, setEditingCategoryId] = useState<string>('');
  const [catName, setCatName] = useState('');
  const [catSlug, setCatSlug] = useState('');
  const [catSlugManual, setCatSlugManual] = useState(false);
  const [catDescription, setCatDescription] = useState('');
  const [savingCategory, setSavingCategory] = useState(false);

  const [uploadingCover, setUploadingCover] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadData = useCallback(async () => {
    try {
      const [artList, catList, galList] = await Promise.all([
        fetchArticlesFromFirestore(),
        fetchCategoriesFromFirestore(),
        fetchGalleryFromFirestore().catch(() => []),
      ]);
      setArticles(artList);
      setCategories(catList);
      setGallery(galList);
      if (catList.length > 0) {
        setCategory((prev) => (catList.some((c) => c.name === prev) ? prev : catList[0].name));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat artikel dari Firestore.');
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData, articleRevision, firebaseUser]);

  const activeCategoryObj = categories.find((c) => c.name === category) ?? null;

  function openCreateRubric() {
    setRubricMode('create');
    setEditingCategoryId('');
    setCatName('');
    setCatSlug('');
    setCatSlugManual(false);
    setCatDescription('');
    setRubricPanelOpen(true);
    setError('');
  }

  function openEditRubric(target?: CategoryDto) {
    const chosen = target ?? activeCategoryObj ?? categories[0];
    if (!chosen) {
      openCreateRubric();
      return;
    }
    setRubricMode('edit');
    setEditingCategoryId(chosen.id);
    setCatName(chosen.name);
    setCatSlug(chosen.slug);
    setCatSlugManual(true);
    setCatDescription(chosen.description);
    setRubricPanelOpen(true);
    setError('');
  }

  function handleRubricNameChange(nextName: string) {
    setCatName(nextName);
    if (!catSlugManual) {
      setCatSlug(formatClientSlug(nextName));
    }
  }

  async function saveRubricCategory(e: React.FormEvent) {
    e.preventDefault();
    if (!firebaseUser) {
      setAuthModalOpen(true);
      return;
    }
    if (!firebaseUser.emailVerified) {
      setError('Verifikasi email Anda terlebih dahulu sebelum mengelola rubrik di Firestore.');
      return;
    }
    setError('');
    setNotice('');
    setSavingCategory(true);
    try {
      const savedCat = await saveCategoryToFirestore(
        rubricMode === 'edit' && editingCategoryId ? editingCategoryId : null,
        {
          name: catName.trim(),
          slug: formatClientSlug(catSlug || catName),
          description: catDescription.trim(),
          isActive: true,
        },
      );
      if (rubricMode === 'edit' && editingCategoryId) {
        setCategories((prev) => prev.map((c) => (c.id === savedCat.id ? savedCat : c)));
      } else {
        setCategories((prev) => [...prev, savedCat]);
      }

      setCategory(savedCat.name);
      setRubricPanelOpen(false);
      await pushNotificationToFirestore({
        type: 'article',
        title: 'Rubrik Firestore Diperbarui',
        message: `Rubrik "${savedCat.name}" (/rubrik/${savedCat.slug}) disimpan ke Cloud Firestore.`,
      });
      setNotice(
        `Rubrik "${savedCat.name}" dengan URL /rubrik/${savedCat.slug} berhasil disimpan ke Cloud Firestore.`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan kategori rubrik.');
    } finally {
      setSavingCategory(false);
    }
  }

  async function deleteRubricCategory(cat: CategoryDto) {
    if (!firebaseUser) {
      setAuthModalOpen(true);
      return;
    }
    setError('');
    setNotice('');
    try {
      await deleteCategoryFromFirestore(cat.id);
      const remaining = categories.filter((c) => c.id !== cat.id);
      setCategories(remaining);
      if (category === cat.name && remaining.length > 0) {
        setCategory(remaining[0].name);
      }
      if (editingCategoryId === cat.id) {
        setRubricPanelOpen(false);
      }
      setNotice(`Rubrik "${cat.name}" dihapus dari Cloud Firestore.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghapus rubrik.');
    }
  }

  function resetComposer() {
    setEditingId(null);
    setEditorKey(`new-${Date.now()}`);
    setTitle('');
    setCategory(categories[0]?.name ?? 'Technology');
    setExcerpt('');
    setBody('');
    setCoverImage('/src/assets/images/gallery_newsroom_desk_1795834434436.jpg');
    setTags([]);
    setTagDraft('');
    setPreviewMode(false);
    setError('');
    setNotice('');
  }

  function loadIntoEditor(article: ArticleDto) {
    setEditingId(article.id);
    setEditorKey(`${article.id}-${article.updatedAt}`);
    setTitle(article.title);
    setCategory(article.category);
    setExcerpt(article.excerpt);
    setBody(article.body);
    setCoverImage(article.coverImage);
    setTags(Array.isArray(article.tags) ? article.tags : []);
    setTagDraft('');
    setPreviewMode(false);
    setError('');
  }

  function addTagsFromRaw(raw: string) {
    const parts = raw.split(',');
    const nextTags = [...tags];
    for (const part of parts) {
      const normalized = normalizeTagInput(part);
      if (normalized.length < 2) continue;
      if (!/^[a-z0-9\s._-]+$/i.test(normalized)) continue;
      if (nextTags.includes(normalized)) continue;
      if (nextTags.length >= 10) break;
      nextTags.push(normalized);
    }
    setTags(nextTags);
  }

  function handleAddTagClick() {
    if (!tagDraft.trim()) return;
    addTagsFromRaw(tagDraft);
    setTagDraft('');
  }

  function handleTagKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      if (tagDraft.trim()) {
        addTagsFromRaw(tagDraft);
        setTagDraft('');
      }
    } else if (e.key === 'Backspace' && !tagDraft && tags.length > 0) {
      setTags((prev) => prev.slice(0, -1));
    }
  }

  function removeTag(tagToRemove: string) {
    setTags((prev) => prev.filter((t) => t !== tagToRemove));
  }

  const [lastCompression, setLastCompression] = useState<ImageCompressionStats | null>(null);

  async function uploadImageAsset(file: File): Promise<string | null> {
    if (!firebaseUser) {
      setAuthModalOpen(true);
      setError('Masuk dengan Firebase Auth diperlukan untuk mengunggah gambar.');
      return null;
    }
    if (!ALLOWED_UPLOAD_MIMES.has(file.type.toLowerCase())) {
      setError('Format gambar tidak didukung. Pilih file JPEG, PNG, WEBP, atau GIF.');
      return null;
    }
    if (file.size > MAX_FEATURE_IMAGE_BYTES * 2) {
      setError('Ukuran gambar sumber maksimal 10 MB sebelum kompresi.');
      return null;
    }

    const bearerToken = await getAuthBearerToken();
    if (!bearerToken) {
      setError('Token Firebase Auth tidak tersedia.');
      return null;
    }

    const compressed = await compressImageBeforeUpload(file);
    if (compressed.blob.size > MAX_FEATURE_IMAGE_BYTES) {
      setError('Ukuran gambar setelah kompresi masih melebihi 5 MB.');
      return null;
    }
    setLastCompression(compressed.stats);

    const res = await apiRequest<{ url: string; item: GalleryItemDto }>('/uploads/feature-image', {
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
      const firestoreItem = await addGalleryItemToFirestore({
        title: compressed.filename.replace(/\.[^.]+$/, '') || 'Gambar Editorial',
        category: 'Editorial',
        imageUrl: res.url,
      }).catch(() => res.item);
      setGallery((prev) => [firestoreItem, ...prev]);
    } else {
      setGallery((prev) => [res.item, ...prev]);
    }
    return res.url;
  }

  async function handleFeatureUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setError('');
    setNotice('');
    setUploadingCover(true);
    try {
      const uploadedUrl = await uploadImageAsset(file);
      if (uploadedUrl) {
        setCoverImage(uploadedUrl);
        setNotice(`Feature image "${file.name}" berhasil dikompres otomatis & diunggah sebagai sampul artikel.`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengunggah feature image.');
    } finally {
      setUploadingCover(false);
    }
  }

  async function saveArticle(targetStatus: 'draft' | 'review' | 'published') {
    if (!firebaseUser) {
      setAuthModalOpen(true);
      return;
    }
    if (!firebaseUser.emailVerified) {
      setError('Verifikasi email Anda terlebih dahulu sebelum menyimpan artikel ke Firestore.');
      return;
    }
    setError('');
    setNotice('');

    // Flush any uncommitted draft tag text on save
    const finalTags = [...tags];
    if (tagDraft.trim()) {
      for (const part of tagDraft.split(',')) {
        const normalized = normalizeTagInput(part);
        if (normalized.length >= 2 && /^[a-z0-9\s._-]+$/i.test(normalized) && !finalTags.includes(normalized)) {
          if (finalTags.length < 10) finalTags.push(normalized);
        }
      }
      setTags(finalTags);
      setTagDraft('');
    }

    setSaving(true);
    try {
      const saved = await saveArticleToFirestore(editingId, {
        title,
        category,
        categorySlug: activeCategoryObj?.slug,
        excerpt,
        body,
        coverImage,
        tags: finalTags,
        status: targetStatus,
      });

      if (editingId) {
        setArticles((prev) => prev.map((a) => (a.id === saved.id ? saved : a)));
      } else {
        setArticles((prev) => [saved, ...prev]);
        setEditingId(saved.id);
      }

      await pushNotificationToFirestore({
        type: 'article',
        title: saved.status === 'published' ? 'Artikel Baru Diterbitkan' : 'Naskah Disimpan',
        message: `"${saved.title}" (${saved.category}) disimpan ke Cloud Firestore dengan status ${saved.status}.`,
      });

      setNotice(
        saved.status === 'published'
          ? 'Artikel berhasil diterbitkan langsung ke Cloud Firestore.'
          : `Naskah disimpan di Cloud Firestore dengan status "${saved.status}".`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan artikel ke Firestore.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: string) {
    if (!firebaseUser) return;
    try {
      await deleteArticleFromFirestore(id);
      setArticles((prev) => prev.filter((a) => a.id !== id));
      if (editingId === id) resetComposer();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghapus artikel dari Firestore.');
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-display font-bold text-slate-900 dark:text-slate-100">
            Editor Berita & Blogpost
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Susun naskah dengan editor WYSIWYG, unggah feature image, atur tag topik & rubrik langsung ke Cloud Firestore.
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
            onClick={resetComposer}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-slate-900 dark:bg-slate-800 text-white hover:bg-slate-800 whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Naskah Baru</span>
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
              {coverImage && (
                <img
                  src={coverImage}
                  alt={title || 'Feature image preview'}
                  referrerPolicy="no-referrer"
                  className="w-full h-64 object-cover rounded-lg border border-slate-200 dark:border-slate-800"
                />
              )}
              <div className="text-xs text-emerald-600 dark:text-emerald-400 font-medium">
                {category} · Pratinjau Pembaca
              </div>
              <h2 className="text-2xl font-display font-bold text-slate-900 dark:text-slate-100">
                {title || 'Judul Artikel Belum Diisi'}
              </h2>
              {tags.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5" aria-label="Tag artikel">
                  {tags.map((tag) => (
                    <span
                      key={tag}
                      className="inline-flex items-center gap-1 px-2 py-0.5 text-xs font-medium rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700"
                    >
                      #{tag}
                    </span>
                  ))}
                </div>
              )}
              {excerpt && (
                <p className="text-sm text-slate-600 dark:text-slate-300 font-medium">
                  {excerpt}
                </p>
              )}
              <div className="pt-4 border-t border-slate-100 dark:border-slate-800">
                <SafeArticleBody html={body} />
              </div>
              {inArticleAds.length > 0 && (
                <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
                  {inArticleAds.slice(0, 2).map((slot) => (
                    <AdSlotRenderer key={slot.id} slot={slot} compactPreview />
                  ))}
                </div>
              )}
            </article>
          ) : (
            <>
              <div>
                <label htmlFor="ed-title" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Judul Berita / Blogpost
                </label>
                <input
                  id="ed-title"
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Contoh: Regulasi Keamanan Data Media Digital 2026"
                  className="w-full px-3.5 py-2.5 text-base font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <label htmlFor="ed-category" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                      Kategori Rubrik
                    </label>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={openCreateRubric}
                        className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium rounded border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/50"
                      >
                        <Plus className="w-3 h-3" />
                        <span>Rubrik Baru</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditRubric()}
                        className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium rounded border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        <Pencil className="w-3 h-3" />
                        <span>Ubah Rubrik</span>
                      </button>
                    </div>
                  </div>
                  <select
                    id="ed-category"
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                  >
                    {categories.length > 0 ? (
                      categories.map((cat) => (
                        <option key={cat.id} value={cat.name}>
                          {cat.name} (/rubrik/{cat.slug})
                        </option>
                      ))
                    ) : (
                      <option value={category}>{category}</option>
                    )}
                  </select>
                  <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 mt-1">
                    URL Rubrik: /rubrik/{activeCategoryObj?.slug ?? formatClientSlug(category)}
                  </p>
                </div>

                <div>
                  <label htmlFor="ed-excerpt" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Ringkasan Lead (Opsional)
                  </label>
                  <input
                    id="ed-excerpt"
                    type="text"
                    value={excerpt}
                    onChange={(e) => setExcerpt(e.target.value)}
                    placeholder="Satu kalimat pengantar berita untuk kartu beranda..."
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                  />
                </div>
              </div>

              {/* Inline Add / Edit Rubric Category + URL Slug Panel */}
              {rubricPanelOpen && (
                <form
                  onSubmit={(e) => void saveRubricCategory(e)}
                  className="p-4 rounded-xl border border-emerald-200 dark:border-emerald-800/80 bg-emerald-50/40 dark:bg-emerald-950/20 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                        {rubricMode === 'edit' ? 'Ubah Kategori Rubrik & URL Slug' : 'Tambah Kategori Rubrik Baru'}
                      </h3>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Perubahan rubrik langsung tersimpan di Cloud Firestore dan tersedia untuk menu navigasi.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setRubricPanelOpen(false)}
                      aria-label="Tutup panel kelola rubrik"
                      className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  {categories.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] text-slate-500 dark:text-slate-400 mr-1">Rubrik tersimpan:</span>
                      {categories.map((cat) => (
                        <div
                          key={cat.id}
                          className={`inline-flex items-center rounded-md border text-[11px] ${
                            rubricMode === 'edit' && editingCategoryId === cat.id
                              ? 'bg-emerald-600 text-white border-emerald-600'
                              : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => openEditRubric(cat)}
                            className="px-2 py-0.5 font-medium"
                          >
                            {cat.name}
                          </button>
                          {firebaseUser && hasPermission('articles:write') && categories.length > 1 && (
                            <button
                              type="button"
                              onClick={() => void deleteRubricCategory(cat)}
                              aria-label={`Hapus rubrik ${cat.name}`}
                              className="pr-1.5 pl-0.5 opacity-70 hover:opacity-100 hover:text-red-500"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="cat-name" className="block text-[11px] font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Nama Kategori / Rubrik
                      </label>
                      <input
                        id="cat-name"
                        type="text"
                        required
                        minLength={2}
                        value={catName}
                        onChange={(e) => handleRubricNameChange(e.target.value)}
                        placeholder="Contoh: Ekonomi Syariah"
                        className="w-full px-3 py-1.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                      />
                    </div>
                    <div>
                      <label htmlFor="cat-slug" className="block text-[11px] font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Pengaturan URL Slug
                      </label>
                      <div className="flex items-center rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 overflow-hidden">
                        <span className="px-2 py-1.5 text-[11px] font-mono text-slate-500 bg-slate-50 dark:bg-slate-800 border-r border-slate-200 dark:border-slate-700 shrink-0">
                          /rubrik/
                        </span>
                        <input
                          id="cat-slug"
                          type="text"
                          value={catSlug}
                          onChange={(e) => {
                            setCatSlugManual(true);
                            setCatSlug(formatClientSlug(e.target.value));
                          }}
                          placeholder="ekonomi-syariah"
                          className="w-full px-2.5 py-1.5 text-sm font-mono bg-transparent focus:outline-none"
                        />
                      </div>
                    </div>
                  </div>

                  <div>
                    <label htmlFor="cat-desc" className="block text-[11px] font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Deskripsi Singkat Rubrik (Opsional)
                    </label>
                    <input
                      id="cat-desc"
                      type="text"
                      value={catDescription}
                      onChange={(e) => setCatDescription(e.target.value)}
                      placeholder="Liputan khusus perkembangan ekonomi, keuangan, dan kebijakan publik..."
                      className="w-full px-3 py-1.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                    />
                  </div>

                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setRubricPanelOpen(false)}
                      className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
                    >
                      Batal
                    </button>
                    <button
                      type="submit"
                      disabled={savingCategory}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>{savingCategory ? 'Menyimpan...' : rubricMode === 'edit' ? 'Perbarui Rubrik' : 'Simpan Rubrik'}</span>
                    </button>
                  </div>
                </form>
              )}

              {/* Feature Image Upload + Gallery Picker */}
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <span className="block text-xs font-semibold text-slate-800 dark:text-slate-200">
                      Feature Image (Gambar Utama Artikel)
                    </span>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">
                      Unggah foto langsung (JPEG, PNG, WEBP, GIF maks. 5 MB) atau pilih dari Galeri Redaksi.
                    </span>
                  </div>
                  <div className="shrink-0">
                    <input
                      id="ed-feature-upload"
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/gif"
                      onChange={(e) => void handleFeatureUpload(e)}
                      className="sr-only"
                    />
                    <label
                      htmlFor="ed-feature-upload"
                      className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg cursor-pointer transition-colors whitespace-nowrap ${
                        uploadingCover
                          ? 'bg-slate-400 text-white cursor-wait'
                          : 'bg-emerald-600 text-white hover:bg-emerald-700'
                      }`}
                    >
                      <Upload className="w-3.5 h-3.5" />
                      <span>{uploadingCover ? 'Mengunggah...' : 'Unggah Feature Image'}</span>
                    </label>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-center">
                  <div className="sm:col-span-1">
                    {coverImage ? (
                      <img
                        src={coverImage}
                        alt="Pratinjau Feature Image"
                        referrerPolicy="no-referrer"
                        className="w-full h-24 object-cover rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                      />
                    ) : (
                      <div className="w-full h-24 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 flex items-center justify-center text-xs text-slate-400">
                        Belum ada gambar
                      </div>
                    )}
                  </div>
                  <div className="sm:col-span-2 space-y-2">
                    <label htmlFor="ed-cover" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400">
                      Atau pilih dari Galeri Redaksi
                    </label>
                    <select
                      id="ed-cover"
                      value={coverImage}
                      onChange={(e) => setCoverImage(e.target.value)}
                      className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                    >
                      <option value="/src/assets/images/gallery_newsroom_desk_1795834434436.jpg">
                        Morning Newsroom Briefing Desk (Default)
                      </option>
                      {gallery.map((g) => (
                        <option key={g.id} value={g.imageUrl}>
                          {g.title} ({g.category})
                        </option>
                      ))}
                    </select>
                    <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
                      Sumber aktif: {coverImage}
                    </p>
                    {lastCompression && (
                      <p className="text-[11px] text-emerald-700 dark:text-emerald-300">
                        {lastCompression.wasCompressed
                          ? `Kompresi otomatis: ${formatBytes(lastCompression.originalBytes)} → ${formatBytes(lastCompression.compressedBytes)} (hemat ${lastCompression.savedPercent}%, ${lastCompression.width}×${lastCompression.height})`
                          : `File sudah optimal (${formatBytes(lastCompression.compressedBytes)}).`}
                      </p>
                    )}
                  </div>
                </div>
              </div>

              {/* Tag Field */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label htmlFor="ed-tags-input" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Tag Topik Artikel ({tags.length}/10)
                  </label>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    Tekan Enter atau koma untuk menambahkan tag
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <div className="relative flex-1">
                    <Hash className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="ed-tags-input"
                      type="text"
                      value={tagDraft}
                      onChange={(e) => setTagDraft(e.target.value)}
                      onKeyDown={handleTagKeyDown}
                      placeholder="Contoh: keamanan-data, investigasi, ekonomi-digital"
                      disabled={tags.length >= 10}
                      className="w-full pl-8 pr-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500 disabled:opacity-50"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleAddTagClick}
                    disabled={tags.length >= 10 || !tagDraft.trim()}
                    className="px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 whitespace-nowrap"
                  >
                    Tambah Tag
                  </button>
                </div>

                {tags.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-1" aria-label="Daftar tag terpilih">
                    {tags.map((tag) => (
                      <span
                        key={tag}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800"
                      >
                        <span>#{tag}</span>
                        <button
                          type="button"
                          onClick={() => removeTag(tag)}
                          aria-label={`Hapus tag ${tag}`}
                          className="p-0.5 rounded hover:bg-emerald-100 dark:hover:bg-emerald-900"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 mr-1">Saran cepat:</span>
                  {SUGGESTED_TAGS.filter((t) => !tags.includes(t)).map((suggested) => (
                    <button
                      key={suggested}
                      type="button"
                      onClick={() => addTagsFromRaw(suggested)}
                      disabled={tags.length >= 10}
                      className="px-2 py-0.5 text-[11px] rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:border-emerald-400 hover:text-emerald-600 dark:hover:text-emerald-300 transition-colors"
                    >
                      + {suggested}
                    </button>
                  ))}
                </div>
              </div>

              {/* WYSIWYG Body Editor */}
              <div>
                <span className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Konten Naskah (WYSIWYG Editor)
                </span>
                <WysiwygEditor
                  editorKey={editorKey}
                  value={body}
                  onChange={setBody}
                  onUploadInlineImage={uploadImageAsset}
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  {firebaseUser
                    ? 'Tersimpan langsung ke Cloud Firestore'
                    : 'Masuk Firebase Auth diperlukan untuk menerbitkan artikel'}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void saveArticle('draft')}
                    className="px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                  >
                    Simpan Draf
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() =>
                      void saveArticle(
                        hasPermission('articles:publish') ? 'published' : 'review',
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50 whitespace-nowrap"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>
                      {saving
                        ? 'Memproses...'
                        : hasPermission('articles:publish') || !firebaseUser
                          ? 'Terbitkan Artikel'
                          : 'Ajukan Review'}
                    </span>
                  </button>
                </div>
              </div>
            </>
          )}
        </div>

        {/* Existing Articles Sidebar */}
        <div className="bg-white dark:bg-[#111E21] border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col">
          <h2 className="text-base font-display font-semibold text-slate-900 dark:text-slate-100 mb-3">
            Daftar Naskah ({articles.length})
          </h2>
          <div className="divide-y divide-slate-100 dark:divide-slate-800 overflow-y-auto max-h-[680px]">
            {articles.map((art) => (
              <div key={art.id} className="py-3 flex items-start justify-between gap-2">
                <button
                  type="button"
                  onClick={() => loadIntoEditor(art)}
                  className="text-left min-w-0 flex-1 hover:text-emerald-600 transition-colors"
                >
                  <p className="text-sm font-medium text-slate-900 dark:text-slate-100 line-clamp-2">
                    {art.title}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    {art.category} · {art.status} · {art.readTimeMin} mnt
                  </p>
                  {Array.isArray(art.tags) && art.tags.length > 0 && (
                    <div className="flex flex-wrap gap-1 mt-1.5">
                      {art.tags.slice(0, 3).map((tag) => (
                        <span
                          key={tag}
                          className="px-1.5 py-0.5 text-[10px] font-medium rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400"
                        >
                          #{tag}
                        </span>
                      ))}
                    </div>
                  )}
                </button>
                {firebaseUser && (hasPermission('articles:write') || art.authorId === firebaseUser.uid) && (
                  <button
                    type="button"
                    onClick={() => void handleDelete(art.id)}
                    aria-label={`Delete article ${art.title}`}
                    className="p-1.5 text-slate-400 hover:text-red-600 rounded"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            ))}
            {articles.length === 0 && (
              <div className="py-8 text-center text-xs text-slate-500">
                <FileText className="w-6 h-6 mx-auto mb-2 text-slate-400" />
                Belum ada artikel di Firestore.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
