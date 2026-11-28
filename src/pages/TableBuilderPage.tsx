import React, { useMemo, useState } from 'react';
import {
  Check,
  Code2,
  Columns,
  Copy,
  FileEdit,
  Minus,
  Plus,
  RotateCcw,
  Rows,
} from 'lucide-react';
import { SafeArticleBody } from '../components/SafeArticleBody';
import {
  buildSanitizedTableHtml,
  buildTablePlainText,
  createTableGrid,
  resizeTableGrid,
} from '../lib/tableBuilder';
import type { RoutePath } from '../types/editorial';

interface TableBuilderPageProps {
  onNavigate?: (path: RoutePath) => void;
}

const PRESETS: {
  id: string;
  label: string;
  caption: string;
  hasHeaderRow: boolean;
  grid: string[][];
}[] = [
  {
    id: 'comparison',
    label: 'Perbandingan Data',
    caption: 'Perbandingan Indikator Kinerja Media 2026',
    hasHeaderRow: true,
    grid: [
      ['Indikator', 'Q1 2026', 'Q2 2026', 'Perubahan'],
      ['Pembaca Aktif', '184.000', '242.500', '+31,8%'],
      ['Durasi Baca', '3m 40d', '4m 18d', '+17,3%'],
      ['Artikel Terbit', '128', '164', '+28,1%'],
    ],
  },
  {
    id: 'schedule',
    label: 'Jadwal Redaksi',
    caption: 'Jadwal Piket & Rapat Redaksi Mingguan',
    hasHeaderRow: true,
    grid: [
      ['Hari', 'Fokus Rubrik', 'Penanggung Jawab', 'Deadline'],
      ['Senin', 'Breaking News & Kebijakan', 'Desk Nasional', '16:00 WIB'],
      ['Rabu', 'Teknologi & Keamanan Data', 'Desk Tekno', '15:00 WIB'],
      ['Jumat', 'Liputan Investigasi Akhir Pekan', 'Tim Khusus', '14:00 WIB'],
    ],
  },
  {
    id: 'budget',
    label: 'Ringkasan Anggaran',
    caption: 'Alokasi Biaya Produksi Liputan Lapangan',
    hasHeaderRow: true,
    grid: [
      ['Komponen Biaya', 'Estimasi', 'Keterangan'],
      ['Riset & Verifikasi Data', 'Rp 4.500.000', 'Audit dokumen publik'],
      ['Dokumentasi Foto & Video', 'Rp 3.200.000', 'Liputan dua kota'],
      ['Infografis & Tabel Interaktif', 'Rp 2.100.000', 'Visualisasi naskah'],
    ],
  },
];

async function copyRichTableToClipboard(html: string, plainText: string): Promise<'rich' | 'fallback'> {
  if (typeof navigator !== 'undefined' && navigator.clipboard && typeof ClipboardItem !== 'undefined') {
    try {
      const htmlBlob = new Blob([html], { type: 'text/html' });
      const textBlob = new Blob([plainText], { type: 'text/plain' });
      await navigator.clipboard.write([
        new ClipboardItem({
          'text/html': htmlBlob,
          'text/plain': textBlob,
        }),
      ]);
      return 'rich';
    } catch {
      // Fall back to DOM selection copy or plain clipboard text
    }
  }

  // DOM selection copy fallback (works cleanly when ClipboardItem permission is unavailable)
  const tempHost = document.createElement('div');
  tempHost.setAttribute('contenteditable', 'true');
  tempHost.style.position = 'fixed';
  tempHost.style.left = '-9999px';
  tempHost.style.top = '0';
  tempHost.innerHTML = html;
  document.body.appendChild(tempHost);

  try {
    const selection = window.getSelection();
    const range = document.createRange();
    range.selectNodeContents(tempHost);
    selection?.removeAllRanges();
    selection?.addRange(range);
    const copied = document.execCommand('copy');
    selection?.removeAllRanges();
    if (copied) return 'rich';
  } finally {
    document.body.removeChild(tempHost);
  }

  if (typeof navigator !== 'undefined' && navigator.clipboard) {
    await navigator.clipboard.writeText(html);
  }
  return 'fallback';
}

