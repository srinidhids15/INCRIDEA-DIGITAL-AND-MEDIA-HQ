export type Cell = string | number | null | undefined;

/** RFC 4180 CSV. `excel` adds a UTF-8 BOM and CRLF so Excel opens names like "Kavya Āchārya" correctly. */
export function toCsv(columns: string[], rows: Cell[][], excel = false) {
  const cell = (v: Cell) => {
    let s = v === null || v === undefined ? "" : String(v);
    // Spreadsheet formula injection: a leading = + - @ would run as a formula when opened.
    if (/^[=+\-@\t\r]/.test(s) && typeof v !== "number") s = `'${s}`;
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const nl = excel ? "\r\n" : "\n";
  return (excel ? "﻿" : "") + [columns, ...rows].map((r) => r.map(cell).join(",")).join(nl) + nl;
}

/** "2026-12-12 14:30" in IST: sortable in spreadsheets. */
export const istStamp = (iso: string | null | undefined) =>
  iso ? new Date(iso).toLocaleString("sv-SE", { timeZone: "Asia/Kolkata" }).slice(0, 16) : "";
