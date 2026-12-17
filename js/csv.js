// =====================================================================
//  CSV export that opens correctly in Excel (UTF-8 with BOM, CRLF).
// =====================================================================

function cell(value) {
  let s = value === null || value === undefined ? '' : String(value);
  // Stop "formula injection": Excel would run text like =HYPERLINK(...) as a
  // formula. Prefix risky first characters with an apostrophe.
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** rows: array of arrays (first row = headings). Downloads a .csv file. */
export function downloadCsv(filename, rows) {
  const text = rows.map((r) => r.map(cell).join(',')).join('\r\n');
  const blob = new Blob(['\uFEFF', text], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename.replace(/[^\w.-]+/g, '_');
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