export function TableBuilderPage({ onNavigate }: TableBuilderPageProps) {
  const [caption, setCaption] = useState('Perbandingan Indikator Kinerja Media 2026');
  const [hasHeaderRow, setHasHeaderRow] = useState(true);
  const [grid, setGrid] = useState<string[][]>(() => PRESETS[0].grid.map((r) => [...r]));
  const [showCode, setShowCode] = useState(false);
  const [copyStatus, setCopyStatus] = useState<'idle' | 'rich' | 'html'>('idle');
  const [notice, setNotice] = useState('');

  const rowCount = grid.length;
  const colCount = grid[0]?.length ?? 1;

  const tableHtml = useMemo(
    () => buildSanitizedTableHtml({ caption, hasHeaderRow, grid }),
    [caption, hasHeaderRow, grid],
  );
  const tablePlain = useMemo(() => buildTablePlainText(grid), [grid]);

  function updateCell(rIdx: number, cIdx: number, value: string) {
    setGrid((prev) =>
      prev.map((row, r) => (r === rIdx ? row.map((cell, c) => (c === cIdx ? value : cell)) : row)),
    );
  }

  function addRow() {
    setGrid((prev) => resizeTableGrid(prev, prev.length + 1, prev[0]?.length ?? 1));
  }

  function removeRow() {
    if (rowCount <= 1) return;
    setGrid((prev) => resizeTableGrid(prev, prev.length - 1, prev[0]?.length ?? 1));
  }

  function addColumn() {
    setGrid((prev) => resizeTableGrid(prev, prev.length, (prev[0]?.length ?? 1) + 1));
  }

  function removeColumn() {
    if (colCount <= 1) return;
    setGrid((prev) => resizeTableGrid(prev, prev.length, (prev[0]?.length ?? 1) - 1));
  }

  function applyPreset(presetId: string) {
    const found = PRESETS.find((p) => p.id === presetId);
    if (!found) return;
    setCaption(found.caption);
    setHasHeaderRow(found.hasHeaderRow);
    setGrid(found.grid.map((r) => [...r]));
    setNotice(`Template "${found.label}" dimuat.`);
  }

  function resetEmptyGrid() {
    setCaption('');
    setHasHeaderRow(true);
    setGrid(createTableGrid(3, 3));
    setNotice('Grid direset ke 3 baris × 3 kolom.');
  }

  async function handleCopyRichTable() {
    if (!tableHtml) return;
    await copyRichTableToClipboard(tableHtml, tablePlain);
    setCopyStatus('rich');
    setNotice(
      'Tabel berhasil disalin! Buka Editor Berita atau Pages lalu tempel (Ctrl+V / Cmd+V) langsung di dalam area konten.',
    );
    window.setTimeout(() => setCopyStatus('idle'), 3500);
  }

  async function handleCopyRawHtml() {
    if (!tableHtml) return;
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      await navigator.clipboard.writeText(tableHtml);
    }
    setCopyStatus('html');
    setNotice('Kode HTML <table> berhasil disalin untuk ditempel di mode sumber HTML.');
    window.setTimeout(() => setCopyStatus('idle'), 3500);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-display font-bold text-slate-900 dark:text-slate-100">
            Penyusun Tabel Artikel (Table Builder)
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Susun tabel data terstruktur dengan rapi, salin ke clipboard, lalu tempel langsung ke Editor Post atau Pages.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void handleCopyRichTable()}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 whitespace-nowrap"
          >
            {copyStatus === 'rich' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copyStatus === 'rich' ? 'Tabel Disalin' : 'Salin Tabel (Siap Tempel di Editor)'}</span>
          </button>
          <button
            type="button"
            onClick={() => void handleCopyRawHtml()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <Code2 className="w-3.5 h-3.5" />
            <span>{copyStatus === 'html' ? 'HTML Disalin' : 'Salin Kode HTML'}</span>
          </button>
          {onNavigate && (
            <button
              type="button"
              onClick={() => onNavigate('/apps/editor')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-slate-900 dark:bg-slate-800 text-white hover:bg-slate-800 whitespace-nowrap"
            >
              <FileEdit className="w-3.5 h-3.5" />
              <span>Buka Editor Post</span>
            </button>
          )}
        </div>
      </div>

      {notice && (
        <div className="px-4 py-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-900 text-sm text-emerald-700 dark:text-emerald-300">
          {notice}
        </div>
      )}

      {/* Controls & Presets */}
      <div className="bg-white dark:bg-[#111E21] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Template cepat:</span>
            {PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => applyPreset(preset.id)}
                className="px-2.5 py-1 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-emerald-500 hover:text-emerald-600 transition-colors"
              >
                {preset.label}
              </button>
            ))}
            <button
              type="button"
              onClick={resetEmptyGrid}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Reset 3×3</span>
            </button>
          </div>

          <span className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
            Dimensi: {rowCount} baris × {colCount} kolom
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-end">
          <div>
            <label htmlFor="tb-caption" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Judul / Keterangan Tabel (Opsional)
            </label>
            <input
              id="tb-caption"
              type="text"
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              placeholder="Contoh: Perbandingan Harga Pangan Nasional"
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
            />
          </div>

          <label className="flex items-center gap-2.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/50 cursor-pointer">
            <input
              id="tb-header-row"
              type="checkbox"
              checked={hasHeaderRow}
              onChange={(e) => setHasHeaderRow(e.target.checked)}
              className="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500"
            />
            <span className="text-xs font-medium text-slate-700 dark:text-slate-200">
              Baris pertama sebagai Header (&lt;thead&gt;)
            </span>
          </label>

          <div className="flex flex-wrap items-center gap-2 lg:justify-end">
            <div className="inline-flex items-center rounded-lg border border-slate-200 dark:border-slate-700 overflow-hidden">
              <span className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-r border-slate-200 dark:border-slate-700">
                <Rows className="w-3.5 h-3.5" />
                Baris
              </span>
              <button
                type="button"
                onClick={removeRow}
                disabled={rowCount <= 1}
                aria-label="Hapus baris"
                className="px-2 py-1.5 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={addRow}
                disabled={rowCount >= 30}
                aria-label="Tambah baris"
                className="px-2 py-1.5 text-emerald-600 dark:text-emerald-400 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 border-l border-slate-200 dark:border-slate-700"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="inline-flex items-center rounded-lg border border-slate-200 dark:border-slate-700 overflow-hidden">
              <span className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-r border-slate-200 dark:border-slate-700">
                <Columns className="w-3.5 h-3.5" />
                Kolom
              </span>
              <button
                type="button"
                onClick={removeColumn}
                disabled={colCount <= 1}
                aria-label="Hapus kolom"
                className="px-2 py-1.5 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={addColumn}
                disabled={colCount >= 12}
                aria-label="Tambah kolom"
                className="px-2 py-1.5 text-emerald-600 dark:text-emerald-400 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 border-l border-slate-200 dark:border-slate-700"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* Editable Grid Matrix */}
        <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
          <table className="w-full border-collapse">
            <tbody>
              {grid.map((row, rIdx) => {
                const isHeader = hasHeaderRow && rIdx === 0;
                return (
                  <tr
                    key={`r-${rIdx}`}
                    className={
                      isHeader
                        ? 'bg-emerald-50/70 dark:bg-emerald-950/30 border-b border-slate-200 dark:border-slate-700'
                        : 'border-b border-slate-200 dark:border-slate-800 last:border-b-0'
                    }
                  >
                    <td className="w-10 px-2 py-2 text-center text-[11px] font-mono text-slate-400 bg-slate-50 dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 select-none">
                      {isHeader ? 'HDR' : rIdx + (hasHeaderRow ? 0 : 1)}
                    </td>
                    {row.map((cell, cIdx) => (
                      <td
                        key={`c-${rIdx}-${cIdx}`}
                        className="p-1.5 border-r border-slate-200 dark:border-slate-800 last:border-r-0 min-w-[140px]"
                      >
                        <input
                          type="text"
                          value={cell}
                          aria-label={`Sel baris ${rIdx + 1} kolom ${cIdx + 1}`}
                          onChange={(e) => updateCell(rIdx, cIdx, e.target.value)}
                          placeholder={isHeader ? `Header ${cIdx + 1}` : `Sel ${rIdx + 1}.${cIdx + 1}`}
                          className={`w-full px-2.5 py-1.5 text-sm rounded border border-transparent focus:border-emerald-500 focus:bg-white dark:focus:bg-slate-900 focus:outline-none bg-transparent ${
                            isHeader
                              ? 'font-semibold text-slate-900 dark:text-slate-100'
                              : 'text-slate-700 dark:text-slate-300'
                          }`}
                        />
                      </td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Live Preview & HTML Output */}
      <div className="bg-white dark:bg-[#111E21] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-display font-semibold text-slate-900 dark:text-slate-100">
              Pratinjau Tampilan di Artikel
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Beginilah tampilan tabel setelah Anda tempel ke Editor Berita atau Halaman Statis.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowCode((s) => !s)}
            className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            {showCode ? 'Sembunyikan Kode HTML' : 'Lihat Kode HTML'}
          </button>
        </div>

        <SafeArticleBody html={tableHtml} />

        {showCode && (
          <pre className="p-3.5 rounded-lg bg-slate-950 text-emerald-300 font-mono text-xs overflow-x-auto leading-relaxed">
            {tableHtml}
          </pre>
        )}
      </div>
    </div>
  );
}
