import * as THREE from 'three';
import defaultUiSettings from '@/config/uiSettings.json';
import toolSettings from '@/config/toolSettings.json';
import { roundToPrecision } from '@/utils/math.js';
import { syncLightTransform } from '@/world/presetLight.js';
import { attachUeNumericScrubber } from '@/utils/numericScrubber.js';

const DEG2RAD = THREE.MathUtils.DEG2RAD;
const RAD2DEG = THREE.MathUtils.RAD2DEG;
const TRANSFORM_SETTINGS = toolSettings.transformSection;

export function getTitle(config) {
  return config?.inspectorPanel?.transformSectionTitle ?? defaultUiSettings.inspectorPanel.transformSectionTitle;
}

export function createSection({ eventBus, config = defaultUiSettings }) {
  let currentConfig = config;
  let selectedObjects = [];
  const inputs = new Map();
  const resetButtons = new Map();

  const getInspCfg = () => ({
    ...defaultUiSettings.inspectorPanel,
    ...(currentConfig?.inspectorPanel ?? {}),
  });

  const scaleRowCfg = (getInspCfg().rows ?? []).find((r) => r.key === 'scale');
  let uniformScale = Boolean(scaleRowCfg?.uniformToggle?.enabledDefault);

  const defaultUniformScale = uniformScale;

  const el = document.createElement('div');
  el.className = 'hud-ed__group';

  const titleEl = document.createElement('div');
  titleEl.className = 'hud-ed__group-title';
  titleEl.textContent = getTitle(currentConfig);

  const gridEl = document.createElement('div');
  gridEl.className = 'hud-insp__transform-grid';

  el.append(titleEl, gridEl);

  const getSingleObject = () => (selectedObjects.length === 1 ? selectedObjects[0] : null);

  /** Runs `fn` with uniform scaling disabled (multi-selection always writes the exact axis value). */
  const withoutUniform = (fn) => {
    const prev = uniformScale;
    uniformScale = false;
    try {
      fn();
    } finally {
      uniformScale = prev;
    }
  };

  /**
   * Snapshot used for multi-selection scaling: the selection pivot (centroid of world positions,
   * exactly what the viewport gizmo uses) plus every object's starting scale and world position.
   */
  const captureScaleBaseline = () => {
    const pivot = new THREE.Vector3();
    const worldPos = new THREE.Vector3();
    const starts = new Map();
    for (const target of selectedObjects) {
      target.updateWorldMatrix(true, false);
      target.getWorldPosition(worldPos);
      starts.set(target, { scale: target.scale.clone(), worldPos: worldPos.clone() });
      pivot.add(worldPos);
    }
    pivot.divideScalar(Math.max(1, selectedObjects.length));
    return { multi: true, pivot, starts };
  };

  /** Moves every scaled object so the selection scales toward the pivot (gizmo location), not each origin. */
  const repositionAroundPivot = (baseline) => {
    const mult = new THREE.Vector3();
    const next = new THREE.Vector3();
    for (const target of selectedObjects) {
      const start = baseline.starts.get(target);
      if (!start || target.isLight) continue;
      mult.set(
        Math.abs(start.scale.x) > 1e-9 ? target.scale.x / start.scale.x : 1,
        Math.abs(start.scale.y) > 1e-9 ? target.scale.y / start.scale.y : 1,
        Math.abs(start.scale.z) > 1e-9 ? target.scale.z / start.scale.z : 1
      );
      next.copy(start.worldPos).sub(baseline.pivot).multiply(mult).add(baseline.pivot);
      if (target.parent) {
        target.parent.updateWorldMatrix(true, false);
        target.parent.worldToLocal(next);
      }
      target.position.copy(next);
      target.updateMatrixWorld(true);
      eventBus?.emit?.('scene:changed', {
        reason: 'transform',
        id: target.userData?.entityId ?? target.uuid,
        property: 'position',
      });
    }
  };

  /** Writes one axis value to every selected object (uniform ratio only applies to a single object). */
  const writeToSelection = (rowKey, axisIndex, rawValue, precision, baselineAxes = null) => {
    if (selectedObjects.length === 1) {
      writeAxisDisplayValue(selectedObjects[0], rowKey, axisIndex, rawValue, precision, baselineAxes);
      return;
    }
    const isScale = rowKey === 'scale';
    // Uniform scaling keeps every object's own axis proportions; otherwise write the exact axis value.
    const keepUniform = isScale && uniformScale;
    const baseline = isScale ? (baselineAxes?.multi ? baselineAxes : captureScaleBaseline()) : null;
    const run = () => {
      for (const target of selectedObjects) {
        if (isScale && baseline.starts.has(target) && !target.isLight) {
          // Always derive from the drag-start scale so scrubbing never accumulates drift.
          target.scale.copy(baseline.starts.get(target).scale);
        }
        writeAxisDisplayValue(target, rowKey, axisIndex, rawValue, precision);
      }
    };
    if (keepUniform) run();
    else withoutUniform(run);
    if (isScale) repositionAroundPivot(baseline);
  };

  /** Shared display value for an axis across the selection, or `null` when objects differ. */
  const readSharedAxisValue = (rowKey, axisIndex, precision) => {
    if (selectedObjects.length === 0) return null;
    const first = readAxisDisplayValue(selectedObjects[0], rowKey, axisIndex, precision);
    const tolerance = 10 ** -precision;
    for (let i = 1; i < selectedObjects.length; i += 1) {
      const v = readAxisDisplayValue(selectedObjects[i], rowKey, axisIndex, precision);
      if (Math.abs(v - first) > tolerance) return null;
    }
    return first;
  };

  const allLights = () => selectedObjects.length > 0 && selectedObjects.every((o) => o?.isLight);

  /** Signature of which axes are shared, so multi-selection can re-render when that changes. */
  const computeSharedSignature = () => {
    const inspCfg = getInspCfg();
    const parts = [];
    for (const rowCfg of inspCfg.rows ?? []) {
      for (let i = 0; i < 3; i += 1) {
        parts.push(readSharedAxisValue(rowCfg.key, i, rowCfg.precision) === null ? 'm' : 's');
      }
    }
    return parts.join('');
  };
  let sharedSignature = '';

  const readAxisDisplayValue = (obj, rowKey, axisIndex, precision) => {
    const axisProp = axisIndex === 0 ? 'x' : axisIndex === 1 ? 'y' : 'z';
    if (rowKey === 'rotation') {
      return roundToPrecision(obj.rotation[axisProp] * RAD2DEG, precision);
    }
    return roundToPrecision(obj[rowKey][axisProp], precision);
  };

  const applyScaleAxisValue = (obj, axisIndex, nextPrimaryRaw, precision, baselineAxes = null) => {
    if (obj?.isLight) {
      obj.scale.set(1, 1, 1);
      return;
    }
    const num = Number(nextPrimaryRaw);
    if (!Number.isFinite(num)) return;

    const minScale = 10 ** -precision;
    const safePrimary = num === 0 ? minScale : num;
    const props = ['x', 'y', 'z'];

    if (!uniformScale) {
      obj.scale[props[axisIndex]] = safePrimary;
    } else {
      const refAxes = baselineAxes ?? [obj.scale.x, obj.scale.y, obj.scale.z];
      const refPrimary = refAxes[axisIndex];

      for (let i = 0; i < 3; i += 1) {
        if (i === axisIndex) {
          obj.scale[props[i]] = roundToPrecision(safePrimary, precision);
        } else if (Math.abs(refPrimary) > minScale) {
          const ratio = refAxes[i] / refPrimary;
          const scaled = roundToPrecision(safePrimary * ratio, precision);
          obj.scale[props[i]] = scaled === 0 ? minScale : scaled;
        } else {
          obj.scale[props[i]] = roundToPrecision(safePrimary, precision);
        }
      }
    }

    obj.updateMatrixWorld(true);
    eventBus?.emit?.('scene:changed', {
      reason: 'transform',
      id: obj.userData?.entityId ?? obj.uuid,
      property: 'scale',
    });
  };

  const writeAxisDisplayValue = (obj, rowKey, axisIndex, rawDisplayValue, precision, baselineAxes = null) => {
    if (rowKey === 'scale') {
      applyScaleAxisValue(obj, axisIndex, rawDisplayValue, precision, baselineAxes);
      return;
    }

    const num = Number(rawDisplayValue);
    if (!Number.isFinite(num)) return;

    const axisProp = axisIndex === 0 ? 'x' : axisIndex === 1 ? 'y' : 'z';
    if (rowKey === 'rotation') {
      obj.rotation[axisProp] = num * DEG2RAD;
    } else {
      obj.position[axisProp] = num;
    }

    if (obj?.isLight) {
      syncLightTransform(obj);
    } else {
      obj.updateMatrixWorld(true);
    }
    eventBus?.emit?.('scene:changed', {
      reason: 'transform',
      id: obj.userData?.entityId ?? obj.uuid,
      property: rowKey,
    });
  };

  const isRowAtDefault = (obj, rowCfg) => {
    const defaults = rowCfg.defaultValue ?? [0, 0, 0];
    const precision = rowCfg.precision;
    for (let i = 0; i < 3; i += 1) {
      const current = readAxisDisplayValue(obj, rowCfg.key, i, precision);
      const target = roundToPrecision(defaults[i], precision);
      if (Math.abs(current - target) > 10 ** -precision) {
        return false;
      }
    }
    return true;
  };

  const syncValues = () => {
    if (selectedObjects.length === 0) return;

    if (selectedObjects.length > 1 && computeSharedSignature() !== sharedSignature) {
      const busy = document.activeElement && el.contains(document.activeElement);
      if (!busy) {
        render(selectedObjects);
        return;
      }
    }

    const inspCfg = getInspCfg();
    for (const rowCfg of inspCfg.rows ?? []) {
      const precision = rowCfg.precision;
      for (let i = 0; i < 3; i += 1) {
        const input = inputs.get(`${rowCfg.key}:${i}`);
        if (!input || input.disabled || document.activeElement === input) continue;
        const shared = readSharedAxisValue(rowCfg.key, i, precision);
        if (shared !== null) input.value = String(shared);
      }

      const resetBtn = resetButtons.get(rowCfg.key);
      if (resetBtn && !resetBtn.disabled) {
        resetBtn.classList.toggle(
          'is-default',
          selectedObjects.every((o) => isRowAtDefault(o, rowCfg))
        );
      }
    }
  };

  const attachAxisScrubber = (tagEl, inputEl, rowCfg, axisIndex) => {
    attachUeNumericScrubber({
      handleEl: tagEl,
      inputEl,
      canDrag: () => selectedObjects.length > 0 && !inputEl.disabled,
      getValue: () => Number(inputEl.value) || 0,
      getStep: () => Number(rowCfg.step),
      getPrecision: () => rowCfg.precision,
      onStart: () => {
        if (rowCfg.key === 'scale' && selectedObjects.length > 1) return captureScaleBaseline();
        const targetObj = getSingleObject();
        return rowCfg.key === 'scale' && targetObj
          ? [targetObj.scale.x, targetObj.scale.y, targetObj.scale.z]
          : null;
      },
      setValue: (nextVal, baselineAxes) => {
        if (selectedObjects.length === 0) return;
        inputEl.value = String(nextVal);
        writeToSelection(rowCfg.key, axisIndex, nextVal, rowCfg.precision, baselineAxes);
        if (rowCfg.key === 'scale' && uniformScale) {
          syncValues();
        }
      },
    });
  };

  const render = (objects = selectedObjects) => {
    selectedObjects = Array.isArray(objects) ? objects : [];
    gridEl.innerHTML = '';
    inputs.clear();
    resetButtons.clear();

    if (selectedObjects.length === 0) {
      el.style.display = 'none';
      return;
    }

    el.style.display = '';
    const inspCfg = getInspCfg();
    const isMulti = selectedObjects.length > 1;
    const obj = selectedObjects[0];
    const multipleLabel = inspCfg.multipleValueText;
    sharedSignature = isMulti ? computeSharedSignature() : '';
    const axesCfg = inspCfg.axes ?? [];
    const fallbackCssVar = inspCfg.fallbackCssVar;

    for (const rowCfg of inspCfg.rows ?? []) {
      const precision = rowCfg.precision;
      const isScaleLocked = allLights() && rowCfg.key === 'scale';

      const rowHead = document.createElement('div');
      rowHead.className = 'hud-insp__row-head';

      const rowLabel = document.createElement('span');
      rowLabel.className = 'hud-insp__row-label';
      rowLabel.textContent = rowCfg.label;
      rowHead.appendChild(rowLabel);

      if (rowCfg.uniformToggle) {
        const uniformBtn = document.createElement('button');
        uniformBtn.type = 'button';
        uniformBtn.className = 'hud-insp__uniform-btn';
        uniformBtn.textContent = rowCfg.uniformToggle.label;
        uniformBtn.title = rowCfg.uniformToggle.title;
        uniformBtn.setAttribute('aria-pressed', String(uniformScale));
        uniformBtn.classList.toggle('is-active', uniformScale);
        uniformBtn.disabled = isScaleLocked;
        uniformBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          if (isScaleLocked) return;
          uniformScale = !uniformScale;
          uniformBtn.setAttribute('aria-pressed', String(uniformScale));
          uniformBtn.classList.toggle('is-active', uniformScale);
          // The scale gizmo follows the same uniform toggle.
          eventBus?.emit?.('inspector:uniformScaleChanged', { enabled: uniformScale });
        });

        rowHead.appendChild(uniformBtn);
      }

      const axesWrap = document.createElement('div');
      axesWrap.className = 'hud-insp__axes';

      for (const axis of axesCfg) {
        const box = document.createElement('div');
        box.className = 'hud-insp__axis-box';
        box.style.setProperty('--axis-color', `var(${axis.cssVar}, var(${fallbackCssVar}))`);

        const tag = document.createElement('span');
        tag.className = 'hud-insp__axis-tag';
        tag.textContent = axis.label;

        const input = document.createElement('input');
        input.className = 'hud-insp__axis-input';

        const sharedValue = isMulti ? readSharedAxisValue(rowCfg.key, axis.index, precision) : null;
        const isMixed = isMulti && sharedValue === null;

        if (isMixed || isScaleLocked) {
          input.type = isMixed ? 'text' : 'number';
          input.value = isMixed ? multipleLabel : '1';
          input.disabled = true;
          input.readOnly = true;
        } else {
          input.type = 'number';
          input.step = String(rowCfg.step);
          input.value = String(
            isMulti ? sharedValue : readAxisDisplayValue(obj, rowCfg.key, axis.index, precision)
          );

          const commitInput = () => {
            if (selectedObjects.length === 0) return;
            writeToSelection(rowCfg.key, axis.index, input.value, precision);
            syncValues();
          };

          input.addEventListener('change', commitInput);
          input.addEventListener('keydown', (e) => {
            e.stopPropagation();
            if (e.key === 'Enter') {
              commitInput();
              input.blur();
            } else if (e.key === 'Escape') {
              syncValues();
              input.blur();
            }
          });

          attachAxisScrubber(tag, input, rowCfg, axis.index);
        }

        inputs.set(`${rowCfg.key}:${axis.index}`, input);
        box.append(tag, input);
        axesWrap.appendChild(box);
      }

      const resetBtn = document.createElement('button');
      resetBtn.type = 'button';
      resetBtn.className = 'hud-insp__reset-btn';
      resetBtn.title = rowCfg.resetTitle;
      resetBtn.textContent = TRANSFORM_SETTINGS.resetGlyph;
      resetBtn.disabled = isScaleLocked;
      resetBtn.classList.toggle(
        'is-default',
        isScaleLocked || selectedObjects.every((o) => isRowAtDefault(o, rowCfg))
      );

      resetBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (selectedObjects.length === 0) return;
        const defaults = rowCfg.defaultValue;
        withoutUniform(() => {
          for (let i = 0; i < 3; i += 1) {
            for (const target of selectedObjects) {
              writeAxisDisplayValue(target, rowCfg.key, i, defaults[i], precision);
            }
          }
        });
        syncValues();
      });

      resetButtons.set(rowCfg.key, resetBtn);
      gridEl.append(rowHead, axesWrap, resetBtn);
    }
  };

  // New Scene behaves like a page refresh: the Uniform toggle (and the gizmo that follows it) returns to default.
  const unsubNewScene = eventBus?.on?.('scene:new', () => {
    if (uniformScale === defaultUniformScale) return;
    uniformScale = defaultUniformScale;
    eventBus?.emit?.('inspector:uniformScaleChanged', { enabled: uniformScale });
    render(selectedObjects);
  });

  return {
    el,
    render,
    syncValues,
    applyConfig(nextConfig = {}) {
      currentConfig = nextConfig;
      render(selectedObjects);
    },
    dispose() {
      unsubNewScene?.();
      inputs.clear();
      resetButtons.clear();
      el.remove();
    },
  };
}
