// Plain-text table: a header row, a rule, then one line per row. Cells are padded to the widest value of their column.
export function tableFormat(columns, rows, { separator = ' | ', rule = '-' } = {}) {
  const widths = columns.map((column) => Math.max(column.length, ...rows.map((row) => String(row[column]).length)));
  const line   = (cells) => cells.map((cell, i) => String(cell).padEnd(widths[i])).join(separator).trimEnd();

  return [
    line(columns),
    widths.map((width) => rule.repeat(width)).join(separator.replaceAll(' ', rule)),
    ...rows.map((row) => line(columns.map((column) => row[column]))),
  ].join('\n');
}
