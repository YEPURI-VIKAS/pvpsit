const FORMULA_PREFIX = /^[=+\-@\t\r]/;

export function escapeCsvCell(value: unknown): string {
  const raw = value === null || value === undefined ? '' : String(value);
  const safe = FORMULA_PREFIX.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function buildCsvContent(sections: Array<{ headers: string[]; rows: unknown[][] }>): string {
  return sections
    .map(({ headers, rows }) => {
      const headerLine = headers.map(escapeCsvCell).join(',');
      const dataLines = rows.map((row) => row.map(escapeCsvCell).join(','));
      return [headerLine, ...dataLines].join('\n');
    })
    .join('\n\n');
}

export function downloadCsv(filename: string, sections: Array<{ headers: string[]; rows: unknown[][] }>): void {
  const csv = buildCsvContent(sections);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
