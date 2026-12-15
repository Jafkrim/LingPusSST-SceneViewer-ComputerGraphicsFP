// Entity metadata, visibility, and collider inspector section.
import { checkboxCreate } from '../../../ui-kit/widget/checkboxCreate.js';
import { dropdownCreate } from '../../../ui-kit/widget/dropdownCreate.js';
import { readonlyCreate } from '../../../ui-kit/widget/readonlyCreate.js';

export const index = 10;

export function activate(ctx) {
  return {
    title    : ctx.settings.get('title'),
    supports : (selection) => Array.isArray(selection) && selection.length > 0,
    build(selection) {
      const world   = ctx.service.require('world');
      const wrap    = document.createElement('div');
      wrap.className = 'lp-sidebar__scroll';
      wrap.style.padding = '0';

      const entries = selection.map((id) => world.entity(id)).filter(Boolean);
      if (!entries.length) return wrap;

      if (entries.length === 1) {
        const { data, object } = entries[0];
        const nameRow = document.createElement('label');
        nameRow.className = 'lp-editor-field';
        const lbl = document.createElement('span');
        lbl.className = 'lp-editor-field__label';
        lbl.textContent = 'Name';
        const inp = document.createElement('input');
        inp.type = 'text';
        inp.className = 'lp-input';
        inp.value = object.name || data.name || data.id;
        inp.addEventListener('change', () => {
          const next = inp.value.trim() || data.id;
          object.name = next;
          data.name   = next;
          ctx.emit('world:changed', { reason: 'renameEntity', id: data.id });
        });
        nameRow.append(lbl, inp);
        wrap.append(nameRow);
        wrap.append(readonlyCreate({ label: 'Category', value: data.category || data.asset?.type || 'entity' }));
        if (data.asset?.path) wrap.append(readonlyCreate({ label: 'Asset', value: data.asset.path.split('/').pop() }));
      } else {
        wrap.append(readonlyCreate({ label: 'Selected', value: `${entries.length} entities` }));
      }

      const nonLights = entries.filter((e) => !e.object.isLight);
      if (nonLights.length > 0) {
        wrap.append(dropdownCreate({
          label   : 'Collision',
          value   : nonLights[0].data.asset?.collision ?? 'mesh',
          options : ['mesh', 'bounds', 'none'],
          onChange(next) {
            for (const e of nonLights) {
              e.data.asset = { ...(e.data.asset ?? { type: 'empty' }), collision: next };
            }
            world.notifyTransformChanged(nonLights.map((e) => e.data.id), { commit: true });
          },
        }));
      }

      const allVis = entries.every((e) => e.object.visible);
      wrap.append(checkboxCreate({
        label : 'Visible',
        value : allVis,
        onChange(v) {
          for (const e of entries) e.object.visible = Boolean(v);
          world.notifyTransformChanged(entries.map((e) => e.data.id), { commit: true });
        },
      }));

      return wrap;
    },
  };
}
