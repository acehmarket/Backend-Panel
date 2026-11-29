import React, { useCallback, useEffect, useState } from 'react';
import { Check, Copy, Plus, Trash2, Upload, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/apiClient';
import { compressImageBeforeUpload } from '../lib/imageCompressor';
import { formatBytes } from '../lib/imageCompressionUtils';
import {
  addGalleryItemToFirestore,
  deleteGalleryItemFromFirestore,
  fetchGalleryFromFirestore,
} from '../lib/firestoreStore';
import type { GalleryItemDto, ImageCompressionStats } from '../types/editorial';

const GALLERY_CATEGORIES = ['All', 'Editorial', 'Newsroom', 'Portraits', 'Events'] as const;

export function GalleryPage() {
  const { firebaseUser, setAuthModalOpen, getAuthBearerToken } = useAuth();
  const [items, setItems] = useState<GalleryItemDto[]>([]);
  const [filter, setFilter] = useState<string>('All');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [addOpen, setAddOpen] = useState(false);

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<GalleryItemDto['category']>('Editorial');
  const [imageUrl, setImageUrl] = useState('');
  const [uploadingFile, setUploadingFile] = useState(false);
  const [compressionNotice, setCompressionNotice] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const loadGallery = useCallback(async () => {
    try {
      const list = await fetchGalleryFromFirestore();
      setItems(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat galeri dari Firestore.');
    }
  }, []);

  useEffect(() => {
    void loadGallery();
  }, [loadGallery, firebaseUser]);

  const visibleItems = items.filter((i) => filter === 'All' || i.category === filter);

  async function handleCopyUrl(item: GalleryItemDto) {
    try {
      await navigator.clipboard.writeText(item.imageUrl);
      setCopiedId(item.id);
      window.setTimeout(() => setCopiedId(null), 2000);
    } catch {
      // Clipboard fallback ignored
    }
  }

  async function handleDirectFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!firebaseUser) {
      setAuthModalOpen(true);
      return;
    }
    const bearerToken = await getAuthBearerToken();
    if (!bearerToken) {
      setError('Token Firebase Auth tidak tersedia.');
      return;
    }
    setError('');
    setCompressionNotice('');
    setUploadingFile(true);
    try {
      const compressed = await compressImageBeforeUpload(file);
      const res = await apiRequest<{ url: string; compression?: ImageCompressionStats }>(
        '/uploads/feature-image',
        {
          method: 'POST',
          token: bearerToken,
          body: {
            filename: compressed.filename,
            mimeType: compressed.mimeType,
            dataBase64: compressed.dataBase64,
            compression: compressed.stats,
          },
        },
      );
      setImageUrl(res.url);
      if (!title.trim()) {
        setTitle(compressed.filename.replace(/\.[^.]+$/, ''));
      }
      setCompressionNotice(
        compressed.stats.wasCompressed
          ? `Dikompres otomatis: ${formatBytes(compressed.stats.originalBytes)} → ${formatBytes(compressed.stats.compressedBytes)} (hemat ${compressed.stats.savedPercent}%)`
          : `Ukuran sudah optimal (${formatBytes(compressed.stats.compressedBytes)}).`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengompres/mengunggah gambar.');
    } finally {
      setUploadingFile(false);
    }
  }

  async function handleAddAsset(e: React.FormEvent) {
    e.preventDefault();
    if (!firebaseUser) {
      setAuthModalOpen(true);
      return;
    }
    setSaving(true);
    setError('');
    try {
      const created = await addGalleryItemToFirestore({ title, category, imageUrl });
      setItems((prev) => [created, ...prev]);
      setAddOpen(false);
      setTitle('');
      setImageUrl('');
      setCompressionNotice('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menambahkan aset ke Firestore.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: string) {
    if (!firebaseUser) return;
    try {
      await deleteGalleryItemFromFirestore(id);
      setItems((prev) => prev.filter((i) => i.id !== id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghapus aset dari Firestore.');
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-display font-bold text-slate-900 dark:text-slate-100">
            Galeri Media Redaksi
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Aset fotografi berita dan liputan yang tersimpan di Cloud Firestore dan siap dipakai di Editor.
          </p>
        </div>
        <button
          type="button"
          onClick={() => (firebaseUser ? setAddOpen(true) : setAuthModalOpen(true))}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Tambah Aset</span>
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

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/70 rounded-lg w-fit">
        {GALLERY_CATEGORIES.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setFilter(cat)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
              filter === cat
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* Gallery Grid */}
      {visibleItems.length === 0 ? (
        <div className="bg-white dark:bg-[#111E21] border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center text-sm text-slate-500">
          {firebaseUser
            ? 'Belum ada aset galeri untuk akun Anda di Firestore. Klik "Tambah Aset" atau unggah feature image dari Editor.'
            : 'Masuk dengan Firebase Auth untuk melihat dan mengelola aset galeri Anda di Firestore.'}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {visibleItems.map((item) => (
            <div
              key={item.id}
              className="bg-white dark:bg-[#111E21] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden flex flex-col"
            >
              <div className="aspect-[4/3] bg-slate-100 dark:bg-slate-900 overflow-hidden">
                <img
                  src={item.imageUrl}
                  alt={item.title}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {item.title}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    {item.category} · {item.ownerName} · {item.dimensions}
                  </p>
                </div>
                <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => void handleCopyUrl(item)}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-600 hover:text-emerald-700"
                  >
                    {copiedId === item.id ? (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        <span>URL Disalin</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Salin URL</span>
                      </>
                    )}
                  </button>
                  {firebaseUser && (
                    <button
                      type="button"
                      onClick={() => void handleDelete(item.id)}
                      aria-label={`Delete ${item.title}`}
                      className="p-1.5 text-slate-400 hover:text-red-600 rounded"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {addOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
          onClick={() => setAddOpen(false)}
        >
          <div
            className="bg-white dark:bg-[#111E21] border border-slate-200 dark:border-slate-800 rounded-xl max-w-md w-full p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-display font-semibold text-slate-900 dark:text-slate-100">
                Tambah Aset Galeri
              </h2>
              <button
                type="button"
                onClick={() => setAddOpen(false)}
                aria-label="Close modal"
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleAddAsset} className="space-y-3.5">
              <div>
                <label htmlFor="g-title" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Judul Foto
                </label>
                <input
                  id="g-title"
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                />
              </div>
              <div>
                <label htmlFor="g-cat" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Kategori
                </label>
                <select
                  id="g-cat"
                  value={category}
                  onChange={(e) => setCategory(e.target.value as GalleryItemDto['category'])}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                >
                  <option value="Editorial">Editorial</option>
                  <option value="Newsroom">Newsroom</option>
                  <option value="Portraits">Portraits</option>
                  <option value="Events">Events</option>
                </select>
              </div>
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label htmlFor="g-url" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Unggah File (Kompres Otomatis) atau URL Gambar
                  </label>
                  <div>
                    <input
                      id="g-file-upload"
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/gif"
                      onChange={(e) => void handleDirectFileUpload(e)}
                      className="sr-only"
                    />
                    <label
                      htmlFor="g-file-upload"
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-md bg-emerald-600 text-white hover:bg-emerald-700 cursor-pointer"
                    >
                      <Upload className="w-3 h-3" />
                      <span>{uploadingFile ? 'Mengompres...' : 'Pilih & Kompres'}</span>
                    </label>
                  </div>
                </div>
                <input
                  id="g-url"
                  type="text"
                  required
                  value={imageUrl}
                  onChange={(e) => setImageUrl(e.target.value)}
                  placeholder="/uploads/... atau /src/assets/images/..."
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                />
                {compressionNotice && (
                  <p className="text-[11px] text-emerald-700 dark:text-emerald-300 mt-1">
                    {compressionNotice}
                  </p>
                )}
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setAddOpen(false)}
                  className="px-4 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-sm font-medium rounded-lg bg-emerald-600 text-white hover:bg-emerald-700"
                >
                  Simpan Aset
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
