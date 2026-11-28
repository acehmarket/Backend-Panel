import React, { useMemo } from 'react';
import {
  isSafeClientAssetUrl,
  isSafeClientHref,
  sanitizeClientHtml,
} from '../lib/sanitizeClientHtml';

interface SafeArticleBodyProps {
  html: string;
}

function renderDomNode(node: Node, key: string): React.ReactNode {
  if (node.nodeType === Node.TEXT_NODE) {
    return node.textContent;
  }
  if (node.nodeType !== Node.ELEMENT_NODE) {
    return null;
  }

  const el = node as HTMLElement;
  const tag = el.tagName.toLowerCase();
  const children = Array.from(el.childNodes).map((child, idx) =>
    renderDomNode(child, `${key}-${idx}`),
  );

  switch (tag) {
    case 'h2':
      return (
        <h2
          key={key}
          className="text-xl font-display font-bold text-slate-900 dark:text-slate-100 mt-6 mb-2 leading-snug"
        >
          {children}
        </h2>
      );
    case 'h3':
    case 'h4':
      return (
        <h3
          key={key}
          className="text-lg font-display font-semibold text-slate-900 dark:text-slate-100 mt-5 mb-2 leading-snug"
        >
          {children}
        </h3>
      );
    case 'p':
      return (
        <p key={key} className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed mb-3">
          {children}
        </p>
      );
    case 'strong':
    case 'b':
      return (
        <strong key={key} className="font-semibold text-slate-900 dark:text-slate-100">
          {children}
        </strong>
      );
    case 'em':
    case 'i':
      return (
        <em key={key} className="italic">
          {children}
        </em>
      );
    case 'u':
      return (
        <u key={key} className="underline underline-offset-2">
          {children}
        </u>
      );
    case 's':
      return (
        <s key={key} className="line-through text-slate-500">
          {children}
        </s>
      );
    case 'blockquote':
      return (
        <blockquote
          key={key}
          className="my-4 px-4 py-3 rounded-lg bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 text-sm italic text-slate-700 dark:text-slate-300"
        >
          {children}
        </blockquote>
      );
    case 'code':
      return (
        <code
          key={key}
          className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-emerald-700 dark:text-emerald-300 font-mono text-xs"
        >
          {children}
        </code>
      );
    case 'pre':
      return (
        <pre
          key={key}
          className="my-3 p-3 rounded-lg bg-slate-900 text-slate-100 font-mono text-xs overflow-x-auto"
        >
          {children}
        </pre>
      );
    case 'ul':
      return (
        <ul key={key} className="list-disc pl-5 space-y-1.5 my-3 text-sm text-slate-700 dark:text-slate-300">
          {children}
        </ul>
      );
    case 'ol':
      return (
        <ol key={key} className="list-decimal pl-5 space-y-1.5 my-3 text-sm text-slate-700 dark:text-slate-300">
          {children}
        </ol>
      );
    case 'li':
      return <li key={key}>{children}</li>;
    case 'hr':
      return <hr key={key} className="my-5 border-slate-200 dark:border-slate-800" />;
    case 'br':
      return <br key={key} />;
    case 'a': {
      const href = el.getAttribute('href') ?? '';
      if (!isSafeClientHref(href)) {
        return <React.Fragment key={key}>{children}</React.Fragment>;
      }
      return (
        <a
          key={key}
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          className="text-emerald-600 dark:text-emerald-400 underline underline-offset-2 hover:text-emerald-700"
        >
          {children}
        </a>
      );
    }
    case 'img': {
      const src = el.getAttribute('src') ?? '';
      if (!isSafeClientAssetUrl(src)) return null;
      const alt = el.getAttribute('alt') ?? 'Gambar artikel';
      return (
        <img
          key={key}
          src={src}
          alt={alt}
          referrerPolicy="no-referrer"
          className="my-4 w-full max-h-96 object-cover rounded-lg border border-slate-200 dark:border-slate-800"
        />
      );
    }
    case 'figure':
      return (
        <figure key={key} className="my-4">
          {children}
        </figure>
      );
    case 'figcaption':
      return (
        <figcaption key={key} className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 text-center">
          {children}
        </figcaption>
      );
    case 'table':
      return (
        <div
          key={key}
          className="my-4 overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50"
        >
          <table className="w-full border-collapse text-sm text-left text-slate-700 dark:text-slate-300">
            {children}
          </table>
        </div>
      );
    case 'caption':
      return (
        <caption
          key={key}
          className="px-3 py-2 text-xs font-medium text-slate-500 dark:text-slate-400 text-left bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800"
        >
          {children}
        </caption>
      );
    case 'thead':
      return (
        <thead key={key} className="bg-slate-50 dark:bg-slate-800/80 text-slate-900 dark:text-slate-100">
          {children}
        </thead>
      );
    case 'tbody':
      return (
        <tbody key={key} className="divide-y divide-slate-200 dark:divide-slate-800">
          {children}
        </tbody>
      );
    case 'tfoot':
      return (
        <tfoot key={key} className="bg-slate-50/70 dark:bg-slate-900/80 font-medium border-t border-slate-200 dark:border-slate-800">
          {children}
        </tfoot>
      );
    case 'tr':
      return (
        <tr key={key} className="border-b border-slate-200 dark:border-slate-800 last:border-b-0">
          {children}
        </tr>
      );
    case 'th': {
      const colSpanVal = Number(el.getAttribute('colspan'));
      const rowSpanVal = Number(el.getAttribute('rowspan'));
      return (
        <th
          key={key}
          colSpan={Number.isInteger(colSpanVal) && colSpanVal > 1 ? colSpanVal : undefined}
          rowSpan={Number.isInteger(rowSpanVal) && rowSpanVal > 1 ? rowSpanVal : undefined}
          className="px-3.5 py-2.5 text-xs font-semibold text-slate-900 dark:text-slate-100 border-r border-slate-200 dark:border-slate-800 last:border-r-0"
        >
          {children}
        </th>
      );
    }
    case 'td': {
      const colSpanVal = Number(el.getAttribute('colspan'));
      const rowSpanVal = Number(el.getAttribute('rowspan'));
      return (
        <td
          key={key}
          colSpan={Number.isInteger(colSpanVal) && colSpanVal > 1 ? colSpanVal : undefined}
          rowSpan={Number.isInteger(rowSpanVal) && rowSpanVal > 1 ? rowSpanVal : undefined}
          className="px-3.5 py-2.5 text-sm text-slate-700 dark:text-slate-300 border-r border-slate-200 dark:border-slate-800 last:border-r-0 align-top"
        >
          {children}
        </td>
      );
    }
    default:
      return <React.Fragment key={key}>{children}</React.Fragment>;
  }
}

export function SafeArticleBody({ html }: SafeArticleBodyProps) {
  const nodes = useMemo(() => {
    const clean = sanitizeClientHtml(html);
    if (!clean) return [];
    if (typeof DOMParser === 'undefined') {
      return [clean];
    }
    const parser = new DOMParser();
    const doc = parser.parseFromString(clean, 'text/html');
    return Array.from(doc.body.childNodes).map((node, idx) => renderDomNode(node, `node-${idx}`));
  }, [html]);

  if (nodes.length === 0) {
    return <p className="text-sm text-slate-500 dark:text-slate-400">Isi artikel masih kosong.</p>;
  }

  return <div className="space-y-1">{nodes}</div>;
}
