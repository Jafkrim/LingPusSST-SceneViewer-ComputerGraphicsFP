import * as THREE from 'three';
import { attachUeNumericScrubber } from '@/utils/numericScrubber.js';

export const title = 'Light';
export const order = 20;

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
  body.style.gap = 'calc(6px * var(--ui-scale, 1))';

  el.append(heading, body);

  const emitChanged = (property) => {
    if (!activeLight) return;
    eventBus?.emit?.('scene:changed', {
      reason: 'light',
      id: activeLight.userData?.entityId ?? activeLight.uuid,
      property,
    });
  };

  const makeNumberRow = (labelText, { get, set, step = 0.1, precision = 2, min = 0, max = Infinity }) => {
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
      const next = Math.min(max, Math.max(min, parsed));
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

    // 1. Color
    const colorRow = document.createElement('div');
    colorRow.className = 'hud-vtb__form-row';
    const colorLabel = document.createElement('span');
    colorLabel.textContent = 'Color';
    const colorInput = document.createElement('input');
    colorInput.type = 'color';
    colorInput.value = `#${activeLight.color.getHexString()}`;
    colorInput.addEventListener('input', () => {
      activeLight.color.set(colorInput.value);
      emitChanged('color');
    });
    colorRow.append(colorLabel, colorInput);
    body.appendChild(colorRow);

    // 2. Intensity
    body.appendChild(
      makeNumberRow('Intensity', {
        get: () => activeLight.intensity,
        set: (v) => {
          activeLight.intensity = v;
          emitChanged('intensity');
        },
        step: 0.1,
        precision: 2,
        min: 0,
      })
    );

    // 3. Distance / Attenuation Range (PointLight & SpotLight)
    if (activeLight.isPointLight || activeLight.isSpotLight) {
      body.appendChild(
        makeNumberRow('Range (m)', {
          get: () => activeLight.distance,
          set: (v) => {
            activeLight.distance = v;
            emitChanged('distance');
          },
          step: 0.5,
          precision: 2,
          min: 0,
        })
      );
    }

    // 4. Cone Angle & Penumbra (SpotLight)
    if (activeLight.isSpotLight) {
      body.appendChild(
        makeNumberRow('Cone Angle (°)', {
          get: () => Math.round(activeLight.angle * THREE.MathUtils.RAD2DEG * 100) / 100,
          set: (deg) => {
            activeLight.angle = deg * THREE.MathUtils.DEG2RAD;
            emitChanged('angle');
          },
          step: 0.5,
          precision: 2,
          min: 1,
          max: 89,
        })
      );
      body.appendChild(
        makeNumberRow('Penumbra', {
          get: () => activeLight.penumbra,
          set: (v) => {
            activeLight.penumbra = v;
            emitChanged('penumbra');
          },
          step: 0.02,
          precision: 2,
          min: 0,
          max: 1,
        })
      );
    }

    // 5. Width & Height (RectAreaLight)
    if (activeLight.isRectAreaLight) {
      body.appendChild(
        makeNumberRow('Width (m)', {
          get: () => activeLight.width,
          set: (v) => {
            activeLight.width = v;
            emitChanged('width');
          },
          step: 0.1,
          precision: 2,
          min: 0.05,
        })
      );
      body.appendChild(
        makeNumberRow('Height (m)', {
          get: () => activeLight.height,
          set: (v) => {
            activeLight.height = v;
            emitChanged('height');
          },
          step: 0.1,
          precision: 2,
          min: 0.05,
        })
      );
    }

    // 6. Cast Shadows (Directional, Point, Spot)
    if (!activeLight.isRectAreaLight) {
      const shadowRow = document.createElement('label');
      shadowRow.className = 'hud-ed__check-row';
      const shadowLabel = document.createElement('span');
      shadowLabel.textContent = 'Cast Shadows';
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
