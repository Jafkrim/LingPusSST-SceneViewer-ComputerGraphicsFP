// Modal info card popup for inspecting landmarks and interactive scene objects.
import { buttonCreate } from '../../../ui-kit/widget/buttonCreate.js';
import { panelCreate }  from '../../../ui-kit/widget/panelCreate.js';

export const appModes = ['playing', 'paused', 'editing'];

export function activate(ctx) {
  return {
    build(params = {}, api) {
      const input = ctx.service.get('input');
      const prevSuspended = Boolean(input?.suspended);
      input?.setSuspended?.(true);

      const backdrop = document.createElement('div');
      backdrop.className = 'lp-modal-backdrop';

      const children = [];
      if (params.subtitle) {
        const sub = document.createElement('div');
        sub.className   = 'lp-info-card__subtitle';
        sub.textContent = params.subtitle;
        children.push(sub);
      }

      if (params.body) {
        const body = document.createElement('p');
        body.className   = 'lp-info-card__body';
        body.textContent = params.body;
        children.push(body);
      }

      let closed = false;
      const done = () => {
        if (closed) return;
        closed = true;
        globalThis.removeEventListener('keydown', onKey, true);
        input?.setSuspended?.(prevSuspended);
        api.close({ closed: true });
      };

      const onKey = (e) => {
        if (e.key === 'Escape' || e.key === 'Enter' || e.code === 'KeyE') {
          e.preventDefault();
          e.stopPropagation();
          done();
        }
      };
      globalThis.addEventListener('keydown', onKey, true);

      const footerRow = document.createElement('div');
      footerRow.className = 'lp-modal-actions';
      const closeBtn = buttonCreate({
        label   : params.closeLabel ?? ctx.settings.get('closeLabel'),
        onClick : done,
      });
      footerRow.append(closeBtn);

      const panel = panelCreate({
        title    : params.title ?? ctx.settings.get('defaultTitle'),
        size     : 'narrow',
        children,
        footer   : [footerRow],
      });
      panel.addEventListener('pointerdown', (e) => e.stopPropagation());
      backdrop.addEventListener('pointerdown', (e) => {
        if (e.target === backdrop) done();
      });
      backdrop.append(panel);

      globalThis.queueMicrotask(() => closeBtn.focus());
      return backdrop;
    },
  };
}
