import { nameHumanize } from '../../../shared/naming/nameHumanize.js';

// The inspector sections that apply to a selection, in plugin order: [{ id, title, element }].
// A section returns { title, supports(selection), build(selection) }; no supports means it applies to every selection.
// A section whose build throws is logged and left out.
export function sectionList(entries, selection, log) {
  const out = [];

  for (const { handle, value } of entries) {
    if (typeof value?.build !== 'function' || (value.supports && !value.supports(selection))) continue;
    try {
      out.push({ id: handle.file, title: value.title ?? nameHumanize(handle.file), element: value.build(selection) });
    } catch (error) {
      log.error(`inspector section "${handle.file}" build failed: ${error.message}`);
    }
  }
  return out;
}
