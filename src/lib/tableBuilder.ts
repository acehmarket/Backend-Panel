export interface TableBuilderOptions {
  caption?: string;
  hasHeaderRow: boolean;
  grid: string[][];
}

function escapeCellText(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/\n/g, '<br />');
}

export function createTableGrid(rows: number, cols: number): string[][] {
  const safeRows = Math.min(30, Math.max(1, Math.floor(rows)));
  const safeCols = Math.min(12, Math.max(1, Math.floor(cols)));
  return Array.from({ length: safeRows }, (_r, rIdx) =>
    Array.from({ length: safeCols }, (_c, cIdx) =>
      rIdx === 0 ? `Kolom ${cIdx + 1}` : `Data ${rIdx}.${cIdx + 1}`,
    ),
  );
}

export function resizeTableGrid(
  prevGrid: string[][],
  nextRows: number,
  nextCols: number,
): string[][] {
  const safeRows = Math.min(30, Math.max(1, Math.floor(nextRows)));
  const safeCols = Math.min(12, Math.max(1, Math.floor(nextCols)));
  return Array.from({ length: safeRows }, (_r, rIdx) =>
    Array.from({ length: safeCols }, (_c, cIdx) => {
      const existing = prevGrid[rIdx]?.[cIdx];
      if (typeof existing === 'string') return existing;
      return rIdx === 0 ? `Kolom ${cIdx + 1}` : '';
    }),
  );
}

export function buildSanitizedTableHtml(options: TableBuilderOptions): string {
  const { caption, hasHeaderRow, grid } = options;
  if (!Array.isArray(grid) || grid.length === 0) return '';

  const colCount = Math.max(1, ...grid.map((row) => row.length));
  const normalizedRows = grid.map((row) =>
    Array.from({ length: colCount }, (_c, idx) => String(row[idx] ?? '').trim()),
  );

  const parts: string[] = ['<table>'];
  const cleanCaption = typeof caption === 'string' ? caption.trim() : '';
  if (cleanCaption) {
    parts.push(`<caption>${escapeCellText(cleanCaption)}</caption>`);
  }

  if (hasHeaderRow && normalizedRows.length > 0) {
    const headerRow = normalizedRows[0];
    parts.push('<thead>');
    parts.push('<tr>');
    for (const cell of headerRow) {
      parts.push(`<th>${escapeCellText(cell || '—')}</th>`);
    }
    parts.push('</tr>');
    parts.push('</thead>');

    const bodyRows = normalizedRows.slice(1);
    if (bodyRows.length > 0) {
      parts.push('<tbody>');
      for (const row of bodyRows) {
        parts.push('<tr>');
        for (const cell of row) {
          parts.push(`<td>${escapeCellText(cell || '—')}</td>`);
        }
        parts.push('</tr>');
      }
      parts.push('</tbody>');
    }
  } else {
    parts.push('<tbody>');
    for (const row of normalizedRows) {
      parts.push('<tr>');
      for (const cell of row) {
        parts.push(`<td>${escapeCellText(cell || '—')}</td>`);
      }
      parts.push('</tr>');
    }
    parts.push('</tbody>');
  }

  parts.push('</table>');
  return parts.join('');
}

export function buildTablePlainText(grid: string[][]): string {
  return grid.map((row) => row.map((cell) => String(cell ?? '').trim()).join('\t')).join('\n');
}
