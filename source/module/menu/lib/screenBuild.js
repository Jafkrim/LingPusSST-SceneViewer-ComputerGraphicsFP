import { buttonCreate } from '../../../ui-kit/widget/buttonCreate.js';
import { panelCreate }  from '../../../ui-kit/widget/panelCreate.js';

// Builds a screen from its settings: { title, items: [{ label, mode } | { label, screen } | { label, home: true } | { label, close: true, screen }] }.
// mode: request that app mode. screen: show that screen of the menu. home: show the entry screen of the current app mode.
// panelSize: the width variant of the panel (see ui-kit panelCreate).
// close: first try to close the tab, then show `screen`. A browser only closes a tab that a script opened, so `screen` is the fallback
// the user sees when the tab stays open (it tells them to close it themselves).
export function screenBuild(ctx, api) {
  const act = (item) => {
    if (item.close) globalThis.close();
    if (item.home) return api.home();
    if (item.screen) return api.show(item.screen);
    return ctx.mode.request(item.mode).catch((error) => ctx.log.error(`mode request failed: ${error.message}`));
  };

  return panelCreate({
    title    : ctx.settings.get('title'),
    size     : ctx.settings.get('panelSize'),
    children : ctx.settings.get('items').map((item) => buttonCreate({ label: item.label, onClick: () => act(item) })),
  });
}
