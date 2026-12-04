// A group name (for the session: the scene id "engine:Lingpus ITS Surabaya") as one safe folder name of saved/: "engine-lingpus-its-surabaya".
// slug: { unsafe, max, fallback } = the sessionKeep settings. unsafe: regex source of what is replaced by "-". Nothing left = fallback.
// Two names can give the same folder name; sessionKeep sees that by the group stored in the file.
export function sessionSlug(group, { unsafe, max, fallback }) {
  const slug = String(group)
    .toLowerCase()
    .replace(new RegExp(unsafe, 'g'), '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, max)
    .replace(/-+$/, '');

  return slug || fallback;
}
