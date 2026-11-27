'use strict';

/** Escape a value for CSV: quote when it contains separators, quotes or newlines. */
function escapeCsv(value) {
  if (value === null || value === undefined) return '';
  const text = String(value);
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function toCsv(columns, rows) {
  const header = columns.map((column) => escapeCsv(column.label)).join(',');
  const body = rows.map((row) => columns.map((column) => escapeCsv(row[column.key])).join(','));
  return [header, ...body].join('\r\n');
}

module.exports = { escapeCsv, toCsv };
