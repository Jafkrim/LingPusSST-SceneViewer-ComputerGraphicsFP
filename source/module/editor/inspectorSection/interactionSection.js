// Inspector section for binding runtime interaction/action metadata to an entity.
import { checkboxCreate } from '../../../ui-kit/widget/checkboxCreate.js';
import { dropdownCreate } from '../../../ui-kit/widget/dropdownCreate.js';

export const index = 40;

function textField(label, value, placeholder, onCommit) {
  const row = document.createElement('label');
  row.className = 'lp-editor-field';
  const lbl = document.createElement('span');
  lbl.className   = 'lp-editor-field__label';
  lbl.textContent = label;
  const inp = document.createElement('input');
  inp.type        = 'text';
  inp.className   = 'lp-input';
  inp.value       = value ?? '';
  inp.placeholder = placeholder ?? '';
  inp.addEventListener('change', () => onCommit(inp.value.trim()));
  row.append(lbl, inp);
  return row;
}

export function activate(ctx) {
  return {
    title    : ctx.settings.get('title'),
    supports : (selection) => {
      if (!Array.isArray(selection) || selection.length !== 1) return false;
      const obj = ctx.service.get('world')?.entity(selection[0])?.object;
      return Boolean(obj && !obj.isLight);
    },
    build(selection) {
      const world   = ctx.service.require('world');
      const actions = ctx.settings.get('actions');
      const labels  = ctx.settings.get('labels');
      const entry   = world.entity(selection[0]);

      const wrap = document.createElement('div');
      wrap.style.display       = 'flex';
      wrap.style.flexDirection = 'column';
      wrap.style.gap           = '6px';
      if (!entry) return wrap;

      const { data } = entry;
      const paramsBox = document.createElement('div');
      paramsBox.style.display       = 'flex';
      paramsBox.style.flexDirection = 'column';
      paramsBox.style.gap           = '6px';

      const emitChange = () => {
        ctx.emit('world:changed', { reason: 'interactionProperty', id: data.id });
      };

      const renderFields = () => {
        paramsBox.replaceChildren();
        const inter = data.metadata?.interaction;
        if (!inter) return;

        paramsBox.append(dropdownCreate({
          label   : labels.action,
          value   : inter.action ?? actions[0],
          options : actions,
          onChange(next) {
            inter.action = next;
            inter.params = inter.params ?? {};
            emitChange();
            renderFields();
          },
        }));

        paramsBox.append(textField(labels.prompt, inter.prompt ?? '', labels.promptPlaceholder, (val) => {
          inter.prompt = val;
          emitChange();
        }));

        const act = inter.action ?? actions[0];
        inter.params = inter.params ?? {};

        if (act === 'info') {
          paramsBox.append(textField(labels.infoTitle, inter.params.title ?? '', data.name || data.id, (val) => {
            inter.params.title = val;
            emitChange();
          }));
          paramsBox.append(textField(labels.infoBody, inter.params.body ?? '', labels.infoBodyPlaceholder, (val) => {
            inter.params.body = val;
            emitChange();
          }));
        } else {
          paramsBox.append(textField(labels.targetId, inter.params.targetId ?? '', labels.targetIdPlaceholder, (val) => {
            if (val) inter.params.targetId = val;
            else delete inter.params.targetId;
            emitChange();
          }));
        }
      };

      wrap.append(checkboxCreate({
        label : labels.enabled,
        value : Boolean(data.metadata?.interaction),
        onChange(enabled) {
          data.metadata = data.metadata ?? {};
          if (enabled) {
            data.metadata.interaction = data.metadata.interaction ?? {
              action : actions[0],
              prompt : labels.defaultPrompt,
              params : {},
            };
          } else {
            delete data.metadata.interaction;
          }
          emitChange();
          renderFields();
        },
      }));

      wrap.append(paramsBox);
      renderFields();
      return wrap;
    },
  };
}
