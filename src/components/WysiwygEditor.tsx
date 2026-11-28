import React, { useEffect, useRef, useState } from 'react';
import {
  Bold,
  Code,
  Heading2,
  Heading3,
  ImagePlus,
  Italic,
  Link2,
  List,
  ListOrdered,
  Minus,
  Pilcrow,
  Quote,
  Redo2,
  RemoveFormatting,
  Strikethrough,
  Underline,
  Undo2,
} from 'lucide-react';
import {
  getPlainTextStats,
  isSafeClientAssetUrl,
  isSafeClientHref,
  sanitizeClientHtml,
} from '../lib/sanitizeClientHtml';

interface WysiwygEditorProps {
  editorKey: string;
  value: string;
  onChange: (nextHtml: string) => void;
  onUploadInlineImage?: (file: File) => Promise<string | null>;
  placeholder?: string;
}

export function WysiwygEditor({
  editorKey,
  value,
  onChange,
  onUploadInlineImage,
  placeholder = 'Tulis laporan lengkap, analisis mendalam, atau liputan berita di sini...',
}: WysiwygEditorProps) {
  const surfaceRef = useRef<HTMLDivElement | null>(null);
  const inlineFileInputRef = useRef<HTMLInputElement | null>(null);
  const savedRangeRef = useRef<Range | null>(null);

  const [sourceMode, setSourceMode] = useState(false);
  const [linkPopoverOpen, setLinkPopoverOpen] = useState(false);
  const [linkUrlInput, setLinkUrlInput] = useState('https://');
  const [imagePopoverOpen, setImagePopoverOpen] = useState(false);
  const [imageUrlInput, setImageUrlInput] = useState('');
  const [uploadingInline, setUploadingInline] = useState(false);
  const [toolbarError, setToolbarError] = useState('');
  const [activeFormats, setActiveFormats] = useState<{
    bold: boolean;
    italic: boolean;
    underline: boolean;
    strike: boolean;
    ul: boolean;
    ol: boolean;
    block: string;
  }>({
    bold: false,
    italic: false,
    underline: false,
    strike: false,
    ul: false,
    ol: false,
    block: 'p',
  });

  // Sync external article load only when editorKey changes so typing cursor never jumps
  useEffect(() => {
    if (!sourceMode && surfaceRef.current) {
      const clean = sanitizeClientHtml(value);
      if (surfaceRef.current.innerHTML !== clean) {
        surfaceRef.current.innerHTML = clean;
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editorKey, sourceMode]);

  function refreshActiveFormats() {
    try {
      const block = String(document.queryCommandValue('formatBlock') || 'p')
        .replace(/[<>]/g, '')
        .toLowerCase();
      setActiveFormats({
        bold: document.queryCommandState('bold'),
        italic: document.queryCommandState('italic'),
        underline: document.queryCommandState('underline'),
        strike: document.queryCommandState('strikeThrough'),
        ul: document.queryCommandState('insertUnorderedList'),
        ol: document.queryCommandState('insertOrderedList'),
        block,
      });
    } catch {
      // Ignore queryCommandState exceptions on detached selections
    }
  }

  function saveSelection() {
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0 && surfaceRef.current) {
      const range = sel.getRangeAt(0);
      if (surfaceRef.current.contains(range.commonAncestorContainer)) {
        savedRangeRef.current = range.cloneRange();
      }
    }
  }

  function restoreSelection() {
    if (surfaceRef.current) {
      surfaceRef.current.focus();
    }
    const sel = window.getSelection();
    if (sel && savedRangeRef.current) {
      sel.removeAllRanges();
      sel.addRange(savedRangeRef.current);
    }
  }

  function emitSurfaceHtml() {
    if (!surfaceRef.current) return;
    const raw = surfaceRef.current.innerHTML;
    const clean = sanitizeClientHtml(raw);
    onChange(clean);
    refreshActiveFormats();
  }

  function runCommand(command: string, commandValue?: string) {
    if (sourceMode) return;
    setToolbarError('');
    if (surfaceRef.current) {
      surfaceRef.current.focus();
    }
    document.execCommand(command, false, commandValue);
    emitSurfaceHtml();
  }

  function insertInlineCode() {
    if (sourceMode || !surfaceRef.current) return;
    surfaceRef.current.focus();
    const sel = window.getSelection();
    const selectedText = sel && sel.toString().trim() ? sel.toString() : 'kode';
    const safeEscaped = selectedText
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
    document.execCommand('insertHTML', false, `<code>${safeEscaped}</code>&nbsp;`);
    emitSurfaceHtml();
  }

  function openLinkDialog() {
    saveSelection();
    setImagePopoverOpen(false);
    setToolbarError('');
    setLinkUrlInput('https://');
    setLinkPopoverOpen((prev) => !prev);
  }

  function applyLink(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = linkUrlInput.trim();
    if (!isSafeClientHref(trimmed)) {
      setToolbarError('URL tautan harus diawali https://, http://, atau /.');
      return;
    }
    restoreSelection();
    const sel = window.getSelection();
    if (sel && sel.toString().trim().length > 0) {
      document.execCommand('createLink', false, trimmed);
    } else {
      const safeHref = trimmed.replace(/"/g, '&quot;');
      document.execCommand(
        'insertHTML',
        false,
        `<a href="${safeHref}" target="_blank" rel="noopener noreferrer">${safeHref}</a> `,
      );
    }
    emitSurfaceHtml();
    setLinkPopoverOpen(false);
    setToolbarError('');
  }

  function openImageDialog() {
    saveSelection();
    setLinkPopoverOpen(false);
    setToolbarError('');
    setImageUrlInput('');
    setImagePopoverOpen((prev) => !prev);
  }

  function insertImageUrl(url: string) {
    if (!isSafeClientAssetUrl(url)) {
      setToolbarError('URL gambar tidak valid. Gunakan gambar hasil unggahan atau tautan https://.');
      return;
    }
    restoreSelection();
    const safeSrc = url.trim().replace(/"/g, '&quot;');
    document.execCommand(
      'insertHTML',
      false,
      `<img src="${safeSrc}" alt="Ilustrasi artikel" /><p></p>`,
    );
    emitSurfaceHtml();
    setImagePopoverOpen(false);
    setToolbarError('');
  }

  async function handleInlineFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !onUploadInlineImage) return;
    setUploadingInline(true);
    setToolbarError('');
    try {
      const uploadedUrl = await onUploadInlineImage(file);
      if (uploadedUrl) {
        insertImageUrl(uploadedUrl);
      }
    } finally {
      setUploadingInline(false);
    }
  }

  function handlePaste(e: React.ClipboardEvent<HTMLDivElement>) {
    e.preventDefault();
    surfaceRef.current?.focus();
    const htmlData = e.clipboardData.getData('text/html');
    const textData = e.clipboardData.getData('text/plain');
    if (htmlData) {
      const clean = sanitizeClientHtml(htmlData);
      const htmlToInsert = clean.includes('<table') && !clean.endsWith('</p>') ? `${clean}<p><br /></p>` : clean;
      const inserted = document.execCommand('insertHTML', false, htmlToInsert);
      if (!inserted && surfaceRef.current) {
        surfaceRef.current.innerHTML = `${surfaceRef.current.innerHTML}${htmlToInsert}`;
      }
    } else if (textData) {
      const inserted = document.execCommand('insertText', false, textData);
      if (!inserted && surfaceRef.current) {
        surfaceRef.current.textContent = `${surfaceRef.current.textContent ?? ''}${textData}`;
      }
    }
    emitSurfaceHtml();
  }

  const stats = getPlainTextStats(value);
  const isEmpty = stats.chars === 0;

  const btnBase =
    'p-1.5 rounded-md text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors disabled:opacity-40';
  const btnActive =
    'p-1.5 rounded-md bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800';

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 overflow-hidden focus-within:ring-2 focus-within:ring-emerald-500">
      {/* Formatting Toolbar */}
      <div
        role="toolbar"
        aria-label="Toolbar Editor WYSIWYG"
        className="flex flex-wrap items-center gap-1 px-3 py-2 border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/90"
      >
        <button
          type="button"
          disabled={sourceMode}
          aria-label="Paragraf normal"
          title="Paragraf (P)"
          aria-pressed={activeFormats.block === 'p' || activeFormats.block === 'div'}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => runCommand('formatBlock', 'p')}
          className={activeFormats.block === 'p' ? btnActive : btnBase}
        >
          <Pilcrow className="w-4 h-4" />
        </button>
        <button
          type="button"
          disabled={sourceMode}
          aria-label="Heading 2"
          title="Subjudul Besar (H2)"
          aria-pressed={activeFormats.block === 'h2'}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => runCommand('formatBlock', 'h2')}
          className={activeFormats.block === 'h2' ? btnActive : btnBase}
        >
          <Heading2 className="w-4 h-4" />
        </button>
        <button
          type="button"
          disabled={sourceMode}
          aria-label="Heading 3"
          title="Subjudul Sedang (H3)"
          aria-pressed={activeFormats.block === 'h3'}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => runCommand('formatBlock', 'h3')}
          className={activeFormats.block === 'h3' ? btnActive : btnBase}
        >
          <Heading3 className="w-4 h-4" />
        </button>

        <span className="w-px h-5 bg-slate-200 dark:bg-slate-700 mx-1" aria-hidden="true" />

        <button
          type="button"
          disabled={sourceMode}
          aria-label="Tebal (Bold)"
          title="Tebal"
          aria-pressed={activeFormats.bold}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => runCommand('bold')}
          className={activeFormats.bold ? btnActive : btnBase}
        >
          <Bold className="w-4 h-4" />
        </button>
        <button
          type="button"
          disabled={sourceMode}
          aria-label="Miring (Italic)"
          title="Miring"
          aria-pressed={activeFormats.italic}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => runCommand('italic')}
          className={activeFormats.italic ? btnActive : btnBase}
        >
          <Italic className="w-4 h-4" />
        </button>
        <button
          type="button"
          disabled={sourceMode}
          aria-label="Garis Bawah (Underline)"
          title="Garis Bawah"
          aria-pressed={activeFormats.underline}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => runCommand('underline')}
          className={activeFormats.underline ? btnActive : btnBase}
        >
          <Underline className="w-4 h-4" />
        </button>
        <button
          type="button"
          disabled={sourceMode}
          aria-label="Coret (Strikethrough)"
          title="Coret"
          aria-pressed={activeFormats.strike}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => runCommand('strikeThrough')}
          className={activeFormats.strike ? btnActive : btnBase}
        >
          <Strikethrough className="w-4 h-4" />
        </button>
        <button
          type="button"
          disabled={sourceMode}
          aria-label="Kode Sebaris"
          title="Kode Sebaris"
          onMouseDown={(e) => e.preventDefault()}
          onClick={insertInlineCode}
          className={btnBase}
        >
          <Code className="w-4 h-4" />
        </button>

        <span className="w-px h-5 bg-slate-200 dark:bg-slate-700 mx-1" aria-hidden="true" />

        <button
          type="button"
          disabled={sourceMode}
          aria-label="Daftar Poin"
          title="Daftar Poin"
          aria-pressed={activeFormats.ul}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => runCommand('insertUnorderedList')}
          className={activeFormats.ul ? btnActive : btnBase}
        >
          <List className="w-4 h-4" />
        </button>
        <button
          type="button"
          disabled={sourceMode}
          aria-label="Daftar Bernomor"
          title="Daftar Bernomor"
          aria-pressed={activeFormats.ol}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => runCommand('insertOrderedList')}
          className={activeFormats.ol ? btnActive : btnBase}
        >
          <ListOrdered className="w-4 h-4" />
        </button>
        <button
          type="button"
          disabled={sourceMode}
          aria-label="Kutipan (Blockquote)"
          title="Kutipan Redaksi"
          aria-pressed={activeFormats.block === 'blockquote'}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => runCommand('formatBlock', 'blockquote')}
          className={activeFormats.block === 'blockquote' ? btnActive : btnBase}
        >
          <Quote className="w-4 h-4" />
        </button>
        <button
          type="button"
          disabled={sourceMode}
          aria-label="Garis Pemisah"
          title="Garis Pemisah"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => runCommand('insertHorizontalRule')}
          className={btnBase}
        >
          <Minus className="w-4 h-4" />
        </button>

        <span className="w-px h-5 bg-slate-200 dark:bg-slate-700 mx-1" aria-hidden="true" />

        <button
          type="button"
          disabled={sourceMode}
          aria-label="Sisipkan Tautan"
          title="Sisipkan Tautan"
          aria-expanded={linkPopoverOpen}
          onMouseDown={(e) => e.preventDefault()}
          onClick={openLinkDialog}
          className={linkPopoverOpen ? btnActive : btnBase}
        >
          <Link2 className="w-4 h-4" />
        </button>
        <button
          type="button"
          disabled={sourceMode}
          aria-label="Sisipkan Gambar Dalam Artikel"
          title="Sisipkan Gambar"
          aria-expanded={imagePopoverOpen}
          onMouseDown={(e) => e.preventDefault()}
          onClick={openImageDialog}
          className={imagePopoverOpen ? btnActive : btnBase}
        >
          <ImagePlus className="w-4 h-4" />
        </button>

        <span className="w-px h-5 bg-slate-200 dark:bg-slate-700 mx-1" aria-hidden="true" />

        <button
          type="button"
          disabled={sourceMode}
          aria-label="Urungkan (Undo)"
          title="Undo"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => runCommand('undo')}
          className={btnBase}
        >
          <Undo2 className="w-4 h-4" />
        </button>
        <button
          type="button"
          disabled={sourceMode}
          aria-label="Ulangi (Redo)"
          title="Redo"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => runCommand('redo')}
          className={btnBase}
        >
          <Redo2 className="w-4 h-4" />
        </button>
        <button
          type="button"
          disabled={sourceMode}
          aria-label="Bersihkan Format"
          title="Bersihkan Format"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => runCommand('removeFormat')}
          className={btnBase}
        >
          <RemoveFormatting className="w-4 h-4" />
        </button>

        <div className="ml-auto flex items-center gap-1">
          <button
            type="button"
            onClick={() => {
              setLinkPopoverOpen(false);
              setImagePopoverOpen(false);
              setToolbarError('');
              setSourceMode((prev) => !prev);
            }}
            className={`px-2.5 py-1 text-xs font-medium rounded-md border transition-colors ${
              sourceMode
                ? 'bg-slate-900 text-white border-slate-900 dark:bg-slate-100 dark:text-slate-900'
                : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            {sourceMode ? 'Mode Visual' : 'HTML'}
          </button>
        </div>
      </div>

      {/* Inline Link Popover */}
      {linkPopoverOpen && !sourceMode && (
        <form
          onSubmit={applyLink}
          className="flex flex-wrap items-center gap-2 px-3 py-2 bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-700"
        >
          <label htmlFor="wysiwyg-link-url" className="text-xs font-medium text-slate-700 dark:text-slate-300">
            URL Tautan:
          </label>
          <input
            id="wysiwyg-link-url"
            type="url"
            value={linkUrlInput}
            onChange={(e) => setLinkUrlInput(e.target.value)}
            placeholder="https://haze.press/..."
            className="flex-1 min-w-[200px] px-2.5 py-1 text-xs rounded-md border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900"
          />
          <button
            type="submit"
            className="px-2.5 py-1 text-xs font-medium rounded-md bg-emerald-600 text-white hover:bg-emerald-700"
          >
            Sisipkan
          </button>
          <button
            type="button"
            onClick={() => setLinkPopoverOpen(false)}
            className="px-2.5 py-1 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-600 text-slate-600 dark:text-slate-300"
          >
            Batal
          </button>
        </form>
      )}

      {/* Inline Image Popover */}
      {imagePopoverOpen && !sourceMode && (
        <div className="flex flex-wrap items-center gap-2 px-3 py-2 bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-700">
          <label htmlFor="wysiwyg-img-url" className="text-xs font-medium text-slate-700 dark:text-slate-300">
            URL Gambar:
          </label>
          <input
            id="wysiwyg-img-url"
            type="text"
            value={imageUrlInput}
            onChange={(e) => setImageUrlInput(e.target.value)}
            placeholder="https://... atau /uploads/..."
            className="flex-1 min-w-[180px] px-2.5 py-1 text-xs rounded-md border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900"
          />
          <button
            type="button"
            onClick={() => insertImageUrl(imageUrlInput)}
            className="px-2.5 py-1 text-xs font-medium rounded-md bg-emerald-600 text-white hover:bg-emerald-700"
          >
            Sisipkan URL
          </button>
          {onUploadInlineImage && (
            <>
              <input
                ref={inlineFileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                className="hidden"
                onChange={(e) => void handleInlineFileChange(e)}
              />
              <button
                type="button"
                disabled={uploadingInline}
                onClick={() => inlineFileInputRef.current?.click()}
                className="px-2.5 py-1 text-xs font-medium rounded-md bg-slate-900 dark:bg-slate-700 text-white hover:bg-slate-800 disabled:opacity-50"
              >
                {uploadingInline ? 'Mengunggah...' : 'Unggah File'}
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => setImagePopoverOpen(false)}
            className="px-2.5 py-1 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-600 text-slate-600 dark:text-slate-300"
          >
            Batal
          </button>
        </div>
      )}

      {toolbarError && (
        <div role="alert" className="px-3 py-1.5 text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 border-b border-red-200 dark:border-red-900">
          {toolbarError}
        </div>
      )}

      {/* Editor Surface */}
      {sourceMode ? (
        <textarea
          aria-label="Sumber HTML Konten Naskah"
          rows={12}
          value={value}
          onChange={(e) => onChange(sanitizeClientHtml(e.target.value))}
          className="w-full p-4 font-mono text-xs bg-slate-950 text-emerald-300 focus:outline-none leading-relaxed"
        />
      ) : (
        <div className="relative">
          {isEmpty && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute top-4 left-4 right-4 text-sm text-slate-400 dark:text-slate-500"
            >
              {placeholder}
            </div>
          )}
          <div
            ref={surfaceRef}
            id="ed-wysiwyg-surface"
            role="textbox"
            aria-multiline="true"
            aria-label="Konten Naskah WYSIWYG"
            contentEditable
            suppressContentEditableWarning
            onInput={emitSurfaceHtml}
            onKeyUp={refreshActiveFormats}
            onMouseUp={refreshActiveFormats}
            onBlur={() => {
              saveSelection();
              emitSurfaceHtml();
            }}
            onPaste={handlePaste}
            className="min-h-[280px] max-h-[520px] overflow-y-auto p-4 text-sm text-slate-800 dark:text-slate-200 leading-relaxed focus:outline-none [&_h2]:text-xl [&_h2]:font-display [&_h2]:font-bold [&_h2]:mt-4 [&_h2]:mb-2 [&_h3]:text-lg [&_h3]:font-display [&_h3]:font-semibold [&_h3]:mt-3 [&_h3]:mb-1.5 [&_p]:mb-2.5 [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:my-2 [&_ol]:list-decimal [&_ol]:pl-5 [&_ol]:my-2 [&_blockquote]:my-3 [&_blockquote]:px-4 [&_blockquote]:py-2.5 [&_blockquote]:rounded-lg [&_blockquote]:bg-slate-50 [&_blockquote]:dark:bg-slate-800/60 [&_blockquote]:border [&_blockquote]:border-slate-200 [&_blockquote]:dark:border-slate-700 [&_blockquote]:italic [&_a]:text-emerald-600 [&_a]:underline [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:rounded [&_code]:bg-slate-100 [&_code]:dark:bg-slate-800 [&_code]:font-mono [&_code]:text-xs [&_img]:my-3 [&_img]:max-h-72 [&_img]:rounded-lg [&_img]:object-cover [&_table]:w-full [&_table]:my-3 [&_table]:border-collapse [&_table]:border [&_table]:border-slate-200 [&_table]:dark:border-slate-700 [&_caption]:text-xs [&_caption]:font-medium [&_caption]:text-slate-500 [&_caption]:mb-1.5 [&_caption]:text-left [&_th]:bg-slate-100 [&_th]:dark:bg-slate-800 [&_th]:font-semibold [&_th]:text-left [&_th]:px-3 [&_th]:py-2 [&_th]:border [&_th]:border-slate-200 [&_th]:dark:border-slate-700 [&_td]:px-3 [&_td]:py-2 [&_td]:border [&_td]:border-slate-200 [&_td]:dark:border-slate-700"
          />
        </div>
      )}

      {/* Footer Status */}
      <div className="flex items-center justify-between px-3 py-1.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/80 text-[11px] text-slate-500 dark:text-slate-400">
        <span>WYSIWYG Rich Text · HTML Aman Tersanitasi</span>
        <span className="tabular-nums">
          {stats.words} kata · {stats.chars} karakter · ~{stats.readTimeMin} mnt baca
        </span>
      </div>
    </div>
  );
}
