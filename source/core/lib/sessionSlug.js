// A group name (for the session: the scene id \"lingPusITS:lingpus-2026\") as a safe folder path of saved/: \"lingpusits/lingpus-2026\" (<pack>/<scene>).
// slug: { unsafe, max, fallback, partSeparator } = the sessionKeep settings. partSeparator splits the group into folder levels (the scene id's pack and scene name).
// unsafe: regex source of what is replaced by \"-\" inside a level. max: longest level. A level with nothing left = fallback.
// Two names can give the same path; sessionKeep sees that by the group stored in the file.
export function sessionSlug(group, { unsafe, max, fallback, partSeparator }) {
  const clean = (part) => part
    .toLowerCase()
    .replace(new RegExp(unsafe, 'g'), '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, max)
    .replace(/-+$/, '') || fallback;

  const text  = String(group);
  const parts = partSeparator && text.includes(partSeparator) ? text.split(partSeparator) : [text];
  return parts.map(clean).join('/');
}
