// Inspector section for Camera Preset entities: preset type (static/dolly/orbit), FOV, path/orbit controls, and Preview button.
import { buttonCreate }      from '../../../ui-kit/widget/buttonCreate.js';
import { checkboxCreate }    from '../../../ui-kit/widget/checkboxCreate.js';
import { dropdownCreate }    from '../../../ui-kit/widget/dropdownCreate.js';
import { scrubNumberCreate } from '../../../ui-kit/widget/scrubNumberCreate.js';

export const index = 35;

export function activate(ctx) {
  return {
    title    : ctx.settings.get('title'),
    supports : (selection) => {
      if (!Array.isArray(selection) || selection.length !== 1) return false;
      const world = ctx.service.get('world');
      return Boolean(world?.entity(selection[0])?.object?.userData?.isCameraPreset);
    },
    build(selection) {
      const world  = ctx.service.require('world');
      const get    = ctx.settings.get;
      const fields = get('fields');
      const labels = get('labels');
      const entry  = world.entity(selection[0]);

      const wrap = document.createElement('div');
      wrap.style.display       = 'flex';
      wrap.style.flexDirection = 'column';
      wrap.style.gap           = '6px';
      if (!entry?.object?.userData?.cameraPreset) return wrap;

      const entityId = entry.data.id;
      const cfg      = entry.object.userData.cameraPreset;

      const notifyChange = () => {
        entry.object.userData.presetType = cfg.presetType;
        ctx.emit('world:changed', { reason: 'cameraProperty', id: entityId });
      };

      const addScrub = (label, fSpec, initial, setter) => {
        const row = document.createElement('div');
        row.className = 'lp-editor-field';
        const lbl = document.createElement('span');
        lbl.className   = 'lp-editor-field__label';
        lbl.textContent = label;
        const sc = scrubNumberCreate({
          value     : initial,
          step      : fSpec.step,
          precision : fSpec.precision,
          min       : fSpec.min ?? -Infinity,
          max       : fSpec.max ?? Infinity,
          onInput   : (v) => setter(v),
          onChange  : (v) => { setter(v); notifyChange(); },
        });
        row.append(lbl, sc.root);
        return row;
      };

      const addVec3Row = (label, vec, setter) => {
        const f = fields.offset;
        const row = document.createElement('div');
        row.className = 'lp-editor-field';
        const lbl = document.createElement('span');
        lbl.className   = 'lp-editor-field__label';
        lbl.textContent = label;
        const group = document.createElement('div');
        group.style.display = 'grid';
        group.style.gridTemplateColumns = 'repeat(3, minmax(0, 1fr))';
        group.style.gap = '4px';
        group.style.flex = '1';
        ['X', 'Y', 'Z'].forEach((axis, idx) => {
          const sc = scrubNumberCreate({
            value     : vec[idx] ?? 0,
            step      : f.step,
            precision : f.precision,
            min       : f.min,
            max       : f.max,
            onInput   : (v) => { vec[idx] = v; setter(vec); },
            onChange  : (v) => { vec[idx] = v; setter(vec); notifyChange(); },
          });
          sc.root.title = `${label} ${axis}`;
          group.append(sc.root);
        });
        row.append(lbl, group);
        return row;
      };

      const modeFieldsWrap = document.createElement('div');
      modeFieldsWrap.style.display       = 'flex';
      modeFieldsWrap.style.flexDirection = 'column';
      modeFieldsWrap.style.gap           = '6px';

      const buildTargetOptions = () => {
        const opts = [{ value: '', label: get('noneTargetLabel') }];
        for (const e of world.entities()) {
          if (e.data.id === entityId) continue;
          opts.push({ value: e.data.id, label: e.object?.name || e.data.name || e.data.id });
        }
        return opts;
      };

      const rebuildModeFields = () => {
        modeFieldsWrap.replaceChildren();
        if (cfg.presetType === 'dolly') {
          modeFieldsWrap.append(
            addScrub(fields.durationSec.label, fields.durationSec, cfg.durationSec, (v) => { cfg.durationSec = v; }),
            addVec3Row(labels.startOffset, cfg.startOffset, (v) => { cfg.startOffset = v; }),
            addVec3Row(labels.endOffset, cfg.endOffset, (v) => { cfg.endOffset = v; }),
            checkboxCreate({
              label    : labels.loop,
              value    : Boolean(cfg.loop),
              onChange : (v) => { cfg.loop = Boolean(v); notifyChange(); },
            }),
            checkboxCreate({
              label    : labels.pingPong,
              value    : Boolean(cfg.pingPong),
              onChange : (v) => { cfg.pingPong = Boolean(v); notifyChange(); },
            }),
            dropdownCreate({
              label    : labels.lookAtTarget,
              value    : cfg.lookAtTargetId || '',
              options  : buildTargetOptions(),
              onChange : (v) => { cfg.lookAtTargetId = v; notifyChange(); },
            }),
          );
        } else if (cfg.presetType === 'orbit') {
          modeFieldsWrap.append(
            addScrub(fields.radius.label, fields.radius, cfg.radius, (v) => { cfg.radius = v; }),
            addScrub(fields.height.label, fields.height, cfg.height, (v) => { cfg.height = v; }),
            addScrub(fields.speedDegPerSec.label, fields.speedDegPerSec, cfg.speedDegPerSec, (v) => { cfg.speedDegPerSec = v; }),
            dropdownCreate({
              label    : labels.lookAtTarget,
              value    : cfg.lookAtTargetId || '',
              options  : buildTargetOptions(),
              onChange : (v) => { cfg.lookAtTargetId = v; notifyChange(); },
            }),
          );
        }
      };

      wrap.append(
        dropdownCreate({
          label    : labels.presetType,
          value    : cfg.presetType,
          options  : get('presetTypes'),
          onChange : (v) => {
            cfg.presetType = v;
            notifyChange();
            rebuildModeFields();
          },
        }),
        addScrub(fields.fov.label, fields.fov, cfg.fov, (v) => { cfg.fov = v; }),
        modeFieldsWrap,
        buttonCreate({
          label   : labels.previewButton,
          onClick : () => ctx.emit('world:activateCameraPreset', { id: entityId }),
        }),
        buttonCreate({
          label   : labels.stopButton,
          onClick : () => ctx.emit('world:activateCameraPreset', { id: null }),
        }),
      );

      rebuildModeFields();
      return wrap;
    },
  };
}
