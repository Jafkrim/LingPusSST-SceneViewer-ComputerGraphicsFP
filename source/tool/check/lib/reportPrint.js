// Prints the findings grouped by file and returns the counts.
export function reportPrint(issues, { write }) {
  const byFile = new Map();
  for (const issue of issues) {
    if (!byFile.has(issue.file)) byFile.set(issue.file, []);
    byFile.get(issue.file).push(issue);
  }

  for (const file of [...byFile.keys()].sort()) {
    write(file);
    for (const issue of byFile.get(file).sort((a, b) => (a.line ?? 0) - (b.line ?? 0))) {
      const where = issue.line ? `:${issue.line}` : '';
      write(`  ${issue.level.padEnd(5)} ${issue.rule}${where}  ${issue.message}`);
    }
  }

  const errors   = issues.filter((issue) => issue.level === 'error').length;
  const warnings = issues.length - errors;
  return { errors, warnings };
}
