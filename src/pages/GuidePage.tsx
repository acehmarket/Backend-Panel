import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BookMarked,
  Check,
  Copy,
  Database,
  Download,
  Edit3,
  FileCode2,
  KeyRound,
  Lock,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { SafeArticleBody } from '../components/SafeArticleBody';
import { WysiwygEditor } from '../components/WysiwygEditor';
import { useAuth } from '../context/AuthContext';
import {
  DATABASE_TABLES,
  DEFAULT_GUIDES,
  GUIDE_CATEGORY_LABELS,
} from '../lib/databaseCatalog';
import {
  deleteGuideFromFirestore,
  fetchGuidesFromFirestore,
  isBootstrapAdminEmail,
  saveGuideToFirestore,
  seedInitialFirestoreIfEmpty,
  slugifyText,
} from '../lib/firestoreStore';
import type { GuideCategory, GuideDto } from '../types/editorial';

type GuideTab = 'guides' | 'fields' | 'sql';
type SqlFileKind = 'seed' | 'schema';

const ROLE_LABELS: Record<string, string> = {
  all: 'Semua Peran',
  super_admin: 'Super Admin',
  managing_editor: 'Managing Editor',
  senior_journalist: 'Senior Journalist',
  contributor: 'Contributor',
};

export function GuidePage() {
  const { firebaseUser, hasPermission, setAuthModalOpen } = useAuth();

  const [activeTab, setActiveTab] = useState<GuideTab>('guides');

  // Tab 1: Panduan Redaksi
  const [guides, setGuides] = useState<GuideDto[]>(DEFAULT_GUIDES);
  const [loadingGuides, setLoadingGuides] = useState(true);
  const [selectedGuideId, setSelectedGuideId] = useState<string>(DEFAULT_GUIDES[0]?.id ?? '');
  const [categoryFilter, setCategoryFilter] = useState<'all' | GuideCategory>('all');
  const [guideSearch, setGuideSearch] = useState('');

  // Modal Tambah/Edit Panduan
  const [modalOpen, setModalOpen] = useState(false);
  const [editingGuideId, setEditingGuideId] = useState<string | null>(null);
  const [editorKey, setEditorKey] = useState('guide-new-0');
  const [formTitle, setFormTitle] = useState('');
  const [formSlug, setFormSlug] = useState('');
  const [formCategory, setFormCategory] = useState<GuideCategory>('editorial');
  const [formTargetRole, setFormTargetRole] = useState('all');
  const [formSortOrder, setFormSortOrder] = useState(10);
  const [formSummary, setFormSummary] = useState('');
  const [formBody, setFormBody] = useState('');
  const [formPublished, setFormPublished] = useState(true);
  const [savingGuide, setSavingGuide] = useState(false);

  // Tab 2: Field Database
  const [selectedTableName, setSelectedTableName] = useState<string>(
    DATABASE_TABLES[0]?.tableName ?? 'roles',
  );
  const [fieldSearch, setFieldSearch] = useState('');

  // Tab 3: Seed SQL & Skema DDL
  const [sqlKind, setSqlKind] = useState<SqlFileKind>('seed');
  const [seedSqlText, setSeedSqlText] = useState('');
  const [schemaSqlText, setSchemaSqlText] = useState('');
  const [loadingSql, setLoadingSql] = useState(false);
  const [copiedSql, setCopiedSql] = useState(false);
  const [seedingFirestore, setSeedingFirestore] = useState(false);

  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const canManageGuides = Boolean(
    firebaseUser && firebaseUser.emailVerified && hasPermission('articles:write'),
  );
  const isBootAdmin = Boolean(
    firebaseUser && firebaseUser.emailVerified && isBootstrapAdminEmail(firebaseUser.email),
  );

  const loadGuides = useCallback(async () => {
    setLoadingGuides(true);
    try {
      const list = await fetchGuidesFromFirestore();
      setGuides(list);
      setSelectedGuideId((prev) =>
        list.some((g) => g.id === prev) ? prev : (list[0]?.id ?? ''),
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat daftar panduan.');
    } finally {
      setLoadingGuides(false);
    }
  }, []);

  const loadSqlFiles = useCallback(async () => {
    setLoadingSql(true);
    try {
      const [seedRes, schemaRes] = await Promise.all([
        fetch('/api/v1/database/seed.sql'),
        fetch('/api/v1/database/schema.sql'),
      ]);
      if (seedRes.ok) {
        setSeedSqlText(await seedRes.text());
      }
      if (schemaRes.ok) {
        setSchemaSqlText(await schemaRes.text());
      }
    } catch {
      setError('Gagal mengambil berkas SQL dari server.');
    } finally {
      setLoadingSql(false);
    }
  }, []);

  useEffect(() => {
    void loadGuides();
    void loadSqlFiles();
  }, [loadGuides, loadSqlFiles, firebaseUser]);

  const filteredGuides = useMemo(() => {
    const q = guideSearch.trim().toLowerCase();
    return guides.filter((g) => {
      if (categoryFilter !== 'all' && g.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        g.title.toLowerCase().includes(q) ||
        g.summary.toLowerCase().includes(q) ||
        g.slug.toLowerCase().includes(q)
      );
    });
  }, [guides, categoryFilter, guideSearch]);

  const selectedGuide = useMemo(() => {
    return (
      filteredGuides.find((g) => g.id === selectedGuideId) ||
      filteredGuides[0] ||
      guides[0] ||
      null
    );
  }, [filteredGuides, selectedGuideId, guides]);

  const totalFieldStats = useMemo(() => {
    let totalFields = 0;
    let encryptedFields = 0;
    let relationKeys = 0;
    for (const t of DATABASE_TABLES) {
      totalFields += t.fields.length;
      for (const f of t.fields) {
        if (f.key === 'ENCRYPTED') encryptedFields += 1;
        if (f.key === 'FK' || f.key === 'PK') relationKeys += 1;
      }
    }
    return {
      tables: DATABASE_TABLES.length,
      totalFields,
      encryptedFields,
      relationKeys,
    };
  }, []);

  const selectedTable = useMemo(
    () =>
      DATABASE_TABLES.find((t) => t.tableName === selectedTableName) ?? DATABASE_TABLES[0],
    [selectedTableName],
  );

  const visibleTableFields = useMemo(() => {
    const q = fieldSearch.trim().toLowerCase();
    if (!q) return selectedTable.fields;
    return selectedTable.fields.filter(
      (f) =>
        f.name.toLowerCase().includes(q) ||
        f.sqlType.toLowerCase().includes(q) ||
        f.firestoreType.toLowerCase().includes(q) ||
        f.description.toLowerCase().includes(q),
    );
  }, [selectedTable, fieldSearch]);

  function openNewGuideModal() {
    if (!firebaseUser) {
      setAuthModalOpen(true);
      return;
    }
    setEditingGuideId(null);
    setEditorKey(`guide-new-${Date.now()}`);
    setFormTitle('');
    setFormSlug('');
    setFormCategory('editorial');
    setFormTargetRole('all');
    setFormSortOrder(guides.length + 1);
    setFormSummary('');
    setFormBody('<p>Tuliskan langkah-langkah panduan operasional redaksi di sini...</p>');
    setFormPublished(true);
    setModalOpen(true);
  }

  function openEditGuideModal(g: GuideDto) {
    setEditingGuideId(g.id);
    setEditorKey(`${g.id}-${g.updatedAt}`);
    setFormTitle(g.title);
    setFormSlug(g.slug);
    setFormCategory(g.category);
    setFormTargetRole(g.targetRole);
    setFormSortOrder(g.sortOrder);
    setFormSummary(g.summary);
    setFormBody(g.body);
    setFormPublished(g.isPublished);
    setModalOpen(true);
  }

  async function handleSaveGuide(e: React.FormEvent) {
    e.preventDefault();
    if (!firebaseUser || !firebaseUser.emailVerified) {
      setError('Autentikasi Firebase terverifikasi diperlukan untuk menyimpan panduan.');
      return;
    }
    setError('');
    setNotice('');
    setSavingGuide(true);
    try {
      const saved = await saveGuideToFirestore(editingGuideId, {
        title: formTitle,
        slug: formSlug || slugifyText(formTitle, 'panduan'),
        category: formCategory,
        summary: formSummary,
        body: formBody,
        targetRole: formTargetRole,
        sortOrder: formSortOrder,
        isPublished: formPublished,
      });
      setGuides((prev) => {
        const exists = prev.some((item) => item.id === saved.id);
        const next = exists
          ? prev.map((item) => (item.id === saved.id ? saved : item))
          : [...prev, saved];
        return next.sort((a, b) => a.sortOrder - b.sortOrder);
      });
      setSelectedGuideId(saved.id);
      setModalOpen(false);
      setNotice(`Panduan "${saved.title}" berhasil disimpan.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan panduan.');
    } finally {
      setSavingGuide(false);
    }
  }

  async function handleDeleteGuide(id: string) {
    if (!firebaseUser) return;
    setError('');
    setNotice('');
    try {
      await deleteGuideFromFirestore(id);
      setGuides((prev) => {
        const next = prev.filter((g) => g.id !== id);
        if (selectedGuideId === id) {
          setSelectedGuideId(next[0]?.id ?? '');
        }
        return next;
      });
      setNotice('Panduan berhasil dihapus.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghapus panduan.');
    }
  }

  const activeSqlText = sqlKind === 'seed' ? seedSqlText : schemaSqlText;
  const activeSqlFilename = sqlKind === 'seed' ? 'seed.sql' : 'schema.sql';

  async function handleCopySql() {
    if (!activeSqlText) return;
    try {
      await navigator.clipboard.writeText(activeSqlText);
      setCopiedSql(true);
      setTimeout(() => setCopiedSql(false), 2000);
    } catch {
      setError('Browser menolak akses clipboard. Silakan salin teks SQL secara manual.');
    }
  }

  function handleDownloadSql() {
    if (!activeSqlText) return;
    const blob = new Blob([activeSqlText], { type: 'application/sql;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = activeSqlFilename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  async function handleSeedFirestore() {
    if (!firebaseUser || !isBootAdmin) return;
    setError('');
    setNotice('');
    setSeedingFirestore(true);
    try {
      await seedInitialFirestoreIfEmpty(firebaseUser);
      await loadGuides();
      setNotice('Seed awal Cloud Firestore berhasil dijalankan (dokumen yang sudah ada tetap aman).');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menjalankan seed Firestore.');
    } finally {
      setSeedingFirestore(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-display font-bold text-slate-900 dark:text-slate-100">
            Laman Panduan, Field Database & Seed SQL
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Dokumentasi operasional redaksi, kamus field 15 entitas database, serta skrip DDL &amp; seed SQL idempoten.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {activeTab === 'guides' && (
            <button
              type="button"
              onClick={openNewGuideModal}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 transition-colors whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Tambah Panduan</span>
            </button>
          )}
          {activeTab === 'sql' && isBootAdmin && (
            <button
              type="button"
              disabled={seedingFirestore}
              onClick={() => void handleSeedFirestore()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50 transition-colors whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{seedingFirestore ? 'Menjalankan Seed...' : 'Jalankan Seed Firestore'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
        <button
          type="button"
          onClick={() => setActiveTab('guides')}
          className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg transition-colors ${
            activeTab === 'guides'
              ? 'bg-emerald-600 text-white'
              : 'bg-white dark:bg-[#111E21] text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/70'
          }`}
        >
          <BookMarked className="w-4 h-4" />
          <span>Panduan Redaksi ({guides.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('fields')}
          className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg transition-colors ${
            activeTab === 'fields'
              ? 'bg-emerald-600 text-white'
              : 'bg-white dark:bg-[#111E21] text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/70'
          }`}
        >
          <Database className="w-4 h-4" />
          <span>Field Database ({totalFieldStats.tables} Tabel)</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('sql')}
          className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg transition-colors ${
            activeTab === 'sql'
              ? 'bg-emerald-600 text-white'
              : 'bg-white dark:bg-[#111E21] text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/70'
          }`}
        >
          <FileCode2 className="w-4 h-4" />
          <span>Seed SQL &amp; Skema DDL</span>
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

      {/* TAB 1: PANDUAN REDAKSI */}
      {activeTab === 'guides' && (
        <div className="space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 bg-white dark:bg-[#111E21] border border-slate-200 dark:border-slate-800 rounded-xl p-4">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setCategoryFilter('all')}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors ${
                  categoryFilter === 'all'
                    ? 'bg-emerald-600 text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                Semua Topik
              </button>
              {(Object.keys(GUIDE_CATEGORY_LABELS) as GuideCategory[]).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(cat)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors ${
                    categoryFilter === cat
                      ? 'bg-emerald-600 text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  {GUIDE_CATEGORY_LABELS[cat]}
                </button>
              ))}
            </div>

            <div className="relative w-full md:w-64">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={guideSearch}
                onChange={(e) => setGuideSearch(e.target.value)}
                placeholder="Cari judul atau topik..."
                className="w-full pl-9 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Guide Index List */}
            <div className="bg-white dark:bg-[#111E21] border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2 h-fit">
              <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
                <h2 className="text-sm font-display font-semibold text-slate-900 dark:text-slate-100">
                  Daftar Panduan ({filteredGuides.length})
                </h2>
                {loadingGuides && (
                  <RefreshCw className="w-3.5 h-3.5 text-slate-400 animate-spin" />
                )}
              </div>

              {filteredGuides.length === 0 ? (
                <p className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                  Tidak ada panduan yang sesuai dengan filter.
                </p>
              ) : (
                <div className="space-y-1.5 max-h-[600px] overflow-y-auto pr-1">
                  {filteredGuides.map((g) => {
                    const isSelected = selectedGuide?.id === g.id;
                    return (
                      <button
                        key={g.id}
                        type="button"
                        onClick={() => setSelectedGuideId(g.id)}
                        className={`w-full text-left p-3 rounded-lg border transition-colors ${
                          isSelected
                            ? 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-500/40'
                            : 'bg-transparent border-transparent hover:bg-slate-50 dark:hover:bg-slate-800/50'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                            {GUIDE_CATEGORY_LABELS[g.category]}
                          </span>
                          <span className="text-[10px] font-mono text-slate-400">
                            #{g.sortOrder}
                          </span>
                        </div>
                        <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 mt-1 line-clamp-2">
                          {g.title}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 line-clamp-2">
                          {g.summary}
                        </p>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Guide Content Viewer */}
            <div className="lg:col-span-2 bg-white dark:bg-[#111E21] border border-slate-200 dark:border-slate-800 rounded-xl p-6">
              {selectedGuide ? (
                <article className="space-y-5">
                  <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 font-medium">
                          {GUIDE_CATEGORY_LABELS[selectedGuide.category]}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                          Target: {ROLE_LABELS[selectedGuide.targetRole] ?? selectedGuide.targetRole}
                        </span>
                        {!selectedGuide.isPublished && (
                          <span className="px-2 py-0.5 rounded bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300">
                            Draf Internal
                          </span>
                        )}
                      </div>
                      <h2 className="text-xl sm:text-2xl font-display font-bold text-slate-900 dark:text-slate-100">
                        {selectedGuide.title}
                      </h2>
                      {selectedGuide.summary && (
                        <p className="text-sm text-slate-600 dark:text-slate-300">
                          {selectedGuide.summary}
                        </p>
                      )}
                      <p className="text-xs text-slate-400 font-mono">
                        /panduan/{selectedGuide.slug} · Penyusun: {selectedGuide.authorName}
                      </p>
                    </div>

                    {canManageGuides && (
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => openEditGuideModal(selectedGuide)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteGuide(selectedGuide.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-red-200 dark:border-red-900 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Hapus</span>
                        </button>
                      </div>
                    )}
                  </div>

                  <SafeArticleBody html={selectedGuide.body} />
                </article>
              ) : (
                <div className="py-12 text-center text-sm text-slate-500">
                  Pilih salah satu panduan di sebelah kiri untuk membacanya.
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: FIELD DATABASE */}
      {activeTab === 'fields' && (
        <div className="space-y-5">
          {/* Summary Stats */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white dark:bg-[#111E21] border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <p className="text-xs text-slate-500 dark:text-slate-400">Total Entitas / Tabel</p>
              <p className="text-2xl font-display font-bold text-slate-900 dark:text-slate-100 mt-1 tabular-nums">
                {totalFieldStats.tables}
              </p>
            </div>
            <div className="bg-white dark:bg-[#111E21] border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <p className="text-xs text-slate-500 dark:text-slate-400">Total Kolom Terdefinisi</p>
              <p className="text-2xl font-display font-bold text-slate-900 dark:text-slate-100 mt-1 tabular-nums">
                {totalFieldStats.totalFields}
              </p>
            </div>
            <div className="bg-white dark:bg-[#111E21] border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <p className="text-xs text-slate-500 dark:text-slate-400">Kunci Relasi (PK &amp; FK)</p>
              <p className="text-2xl font-display font-bold text-emerald-600 dark:text-emerald-400 mt-1 tabular-nums">
                {totalFieldStats.relationKeys}
              </p>
            </div>
            <div className="bg-white dark:bg-[#111E21] border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <p className="text-xs text-slate-500 dark:text-slate-400">Field PII Terenkripsi</p>
              <p className="text-2xl font-display font-bold text-amber-600 dark:text-amber-400 mt-1 tabular-nums">
                {totalFieldStats.encryptedFields}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
            {/* Table Sidebar */}
            <div className="bg-white dark:bg-[#111E21] border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2 h-fit">
              <h2 className="text-sm font-display font-semibold text-slate-900 dark:text-slate-100 pb-2 border-b border-slate-100 dark:border-slate-800">
                Daftar Tabel SQL &amp; Koleksi
              </h2>
              <div className="space-y-1 max-h-[640px] overflow-y-auto pr-1">
                {DATABASE_TABLES.map((t) => {
                  const active = t.tableName === selectedTable.tableName;
                  return (
                    <button
                      key={t.tableName}
                      type="button"
                      onClick={() => setSelectedTableName(t.tableName)}
                      className={`w-full text-left px-3 py-2 rounded-lg transition-colors ${
                        active
                          ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-800/60 text-slate-700 dark:text-slate-300 border border-transparent'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-xs font-semibold truncate">
                          {t.tableName}
                        </span>
                        <span className="text-[11px] font-mono text-slate-400 shrink-0">
                          {t.fields.length}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                        {t.firestoreCollection}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Fields Detail Table */}
            <div className="lg:col-span-3 bg-white dark:bg-[#111E21] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-lg font-display font-bold text-slate-900 dark:text-slate-100">
                      {selectedTable.title}
                    </h2>
                    <span className="px-2 py-0.5 text-xs font-mono rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                      SQL: {selectedTable.tableName}
                    </span>
                    <span className="px-2 py-0.5 text-xs font-mono rounded bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300">
                      Firestore: {selectedTable.firestoreCollection}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    {selectedTable.description}
                  </p>
                </div>

                <div className="relative w-full sm:w-56 shrink-0">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={fieldSearch}
                    onChange={(e) => setFieldSearch(e.target.value)}
                    placeholder="Filter kolom..."
                    className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                      <th className="py-2.5 pr-3">Nama Field</th>
                      <th className="py-2.5 px-3">Tipe SQL</th>
                      <th className="py-2.5 px-3">Tipe &amp; Validasi Firestore</th>
                      <th className="py-2.5 px-3">Kunci / Wajib</th>
                      <th className="py-2.5 pl-3">Deskripsi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-xs">
                    {visibleTableFields.map((field) => (
                      <tr key={field.name} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                        <td className="py-2.5 pr-3 font-mono font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                          {field.name}
                        </td>
                        <td className="py-2.5 px-3 font-mono text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                          {field.sqlType}
                        </td>
                        <td className="py-2.5 px-3 font-mono text-slate-600 dark:text-slate-300">
                          {field.firestoreType}
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <div className="flex items-center gap-1.5">
                            {field.key === 'PK' && (
                              <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 text-[10px] font-mono font-semibold rounded bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300">
                                <KeyRound className="w-2.5 h-2.5" />
                                PK
                              </span>
                            )}
                            {field.key === 'FK' && (
                              <span className="px-1.5 py-0.5 text-[10px] font-mono font-semibold rounded bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300">
                                FK
                              </span>
                            )}
                            {field.key === 'UNIQUE' && (
                              <span className="px-1.5 py-0.5 text-[10px] font-mono font-semibold rounded bg-violet-50 dark:bg-violet-950/60 text-violet-700 dark:text-violet-300">
                                UNIQUE
                              </span>
                            )}
                            {field.key === 'ENCRYPTED' && (
                              <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 text-[10px] font-mono font-semibold rounded bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300">
                                <Lock className="w-2.5 h-2.5" />
                                AES-GCM
                              </span>
                            )}
                            <span
                              className={`px-1.5 py-0.5 text-[10px] rounded ${
                                field.required
                                  ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 font-medium'
                                  : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                              }`}
                            >
                              {field.required ? 'Wajib' : 'Opsional'}
                            </span>
                          </div>
                        </td>
                        <td className="py-2.5 pl-3 text-slate-600 dark:text-slate-300">
                          {field.description}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: SEED SQL & SKEMA DDL */}
      {activeTab === 'sql' && (
        <div className="bg-white dark:bg-[#111E21] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setSqlKind('seed')}
                className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-colors ${
                  sqlKind === 'seed'
                    ? 'bg-slate-900 dark:bg-emerald-600 text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                }`}
              >
                database/seed.sql (Data Awal)
              </button>
              <button
                type="button"
                onClick={() => setSqlKind('schema')}
                className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-colors ${
                  sqlKind === 'schema'
                    ? 'bg-slate-900 dark:bg-emerald-600 text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                }`}
              >
                database/schema.sql (Skema DDL)
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void handleCopySql()}
                disabled={!activeSqlText}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50"
              >
                {copiedSql ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Tersalin</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Salin SQL</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={handleDownloadSql}
                disabled={!activeSqlText}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-slate-900 dark:bg-slate-800 text-white hover:bg-slate-800 disabled:opacity-50"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Unduh {activeSqlFilename}</span>
              </button>
            </div>
          </div>

          <p className="text-xs text-slate-500 dark:text-slate-400">
            {sqlKind === 'seed'
              ? 'Skrip seed SQL idempoten (ON CONFLICT DO NOTHING) berisi 5 peran RBAC, 5 akun jurnalis beserta PII terenkripsi, 6 rubrik berita, 4 artikel, 3 halaman statis, 5 panduan operasional, 5 aset galeri, dan 2 slot iklan.'
              : 'Definisi DDL SQL relasional untuk 15 tabel inti lengkap dengan Primary Key, Foreign Key, CHECK constraints, JSONB metadata, serta indeks pencarian.'}
          </p>

          <div className="rounded-xl border border-slate-800 bg-[#0B1416] overflow-hidden">
            <div className="px-4 py-2 bg-[#112124] border-b border-slate-800 flex items-center justify-between text-[11px] font-mono text-slate-400">
              <span>database/{activeSqlFilename}</span>
              <span>{activeSqlText ? `${activeSqlText.split('\n').length} baris` : 'Memuat...'}</span>
            </div>
            <pre className="p-4 text-xs font-mono text-emerald-100/90 overflow-x-auto max-h-[580px] overflow-y-auto leading-relaxed">
              {loadingSql ? '-- Memuat skrip SQL...' : activeSqlText || '-- Berkas SQL kosong.'}
            </pre>
          </div>
        </div>
      )}

      {/* MODAL TAMBAH / EDIT PANDUAN */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
          onClick={() => setModalOpen(false)}
        >
          <div
            className="bg-white dark:bg-[#111E21] border border-slate-200 dark:border-slate-800 rounded-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-4 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <h2 className="text-lg font-display font-bold text-slate-900 dark:text-slate-100">
                {editingGuideId ? 'Sunting Panduan' : 'Tambah Panduan Baru'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Tutup modal panduan"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={(e) => void handleSaveGuide(e)} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Judul Panduan
                  </label>
                  <input
                    type="text"
                    required
                    value={formTitle}
                    onChange={(e) => {
                      setFormTitle(e.target.value);
                      if (!editingGuideId) {
                        setFormSlug(slugifyText(e.target.value, 'panduan'));
                      }
                    }}
                    placeholder="Contoh: Standar Verifikasi Fakta Redaksi"
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Slug Panduan
                  </label>
                  <input
                    type="text"
                    required
                    value={formSlug}
                    onChange={(e) => setFormSlug(slugifyText(e.target.value, 'panduan'))}
                    className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Kategori
                  </label>
                  <select
                    value={formCategory}
                    onChange={(e) => setFormCategory(e.target.value as GuideCategory)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                  >
                    {(Object.keys(GUIDE_CATEGORY_LABELS) as GuideCategory[]).map((cat) => (
                      <option key={cat} value={cat}>
                        {GUIDE_CATEGORY_LABELS[cat]}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Target Peran
                  </label>
                  <select
                    value={formTargetRole}
                    onChange={(e) => setFormTargetRole(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                  >
                    <option value="all">Semua Peran</option>
                    <option value="super_admin">Super Admin</option>
                    <option value="managing_editor">Managing Editor</option>
                    <option value="senior_journalist">Senior Journalist</option>
                    <option value="contributor">Contributor</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Urutan Tampil
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={1000}
                    value={formSortOrder}
                    onChange={(e) => setFormSortOrder(Number(e.target.value) || 0)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Ringkasan Singkat
                </label>
                <input
                  type="text"
                  value={formSummary}
                  onChange={(e) => setFormSummary(e.target.value)}
                  placeholder="Deskripsi singkat topik panduan..."
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                />
              </div>

              <div>
                <span className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Konten Panduan
                </span>
                <WysiwygEditor
                  editorKey={editorKey}
                  value={formBody}
                  onChange={setFormBody}
                  placeholder="Tulis isi panduan secara terstruktur..."
                />
              </div>

              <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-slate-800">
                <label className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formPublished}
                    onChange={(e) => setFormPublished(e.target.checked)}
                    className="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500"
                  />
                  <span>Terbitkan untuk seluruh tim redaksi</span>
                </label>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setModalOpen(false)}
                    className="px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={savingGuide}
                    className="px-4 py-2 text-xs font-medium rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50"
                  >
                    {savingGuide ? 'Menyimpan...' : 'Simpan Panduan'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
