// Location / Rotation (degrees) / Scale inspector section with multi-select "Multiple" display and Uniform scale toggle.
import { MathUtils }       from 'three';
import { vectorRowCreate } from '../../../ui-kit/widget/vectorRowCreate.js';

export const index = 20;

export function activate(ctx) {
  let syncActive = null;

  ctx.on('world:transformUpdated', () => syncActive?.());
  ctx.scope.add(() => { syncActive = null; });

  return {
    title    : ctx.settings.get('title'),
    supports : (selection) => Array.isArray(selection) && selection.length > 0,
    build(selection) {
      const world  = ctx.service.require('world');
      const editor = ctx.service.get('editor');
      const rows   = ctx.settings.get('rows');
      const axes   = ctx.settings.get('axes');

      const wrap = document.createElement('div');
      wrap.style.display       = 'flex';
      wrap.style.flexDirection = 'column';
      wrap.style.gap           = '8px';

      const objects = () => selection.map((id) => ({ id, obj: world.entity(id)?.object })).filter((x) => x.obj);
      const onlyLights = objects().length > 0 && objects().every((x) => x.obj.isLight);

      const readVec = (obj, key) => {
        if (key === 'position') return [obj.position.x, obj.position.y, obj.position.z];
        if (key === 'rotation') return [MathUtils.radToDeg(obj.rotation.x), MathUtils.radToDeg(obj.rotation.y), MathUtils.radToDeg(obj.rotation.z)];
        return [obj.scale.x, obj.scale.y, obj.scale.z];
      };

      const writeVec = (obj, key, axIdx, val, uniformRatio = null) => {
        if (key === 'position') {
          const arr = [obj.position.x, obj.position.y, obj.position.z];
          arr[axIdx] = val;
          obj.position.set(...arr);
        } else if (key === 'rotation') {
          const arr = [obj.rotation.x, obj.rotation.y, obj.rotation.z];
          arr[axIdx] = MathUtils.degToRad(val);
          obj.rotation.set(...arr);
        } else if (!obj.isLight) {
          const arr = [obj.scale.x, obj.scale.y, obj.scale.z];
          if (uniformRatio !== null) {
            arr[0] *= uniformRatio;
            arr[1] *= uniformRatio;
            arr[2] *= uniformRatio;
          } else {
            arr[axIdx] = val;
          }
          obj.scale.set(...arr);
        }
      };

      const rowWidgets = [];
      for (const cfg of rows) {
        if (cfg.key === 'scale' && onlyLights) continue;

        const w = vectorRowCreate({
          label      : cfg.label,
          unit       : cfg.unit,
          axes,
          step       : cfg.step,
          precision  : cfg.precision,
          resetTitle : cfg.resetTitle,
          uniform    : cfg.key === 'scale' ? { enabled: editor?.uniformScale?.get?.() ?? true, label: 'Uniform' } : null,
          onUniform  : (v) => editor?.uniformScale?.set?.(v),
          onReset() {
            const list = objects();
            for (const { obj } of list) {
              if (cfg.key === 'position') obj.position.set(...cfg.defaultValue);
              else if (cfg.key === 'rotation') obj.rotation.set(0, 0, 0);
              else if (!obj.isLight) obj.scale.set(...cfg.defaultValue);
            }
            world.notifyTransformChanged(list.map((x) => x.id), { commit: true });
          },
          onInput(axIdx, val) {
            applyChange(axIdx, val, false);
          },
          onChange(axIdx, val) {
            applyChange(axIdx, val, true);
          },
        });

        function applyChange(axIdx, val, commit) {
          const list = objects();
          const uniform = cfg.key === 'scale' && Boolean(editor?.uniformScale?.get?.());
          for (const { obj } of list) {
            if (uniform) {
              const prev = Math.abs(readVec(obj, 'scale')[axIdx]) > 1e-6 ? readVec(obj, 'scale')[axIdx] : 1;
              writeVec(obj, 'scale', axIdx, val, val / prev);
            } else {
              writeVec(obj, cfg.key, axIdx, val);
            }
          }
          world.notifyTransformChanged(list.map((x) => x.id), { commit });
        }

        wrap.append(w.root);
        rowWidgets.push({ cfg, widget: w });
      }

      const syncValues = () => {
        if (!wrap.isConnected) return;
        const list = objects();
        if (!list.length) return;
        for (const { cfg, widget } of rowWidgets) {
          const first = readVec(list[0].obj, cfg.key);
          const mixed = [false, false, false];
          for (let i = 1; i < list.length; i += 1) {
            const v = readVec(list[i].obj, cfg.key);
            for (let a = 0; a < 3; a += 1) if (Math.abs(v[a] - first[a]) > 1e-4) mixed[a] = true;
          }
          widget.setValues(first, mixed);
        }
      };

      syncActive = syncValues;
      globalThis.queueMicrotask(syncValues);
      return wrap;
    },
  };
}
