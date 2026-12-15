// Modal confirmation and optional form dialog item. Resolves { confirmed, secondary, values }.
// params.fields: [{ id, label, value, placeholder }] text boxes, or [{ id, label, value, options: [{ value, label }] }] drop-down lists.
import { buttonCreate } from '../../../ui-kit/widget/buttonCreate.js';
import { panelCreate }  from '../../../ui-kit/widget/panelCreate.js';

export const appModes = ['editing'];

export function activate(ctx) {
  return {
    build(params = {}, api) {
      const input = ctx.service.get('input');
      const prevSuspended = Boolean(input?.suspended);
      input?.setSuspended?.(true);

      const backdrop = document.createElement('div');
      backdrop.className = 'lp-modal-backdrop';

      const children = [];
      if (params.message) {
        const msg = document.createElement('p');
        msg.textContent = params.message;
        children.push(msg);
      }

      const fieldInputs = new Map();
      for (const f of params.fields ?? []) {
        const row = document.createElement('label');
        row.className = 'lp-field';
        const lbl = document.createElement('span');
        lbl.className = 'lp-field__label';
        lbl.textContent = f.label;
        // a field with "options" ([{ value, label }]) is a drop-down list, any other field is a text box
        let inp;
        if (Array.isArray(f.options)) {
          inp = document.createElement('select');
          inp.className = 'lp-input';
          for (const option of f.options) {
            const el = document.createElement('option');
            el.value       = option.value;
            el.textContent = option.label ?? option.value;
            inp.append(el);
          }
          inp.value = f.value ?? f.options[0]?.value ?? '';
        } else {
          inp = document.createElement('input');
          inp.type = 'text';
          inp.className = 'lp-input';
          inp.value = f.value ?? '';
          if (f.placeholder) inp.placeholder = f.placeholder;
        }
        row.append(lbl, inp);
        children.push(row);
        fieldInputs.set(f.id, inp);
      }

      const collect = () => Object.fromEntries([...fieldInputs].map(([id, inp]) => [id, inp.value.trim()]));

      let closed = false;
      const done = (val) => {
        if (closed) return;
        closed = true;
        globalThis.removeEventListener('keydown', onKey, true);
        input?.setSuspended?.(prevSuspended);
        api.close(val);
      };

      const onKey = (e) => {
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); done({ confirmed: false }); }
        else if (e.key === 'Enter' && (fieldInputs.size > 0 || !params.fields)) {
          e.preventDefault(); e.stopPropagation(); done({ confirmed: true, values: collect() });
        }
      };
      globalThis.addEventListener('keydown', onKey, true);

      const footerRow = document.createElement('div');
      footerRow.className = 'lp-modal-actions';

      const cancelBtn = buttonCreate({
        label   : params.cancelLabel ?? ctx.settings.get('cancelLabel'),
        onClick : () => done({ confirmed: false }),
      });
      cancelBtn.classList.add('lp-button--secondary');
      footerRow.append(cancelBtn);

      if (params.secondaryLabel) {
        const secBtn = buttonCreate({
          label   : params.secondaryLabel,
          onClick : () => done({ confirmed: false, secondary: true, values: collect() }),
        });
        secBtn.classList.add('lp-button--secondary');
        footerRow.append(secBtn);
      }

      const okBtn = buttonCreate({
        label   : params.confirmLabel ?? ctx.settings.get('confirmLabel'),
        onClick : () => done({ confirmed: true, values: collect() }),
      });
      footerRow.append(okBtn);

      const panel = panelCreate({
        title    : params.title ?? 'Confirm',
        size     : 'narrow',
        children,
        footer   : [footerRow],
      });
      panel.addEventListener('pointerdown', (e) => e.stopPropagation());
      backdrop.addEventListener('pointerdown', (e) => {
        if (e.target === backdrop) done({ confirmed: false });
      });
      backdrop.append(panel);

      const firstInput = fieldInputs.values().next().value;
      globalThis.queueMicrotask(() => (firstInput ?? okBtn).focus());

      return backdrop;
    },
  };
}
