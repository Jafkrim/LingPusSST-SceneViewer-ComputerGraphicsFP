import path from 'node:path';

// ext: '*' accepts every extension listed in .gitattributes
const anyExt = '*';

export function fileMatch(rules, attrExts) {
  return (key, fileName) => {
    const rule = rules[key];
    if (!rule) return false;

    const lower = fileName.toLowerCase();
    if (rule.suffix?.some((s) => lower.endsWith(s.toLowerCase()))) return true;
    if (!rule.ext) return false;

    const ext = path.extname(lower).slice(1);
    if (!attrExts.has(ext)) return false;
    return rule.ext === anyExt || rule.ext.includes(ext);
  };
}
