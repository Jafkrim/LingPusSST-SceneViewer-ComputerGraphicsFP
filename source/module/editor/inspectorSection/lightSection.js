// Inspector section for Light entities: color, intensity, range, cone angle, penumbra, width/height, and castShadow.
import { MathUtils }         from 'three';
import { checkboxCreate }    from '../../../ui-kit/widget/checkboxCreate.js';
import { colorCreate }       from '../../../ui-kit/widget/colorCreate.js';
import { scrubNumberCreate } from '../../../ui-kit/widget/scrubNumberCreate.js';

export const index = 30;

export function activate(ctx) {
  return {
    title    : ctx.settings.get('title'),
    supports : (selection) => {
      if (!Array.isArray(selection) || selection.length === 0) return false;
      const world = ctx.service.get('world');
      return selection.every((id) => Boolean(world?.entity(id)?.object?.isLight));
    },
    build(selection) {
      const world   = ctx.service.require('world');
      const fields  = ctx.settings.get('fields');
      const entries = selection.map((id) => world.entity(id)).filter((e) => e?.object?.isLight);

      const wrap = document.createElement('div');
      wrap.style.display       = 'flex';
      wrap.style.flexDirection = 'column';
      wrap.style.gap           = '6px';
      if (!entries.length) return wrap;

      const primary = entries[0].object;

      wrap.append(colorCreate({
        label : 'Color',
        value : `#${primary.color.getHexString()}`,
        onChange(hex) {
          for (const { object } of entries) object.color?.set?.(hex);
          ctx.emit('world:changed', { reason: 'lightProperty' });
        },
      }));

      const addScrub = (key, label, getter, setter) => {
        const f = fields[key];
        const row = document.createElement('div');
        row.className = 'lp-editor-field';
        const lbl = document.createElement('span');
        lbl.className   = 'lp-editor-field__label';
        lbl.textContent = label;
        const val0   = getter(primary);
        const mixed  = entries.some((e) => Math.abs(getter(e.object) - val0) > 1e-4);
        const scrub  = scrubNumberCreate({
          value     : val0,
          mixed,
          step      : f.step,
          precision : f.precision,
          min       : f.min ?? -Infinity,
          max       : f.max ?? Infinity,
          onInput   : (v) => { for (const { object } of entries) setter(object, v); },
          onChange  : (v) => { for (const { object } of entries) setter(object, v); ctx.emit('world:changed', { reason: 'lightProperty' }); },
        });
        row.append(lbl, scrub.root);
        wrap.append(row);
      };

      addScrub('intensity', fields.intensity.label, (l) => l.intensity, (l, v) => { l.intensity = v; });
      if (entries.every((e) => 'distance' in e.object)) addScrub('distance', fields.distance.label, (l) => l.distance, (l, v) => { l.distance = v; });
      if (entries.every((e) => 'angle' in e.object))    addScrub('coneAngle', fields.coneAngle.label, (l) => MathUtils.radToDeg(l.angle), (l, v) => { l.angle = MathUtils.degToRad(v); });
      if (entries.every((e) => 'penumbra' in e.object)) addScrub('penumbra', fields.penumbra.label, (l) => l.penumbra, (l, v) => { l.penumbra = v; });
      if (entries.every((e) => 'width' in e.object))    addScrub('width', fields.width.label, (l) => l.width, (l, v) => { l.width = v; });
      if (entries.every((e) => 'height' in e.object))   addScrub('height', fields.height.label, (l) => l.height, (l, v) => { l.height = v; });

      if (!entries.some((e) => e.object.isRectAreaLight)) {
        wrap.append(checkboxCreate({
          label : 'Cast Shadows',
          value : entries.every((e) => Boolean(e.object.castShadow)),
          onChange(v) {
            for (const { object } of entries) object.castShadow = Boolean(v);
            ctx.emit('world:changed', { reason: 'lightProperty' });
          },
        }));
      }

      return wrap;
    },
  };
}
