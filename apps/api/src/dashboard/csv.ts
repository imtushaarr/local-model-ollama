export type Cell = string | number | null;

/**
 * A spreadsheet runs a cell starting like this as a formula, and names and
 * error messages are written by other people. Plain numbers are left alone.
 */
const FORMULA = /^[=+\-@\t\r]/;
const NUMBER = /^-?\d+(\.\d+)?$/;

function field(value: Cell) {
  let text = value === null ? '' : String(value);
  if (FORMULA.test(text) && !NUMBER.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

/** RFC 4180, with a byte order mark so that Excel reads it as UTF-8. */
export const toCsv = (header: string[], rows: Cell[][]) =>
  `﻿${[header, ...rows].map((row) => row.map(field).join(',')).join('\r\n')}\r\n`;
