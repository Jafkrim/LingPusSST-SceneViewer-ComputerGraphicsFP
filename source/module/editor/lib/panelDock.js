import { nameHumanize } from '../../../shared/naming/nameHumanize.js';
import { panelCreate }  from '../../../ui-kit/widget/panelCreate.js';

// Builds one ui-kit panel for each panel plugin that is on show and puts them in the mount, in plugin order.
// A panel returns { title, build() }; title defaults to the file name in words. A panel whose build throws is logged and left out.
// Returns the elements, by file name.
export function panelDock(mount, entries, log) {
  const built = new Map();

  for (const { handle, value } of entries) {
    try {
      built.set(handle.file, panelCreate({ title: value.title ?? nameHumanize(handle.file), children: [value.build()] }));
    } catch (error) {
      log.error(`panel "${handle.file}" build failed: ${error.message}`);
    }
  }
  mount.replaceChildren(...built.values());
  return built;
}
