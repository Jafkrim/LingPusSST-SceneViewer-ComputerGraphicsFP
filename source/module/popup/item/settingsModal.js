// Modal Settings popup reusing ui-kit's settingsTreeCreate widget while suspending scene input.
import { buttonCreate }       from '../../../ui-kit/widget/buttonCreate.js';
import { panelCreate }        from '../../../ui-kit/widget/panelCreate.js';
import { settingsTreeCreate } from '../../../ui-kit/widget/settingsTreeCreate.js';

export const appModes = ['editing'];

const opened = new Set();

export function activate(ctx) {
  return {
    build(_params = {}, api) {
      const get     = ctx.settings.get;
      const input   = ctx.service.get('input');
      const service = ctx.service.require('settings');
      const prevSuspended = Boolean(input?.suspended);
      input?.setSuspended?.(true);

      const backdrop = document.createElement('div');
      backdrop.className = 'lp-modal-backdrop';

      let closed = false;
      const closeModal = () => {
        if (closed) return;
        closed = true;
        globalThis.removeEventListener('keydown', onKey, true);
        input?.setSuspended?.(prevSuspended);
        api.close({ closed: true });
      };

      const onKey = (e) => {
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeModal(); }
      };
      globalThis.addEventListener('keydown', onKey, true);

      const render = () => {
        const panel = panelCreate({
          title    : get('title'),
          size     : get('panelSize'),
          children : settingsTreeCreate({
            service,
            separator   : get('idSeparator'),
            resetLabel  : get('resetLabel'),
            restartMark : get('restartMark'),
            opened,
            onRefresh   : render,
          }),
          footer   : [buttonCreate({ label: get('closeLabel'), onClick: closeModal })],
        });
        panel.addEventListener('pointerdown', (e) => e.stopPropagation());
        backdrop.replaceChildren(panel);
      };

      backdrop.addEventListener('pointerdown', (e) => {
        if (e.target === backdrop) closeModal();
      });

      render();
      return backdrop;
    },
  };
}
