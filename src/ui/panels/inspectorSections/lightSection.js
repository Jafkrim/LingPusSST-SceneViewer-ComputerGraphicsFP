import * as THREE from 'three';
import toolSettings from '@/config/toolSettings.json';
import { clamp, roundToPrecision } from '@/utils/math.js';
import { attachUeNumericScrubber } from '@/utils/numericScrubber.js';

const LIGHT_SETTINGS = toolSettings.lightSection;

export const title = LIGHT_SETTINGS.title;
export const order = LIGHT_SETTINGS.order;

export function supports(selectedObjects) {
  return Array.isArray(selectedObjects) && selectedObjects.length === 1 && Boolean(selectedObjects[0]?.isLight);
}

export function createSection({ eventBus }) {
  let activeLight = null;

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
    if (!activeLight) return;
    eventBus?.emit?.('scene:changed', {
      reason: 'light',
      id: activeLight.userData?.entityId ?? activeLight.uuid,
      property,
    });
  };

  const makeNumberRow = (labelText, fieldCfg, { get, set }) => {
    const step = fieldCfg.step;
    const precision = fieldCfg.precision;
    const min = fieldCfg.min ?? 0;
    const max = fieldCfg.max ?? Infinity;

    const row = document.createElement('div');
    row.className = 'hud-vtb__form-row';

    const label = document.createElement('span');
    label.textContent = labelText;

    const input = document.createElement('input');
    input.type = 'number';
    input.className = 'hud-vtb__num-input';
    input.step = String(step);
    input.value = String(get());

    const commit = () => {
      const parsed = Number(input.value);
      if (!Number.isFinite(parsed)) {
        input.value = String(get());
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
        input.value = String(get());
        input.blur();
      }
    });

    for (const handle of [label, input]) {
      attachUeNumericScrubber({
        handleEl: handle,
        inputEl: input,
        canDrag: () => Boolean(activeLight),
        getValue: get,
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
    return row;
  };

  const render = (selectedObjects = []) => {
    activeLight = supports(selectedObjects) ? selectedObjects[0] : null;
    body.innerHTML = '';
    if (!activeLight) return;

    const { labels, fields } = LIGHT_SETTINGS;

    const colorRow = document.createElement('div');
    colorRow.className = 'hud-vtb__form-row';
    const colorLabel = document.createElement('span');
    colorLabel.textContent = labels.color;
    const colorInput = document.createElement('input');
    colorInput.type = 'color';
    colorInput.value = `#${activeLight.color.getHexString()}`;
    colorInput.addEventListener('input', () => {
      activeLight.color.set(colorInput.value);
      emitChanged('color');
    });
    colorRow.append(colorLabel, colorInput);
    body.appendChild(colorRow);

    body.appendChild(
      makeNumberRow(labels.intensity, fields.intensity, {
        get: () => activeLight.intensity,
        set: (v) => {
          activeLight.intensity = v;
          emitChanged('intensity');
        },
      })
    );

    if (activeLight.isPointLight || activeLight.isSpotLight) {
      body.appendChild(
        makeNumberRow(labels.distance, fields.distance, {
          get: () => activeLight.distance,
          set: (v) => {
            activeLight.distance = v;
            emitChanged('distance');
          },
        })
      );
    }

    if (activeLight.isSpotLight) {
      body.appendChild(
        makeNumberRow(labels.coneAngle, fields.coneAngle, {
          get: () =>
            roundToPrecision(activeLight.angle * THREE.MathUtils.RAD2DEG, fields.coneAngle.precision),
          set: (deg) => {
            activeLight.angle = deg * THREE.MathUtils.DEG2RAD;
            emitChanged('angle');
          },
        })
      );
      body.appendChild(
        makeNumberRow(labels.penumbra, fields.penumbra, {
          get: () => activeLight.penumbra,
          set: (v) => {
            activeLight.penumbra = v;
            emitChanged('penumbra');
          },
        })
      );
    }

    if (activeLight.isRectAreaLight) {
      body.appendChild(
        makeNumberRow(labels.width, fields.width, {
          get: () => activeLight.width,
          set: (v) => {
            activeLight.width = v;
            emitChanged('width');
          },
        })
      );
      body.appendChild(
        makeNumberRow(labels.height, fields.height, {
          get: () => activeLight.height,
          set: (v) => {
            activeLight.height = v;
            emitChanged('height');
          },
        })
      );
    }

    if (!activeLight.isRectAreaLight) {
      const shadowRow = document.createElement('label');
      shadowRow.className = 'hud-ed__check-row';
      const shadowLabel = document.createElement('span');
      shadowLabel.textContent = labels.castShadow;
      const shadowCheck = document.createElement('input');
      shadowCheck.type = 'checkbox';
      shadowCheck.checked = Boolean(activeLight.castShadow);
      shadowCheck.addEventListener('change', () => {
        activeLight.castShadow = shadowCheck.checked;
        emitChanged('castShadow');
      });
      shadowRow.append(shadowLabel, shadowCheck);
      body.appendChild(shadowRow);
    }
  };

  return {
    el,
    render,
    syncValues: render,
    dispose() {
      el.remove();
    },
  };
}
