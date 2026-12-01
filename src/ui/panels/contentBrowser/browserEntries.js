import previewSettings from '@/config/previewSettings.json';

const DEFAULT_RELEVANCE = previewSettings.contentBrowser.relevance;
const DEFAULT_LABELS = previewSettings.contentBrowser.labels;

/** Ranks an item or folder name against the current search query. */
export function scoreRelevance(name, query, relevance = DEFAULT_RELEVANCE) {
  const n = name.toLowerCase();
  const q = query.toLowerCase();
  if (n === q) return relevance.exactRank;
  if (n.startsWith(q)) return relevance.prefixRank;
  if (n.includes(q)) return relevance.containsRank;
  return relevance.noMatchRank;
}

/** Ranks an asset against the query using its name first, then its full file name (extension). */
export function scoreAssetRelevance(item, query, relevance = DEFAULT_RELEVANCE) {
  const byName = scoreRelevance(item.name ?? '', query, relevance);
  if (byName < relevance.noMatchRank) return byName;
  const fileName = String(item.fileName ?? `${item.name ?? ''}${item.ext ?? ''}`);
  return scoreRelevance(fileName, query, relevance);
}

export function resolveCategory(ext, categories) {
  const lower = String(ext ?? '').toLowerCase();
  return (
    categories.find((cat) => (cat.extensions ?? []).some((e) => lower === e.toLowerCase())) ??
    categories[categories.length - 1]
  );
}

export function getFolderCategoryMeta(categories) {
  return categories.find((c) => c.id === 'folder') ?? categories[0];
}

export function isAllowedByFolderRule(item, folderRule, folderRules) {
  if (!folderRule || !folderRules?.[folderRule]) return true;
  const lower = String(item.fileName ?? item.logicalPath ?? '').toLowerCase();
  return folderRules[folderRule].some((ext) => lower.endsWith(ext.toLowerCase()));
}

export function formatCenterText(entry, labels = DEFAULT_LABELS) {
  if (entry.kind === 'folder') return labels.folderCenterText;
  const rawExt = String(entry.item?.ext ?? '').replace(/^\./, '');
  return (rawExt || entry.catLabel || labels.fileFallbackText).toUpperCase();
}

export function compareEntries(
  a,
  b,
  { query, categoryOrder, unknownCategoryOrder = DEFAULT_RELEVANCE.unknownCategoryOrder }
) {
  if (a.rank !== undefined && b.rank !== undefined && a.rank !== b.rank) {
    return a.rank - b.rank;
  }
  if (query && a.name.length !== b.name.length) {
    return a.name.length - b.name.length;
  }
  const orderA = categoryOrder.get(a.catId) ?? unknownCategoryOrder;
  const orderB = categoryOrder.get(b.catId) ?? unknownCategoryOrder;
  if (orderA !== orderB) {
    return orderA - orderB;
  }
  return a.name.localeCompare(b.name);
}

function makeFolderEntry(node, folderCat, onOpenFolder, rank) {
  const entry = {
    key: `folder:${node.logicalPath}`,
    kind: 'folder',
    catId: folderCat.id,
    catLabel: folderCat.label,
    name: node.name,
    onOpen: () => onOpenFolder(node.logicalPath),
  };
  if (rank !== undefined) entry.rank = rank;
  return entry;
}

function makeAssetEntry(item, cat, rank) {
  const entry = {
    key: `asset:${item.logicalPath}`,
    kind: 'asset',
    catId: cat.id,
    catLabel: cat.label,
    name: item.name,
    item,
  };
  if (rank !== undefined) entry.rank = rank;
  return entry;
}

/** Collects and sorts folder + asset entries for the current directory or search query. */
export function collectBrowserEntries({
  startNode,
  query,
  categories,
  categoryOrder,
  activeFilters,
  folderRules,
  onOpenFolder,
  relevance = DEFAULT_RELEVANCE,
}) {
  if (!startNode) return [];

  const folderCat = getFolderCategoryMeta(categories);
  const folderAllowed = activeFilters.has(folderCat.id);
  const results = [];

  if (query) {
    const walkSearch = (node, includeSelf = false) => {
      if (includeSelf && folderAllowed) {
        const rank = scoreRelevance(node.name, query, relevance);
        if (rank < relevance.noMatchRank) {
          results.push(makeFolderEntry(node, folderCat, onOpenFolder, rank));
        }
      }

      for (const item of node.files ?? []) {
        if (!isAllowedByFolderRule(item, node.folderRule, folderRules)) continue;
        const cat = resolveCategory(item.ext, categories);
        if (!activeFilters.has(cat.id)) continue;

        const rank = scoreAssetRelevance(item, query, relevance);
        if (rank >= relevance.noMatchRank) continue;

        results.push(makeAssetEntry(item, cat, rank));
      }

      for (const dir of node.directories ?? []) {
        walkSearch(dir, true);
      }
    };

    walkSearch(startNode, false);
  } else {
    if (folderAllowed) {
      for (const dir of startNode.directories ?? []) {
        results.push(makeFolderEntry(dir, folderCat, onOpenFolder));
      }
    }

    for (const item of startNode.files ?? []) {
      if (!isAllowedByFolderRule(item, startNode.folderRule, folderRules)) continue;
      const cat = resolveCategory(item.ext, categories);
      if (!activeFilters.has(cat.id)) continue;

      results.push(makeAssetEntry(item, cat));
    }
  }

  results.sort((a, b) =>
    compareEntries(a, b, {
      query,
      categoryOrder,
      unknownCategoryOrder: relevance.unknownCategoryOrder,
    })
  );
  return results;
}
