import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSanitizedTableHtml,
  buildTablePlainText,
  createTableGrid,
  resizeTableGrid,
} from './tableBuilder.ts';

test('createTableGrid and resizeTableGrid preserve existing cells and enforce bounds', () => {
  const grid = createTableGrid(2, 2);
  assert.equal(grid.length, 2);
  assert.equal(grid[0].length, 2);
  grid[1][0] = 'Jakarta';

  const expanded = resizeTableGrid(grid, 3, 3);
  assert.equal(expanded.length, 3);
  assert.equal(expanded[0].length, 3);
  assert.equal(expanded[1][0], 'Jakarta');
  assert.equal(expanded[0][2], 'Kolom 3');
});

test('buildSanitizedTableHtml builds clean semantic thead/tbody HTML and escapes XSS in cells', () => {
  const html = buildSanitizedTableHtml({
    caption: 'Laporan <script>alert(1)</script> Q4',
    hasHeaderRow: true,
    grid: [
      ['Wilayah', 'Pembaca'],
      ['Aceh', '<img src=x onerror=alert(1)>'],
    ],
  });

  assert.ok(html.includes('<caption>Laporan &lt;script&gt;alert(1)&lt;/script&gt; Q4</caption>'));
  assert.ok(html.includes('<thead><tr><th>Wilayah</th><th>Pembaca</th></tr></thead>'));
  assert.ok(html.includes('<tbody><tr><td>Aceh</td><td>&lt;img src=x onerror=alert(1)&gt;</td></tr></tbody>'));
  assert.equal(html.includes('<script>'), false);
});

test('buildTablePlainText exports tab-separated rows cleanly', () => {
  const txt = buildTablePlainText([
    ['Rubrik', 'Views'],
    ['Teknologi', '12400'],
  ]);
  assert.equal(txt, 'Rubrik\tViews\nTeknologi\t12400');
});
