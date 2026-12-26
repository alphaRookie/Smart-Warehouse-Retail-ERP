// Single quote-safe CSV downloader so every page exports with identical escaping and MIME type
export default function exportToCsv(filename, headers, rows) {
  if (!rows.length) return;

  // Wrap every cell in quotes and double inner quotes so commas/newlines never break columns
  const escapeCell = (value) => `"${String(value ?? '').replace(/"/g, '""')}"`;

  const csvContent = [
    headers.map(escapeCell).join(','),
    ...rows.map((row) => row.map(escapeCell).join(',')),
  ].join('\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const dateStamp = new Date().toISOString().slice(0, 10);

  link.href = url;
  link.download = `${filename}_${dateStamp}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}
