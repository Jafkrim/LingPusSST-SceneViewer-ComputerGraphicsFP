// Inspector section for live PBR material overrides (color, roughness, metalness, emissive, opacity).
import { colorCreate }       from '../../../ui-kit/widget/colorCreate.js';
import { scrubNumberCreate } from '../../../ui-kit/widget/scrubNumberCreate.js';

export const index = 35;

function collectMaterials(object) {
  const out = [];
  if (!object || object.isLight) return out;
  object.traverse((child) => {
    if (!child.isMesh || !child.material) return;
    const list = Array.isArray(child.material) ? child.material : [child.material];
    for (const mat of list) if (mat && !out.includes(mat)) out.push(mat);
  });
  return out;
}

export function activate(ctx) {
  return {
    title    : ctx.settings.get('title'),
    supports : (selection) => {
      if (!Array.isArray(selection) || selection.length === 0) return false;
      const world = ctx.service.get('world');
      return selection.every((id) => {
        const obj = world?.entity(id)?.object;
        return Boolean(obj && !obj.isLight && collectMaterials(obj).length > 0);
      });
    },
    build(selection) {
      const world    = ctx.service.require('world');
      const fields   = ctx.settings.get('fields');
      const defaults = ctx.settings.get('defaults');
      const entries  = selection
        .map((id) => world.entity(id))
        .filter((e) => e?.object && !e.object.isLight)
        .map((e) => ({ ...e, mats: collectMaterials(e.object) }))
        .filter((e) => e.mats.length > 0);

      const wrap = document.createElement('div');
      wrap.style.display       = 'flex';
      wrap.style.flexDirection = 'column';
      wrap.style.gap           = '6px';
      if (!entries.length) return wrap;

      const primary = entries[0].mats[0];

      const recordMeta = (key, value) => {
        for (const { data } of entries) {
          data.metadata = data.metadata ?? {};
          data.metadata.material = { ...(data.metadata.material ?? {}), [key]: value };
        }
      };

      const commit = () => {
        ctx.emit('world:changed', { reason: 'materialProperty', ids: entries.map((e) => e.data.id) });
      };

      if (primary.color?.getHexString) {
        wrap.append(colorCreate({
          label : fields.color.label,
          value : `#${primary.color.getHexString()}`,
          onInput(hex) {
            for (const { mats } of entries) for (const m of mats) m.color?.set?.(hex);
          },
          onChange(hex) {
            for (const { mats } of entries) for (const m of mats) m.color?.set?.(hex);
            recordMeta('color', hex);
            commit();
          },
        }));
      }

      const addScrub = (key, getter, setter) => {
        const f = fields[key];
        const row = document.createElement('div');
        row.className = 'lp-editor-field';
        const lbl = document.createElement('span');
        lbl.className   = 'lp-editor-field__label';
        lbl.textContent = f.label;
        const val0  = getter(primary);
        const mixed = entries.some((e) => Math.abs(getter(e.mats[0]) - val0) > 1e-4);
        const scrub = scrubNumberCreate({
          value     : val0,
          mixed,
          step      : f.step,
          precision : f.precision,
          min       : f.min,
          max       : f.max,
          onInput   : (v) => { for (const { mats } of entries) for (const m of mats) setter(m, v); },
          onChange  : (v) => {
            for (const { mats } of entries) for (const m of mats) setter(m, v);
            recordMeta(key, v);
            commit();
          },
        });
        row.append(lbl, scrub.root);
        wrap.append(row);
      };

      if ('roughness' in primary) {
        addScrub('roughness', (m) => m.roughness ?? defaults.roughness, (m, v) => { if ('roughness' in m) m.roughness = v; });
      }
      if ('metalness' in primary) {
        addScrub('metalness', (m) => m.metalness ?? defaults.metalness, (m, v) => { if ('metalness' in m) m.metalness = v; });
      }
      if (primary.emissive?.getHexString) {
        wrap.append(colorCreate({
          label : fields.emissive.label,
          value : `#${primary.emissive.getHexString()}`,
          onInput(hex) {
            for (const { mats } of entries) for (const m of mats) m.emissive?.set?.(hex);
          },
          onChange(hex) {
            for (const { mats } of entries) for (const m of mats) m.emissive?.set?.(hex);
            recordMeta('emissive', hex);
            commit();
          },
        }));
      }
      if ('emissiveIntensity' in primary) {
        addScrub('emissiveIntensity', (m) => m.emissiveIntensity ?? defaults.emissiveIntensity, (m, v) => { if ('emissiveIntensity' in m) m.emissiveIntensity = v; });
      }
      if ('opacity' in primary) {
        addScrub('opacity', (m) => m.opacity ?? defaults.opacity, (m, v) => {
          if (!('opacity' in m)) return;
          m.opacity     = v;
          m.transparent = v < 0.999;
          m.needsUpdate = true;
        });
      }

      return wrap;
    },
  };
}
