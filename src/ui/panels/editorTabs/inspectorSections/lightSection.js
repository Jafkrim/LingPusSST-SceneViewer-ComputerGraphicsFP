import * as THREE from 'three';
import defaultUiSettings from '@/config/uiSettings.json';
import toolSettings from '@/config/toolSettings.json';
import { clamp, roundToPrecision } from '@/utils/math.js';
import { attachUeNumericScrubber } from '@/utils/numericScrubber.js';

const LIGHT_SETTINGS = toolSettings.lightSection;

export const title = LIGHT_SETTINGS.title;

export function supports(selectedObjects) {
  if (!Array.isArray(selectedObjects) || selectedObjects.length === 0) return false;
  if (!selectedObjects.every((obj) => Boolean(obj?.isLight))) return false;
  // Mixed light types (e.g. point + directional) only expose the Transform section.
  const firstType = selectedObjects[0].type;
  return selectedObjects.every((obj) => obj.type === firstType);
}

export function createSection({ eventBus }) {
  let activeLights = [];
  let rowRefreshers = [];
  let signature = '';

  const multipleLabel = defaultUiSettings.inspectorPanel.multipleValueText;

  const el = document.createElement('div');
  el.className = 'hud-ed__group';

  const heading = document.createElement('div');
  heading.className = 'hud-ed__group-title';
  heading.textContent = title;

  const body = document.createElement('div');
  body.className = 'hud-insp__light-grid';
  body.style.display = 'flex';
  body.style.flexDirection = 'column';
  body.style.gap = `calc(${LIGHT_SETTINGS.gapPx}px * var(--ui-scale, 1))`;

  el.append(heading, body);

  const emitChanged = (property) => {
    for (const light of activeLights) {
      eventBus?.emit?.('scene:changed', {
        reason: 'light',
        id: light.userData?.entityId ?? light.uuid,
        property,
      });
    }
  };

  /** Shared value across all selected lights (via `get`), or `null` when they differ. */
  const readShared = (get, precision = 4) => {
    if (activeLights.length === 0) return null;
    const first = get(activeLights[0]);
    const tolerance = 10 ** -precision;
    for (let i = 1; i < activeLights.length; i += 1) {
      const v = get(activeLights[i]);
      if (typeof first === 'number' && typeof v === 'number') {
        if (Math.abs(v - first) > tolerance) return null;
      } else if (v !== first) {
        return null;
      }
    }
    return first;
  };

  const sharedSig = (get, precision) => (readShared(get, precision) === null ? 'm' : 's');

  const makeNumberRow = (labelText, fieldCfg, { get, set }) => {
    const step = fieldCfg.step;
    const precision = fieldCfg.precision;
    const min = fieldCfg.min ?? 0;
    const max = fieldCfg.max ?? Infinity;
    const shared = readShared(get, precision);
    const isMixed = shared === null;

    const row = document.createElement('div');
    row.className = 'hud-vtb__form-row';

    const label = document.createElement('span');
    label.textContent = labelText;

    const input = document.createElement('input');
    input.className = 'hud-vtb__num-input';

    const refresh = () => {
      if (isMixed || document.activeElement === input) return;
      const next = readShared(get, precision);
      if (next !== null) input.value = String(next);
    };

    if (isMixed) {
      input.type = 'text';
      input.value = multipleLabel;
      input.disabled = true;
      input.readOnly = true;
      row.append(label, input);
      rowRefreshers.push({ sig: () => sharedSig(get, precision), refresh });
      return row;
    }

    input.type = 'number';
    input.step = String(step);
    input.value = String(shared);

    const commit = () => {
      const parsed = Number(input.value);
      if (!Number.isFinite(parsed)) {
        input.value = String(readShared(get, precision) ?? '');
        return;
      }
      const next = clamp(parsed, min, max);
      input.value = String(next);
      set(next);
    };

    input.addEventListener('change', commit);
    input.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') {
        commit();
        input.blur();
      } else if (e.key === 'Escape') {
        input.value = String(readShared(get, precision) ?? '');
        input.blur();
      }
    });

    for (const handle of [label, input]) {
      attachUeNumericScrubber({
        handleEl: handle,
        inputEl: input,
        canDrag: () => activeLights.length > 0,
        getValue: () => Number(input.value) || 0,
        getStep: () => step,
        getPrecision: () => precision,
        getMin: () => min,
        getMax: () => max,
        setValue: (next) => {
          input.value = String(next);
          set(next);
        },
      });
    }

    row.append(label, input);
    rowRefreshers.push({ sig: () => sharedSig(get, precision), refresh });
    return row;
  };

  const render = (selectedObjects = []) => {
    activeLights = supports(selectedObjects) ? [...selectedObjects] : [];
    rowRefreshers = [];
    body.innerHTML = '';
    if (activeLights.length === 0) {
      signature = '';
      return;
    }

    const { labels, fields } = LIGHT_SETTINGS;
    const sample = activeLights[0];

    const colorRow = document.createElement('div');
    colorRow.className = 'hud-vtb__form-row';
    const colorLabel = document.createElement('span');
    colorLabel.textContent = labels.color;
    const colorInput = document.createElement('input');
    colorInput.type = 'color';
    const colorOf = (light) => `#${light.color.getHexString()}`;
    const sharedColor = readShared(colorOf);
    colorInput.value = sharedColor ?? colorOf(sample);
    colorInput.classList.toggle('is-mixed', sharedColor === null);
    if (sharedColor === null) colorInput.title = multipleLabel;
    colorInput.addEventListener('input', () => {
      for (const light of activeLights) light.color.set(colorInput.value);
      colorInput.classList.remove('is-mixed');
      colorInput.title = '';
      emitChanged('color');
    });
    colorRow.append(colorLabel, colorInput);
    body.appendChild(colorRow);
    rowRefreshers.push({
      sig: () => (readShared(colorOf) === null ? 'm' : 's'),
      refresh: () => {
        const next = readShared(colorOf);
        if (next !== null && document.activeElement !== colorInput) colorInput.value = next;
      },
    });

    const addNumber = (labelText, fieldCfg, get, set) => {
      body.appendChild(
        makeNumberRow(labelText, fieldCfg, {
          get,
          set: (v) => {
            for (const light of activeLights) set(light, v);
            emitChanged(fieldCfg.property ?? labelText);
          },
        })
      );
    };

    addNumber(labels.intensity, { ...fields.intensity, property: 'intensity' }, (l) => l.intensity, (l, v) => {
      l.intensity = v;
    });

    if (sample.isPointLight || sample.isSpotLight) {
      addNumber(labels.distance, { ...fields.distance, property: 'distance' }, (l) => l.distance, (l, v) => {
        l.distance = v;
      });
    }

    if (sample.isSpotLight) {
      addNumber(
        labels.coneAngle,
        { ...fields.coneAngle, property: 'angle' },
        (l) => roundToPrecision(l.angle * THREE.MathUtils.RAD2DEG, fields.coneAngle.precision),
        (l, deg) => {
          l.angle = deg * THREE.MathUtils.DEG2RAD;
        }
      );
      addNumber(labels.penumbra, { ...fields.penumbra, property: 'penumbra' }, (l) => l.penumbra, (l, v) => {
        l.penumbra = v;
      });
    }

    if (sample.isRectAreaLight) {
      addNumber(labels.width, { ...fields.width, property: 'width' }, (l) => l.width, (l, v) => {
        l.width = v;
      });
      addNumber(labels.height, { ...fields.height, property: 'height' }, (l) => l.height, (l, v) => {
        l.height = v;
      });
    }

    if (!sample.isRectAreaLight) {
      const shadowRow = document.createElement('label');
      shadowRow.className = 'hud-ed__check-row';
      const shadowLabel = document.createElement('span');
      shadowLabel.textContent = labels.castShadow;
      const shadowCheck = document.createElement('input');
      shadowCheck.type = 'checkbox';
      const shadowOf = (light) => Boolean(light.castShadow);
      const applyShadowState = () => {
        const shared = readShared(shadowOf);
        shadowCheck.indeterminate = shared === null;
        shadowCheck.checked = shared === true;
      };
      applyShadowState();
      shadowCheck.addEventListener('change', () => {
        // From the mixed ("-") state a click sets every light to the clicked value.
        const next = shadowCheck.checked;
        for (const light of activeLights) light.castShadow = next;
        shadowCheck.indeterminate = false;
        emitChanged('castShadow');
      });
      shadowRow.append(shadowLabel, shadowCheck);
      body.appendChild(shadowRow);
      rowRefreshers.push({
        sig: () => (readShared(shadowOf) === null ? 'm' : 's'),
        refresh: applyShadowState,
      });
    }

    signature = rowRefreshers.map((r) => r.sig()).join('');
  };

  /** Updates values in place; only rebuilds when a field flips between shared and mixed. */
  const syncValues = (selectedObjects = activeLights) => {
    if (!supports(selectedObjects)) {
      render(selectedObjects);
      return;
    }
    const sameSelection =
      selectedObjects.length === activeLights.length &&
      selectedObjects.every((o, i) => o === activeLights[i]);
    if (!sameSelection) {
      render(selectedObjects);
      return;
    }
    const nextSig = rowRefreshers.map((r) => r.sig()).join('');
    const busy = document.activeElement && body.contains(document.activeElement);
    if (nextSig !== signature && !busy) {
      render(selectedObjects);
      return;
    }
    for (const row of rowRefreshers) row.refresh();
  };

  return {
    el,
    render,
    syncValues,
    dispose() {
      el.remove();
    },
  };
}
