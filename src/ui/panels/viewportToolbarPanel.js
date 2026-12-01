import defaultUiSettings from '@/config/uiSettings.json';
import renderSettings from '@/config/renderSettings.json';
import hudSettings from '@/config/hudSettings.json';
import viewModesConfig from '@/config/viewModes.json';
import defaultKeybinds from '@/config/keybinds.json';
import { formatKeyCombo } from '@/utils/keyLabels.js';
import { clamp } from '@/utils/math.js';
import { attachUeNumericScrubber } from '@/utils/numericScrubber.js';

const VTB_CFG = hudSettings.viewportToolbar;
const VIEW_MODES = viewModesConfig.modes;
const PROJECTION_ACTION = 'camera.projection.toggle';

export class ViewportToolbarPanel {
  constructor({ eventBus, pawnManager = null, config = defaultUiSettings }) {
    this.eventBus = eventBus;
    this.pawnManager = pawnManager;
    this.config = config;

    this.visible = true;
    this._openMenu = null;
    this._keybinds = { ...defaultKeybinds, ...(config?.keybinds ?? {}) };

    this._gizmoMode = config?.gizmo?.mode ?? defaultUiSettings.gizmo.mode;
    this._gizmoSpace = config?.gizmo?.space ?? defaultUiSettings.gizmo.space;
    this._projection = config?.cameraOptions?.projection ?? defaultUiSettings.cameraOptions.projection;
    this._fov = Number(config?.cameraOptions?.defaultFov ?? defaultUiSettings.cameraOptions.defaultFov);
    this._reversedZ = Boolean(renderSettings.renderer.reversedZ);
    this._near = Number(config?.cameraOptions?.defaultNear ?? defaultUiSettings.cameraOptions.defaultNear);
    this._far = this._reversedZ
      ? Infinity
      : Number(config?.cameraOptions?.defaultFar ?? defaultUiSettings.cameraOptions.defaultFar);
    this._controllerMode = 'surveyor';
    this._viewMode = Number(config?.viewMode ?? viewModesConfig.default);

    this.el = document.createElement('div');
    this.el.className = 'hud-viewport-toolbar';
    this.el.setAttribute('data-ui-interactive', 'true');

    this._gizmoBtns = new Map();
    this._spaceBtn = null;
    this._cameraDropBtn = null;
    this._controllerDropBtn = null;
    this._viewDropBtn = null;
    this._menus = new Map();
    this._dragCleanups = new Set();

    this._buildUI();

    this._onDocPointerDown = (e) => {
      if (!this.el.contains(e.target)) {
        this._closeMenus();
      }
    };
    document.addEventListener('pointerdown', this._onDocPointerDown);

    this._unsubs = [
      this.eventBus.on('gizmo:modeChanged', ({ mode } = {}) => {
        if (mode) {
          this._gizmoMode = mode;
          this._syncState();
        }
      }),
      this.eventBus.on('gizmo:spaceChanged', ({ space } = {}) => {
        if (space) {
          this._gizmoSpace = space;
          this._syncState();
        }
      }),
      this.eventBus.on('camera:activeCameraChanged', ({ projection } = {}) => {
        if (projection) {
          this._projection = projection;
          this._syncState();
        }
      }),
      this.eventBus.on('camera:lensChanged', ({ fov, near, far, projection } = {}) => {
        if (typeof fov === 'number') this._fov = fov;
        if (typeof near === 'number') this._near = near;
        if (typeof far === 'number' && !Number.isNaN(far)) this._far = far;
        if (projection) this._projection = projection;
        this._syncState();
      }),
      this.eventBus.on('render:reversedZChanged', ({ reversedZ } = {}) => {
        this._reversedZ = Boolean(reversedZ);
        const maxStandardFar = Number(
          this._getCameraOptions().maxFar ?? VTB_CFG.farScrubber.fallbackMax
        );
        const defaultStandardFar = Number(
          this._getCameraOptions().defaultFar ?? VTB_CFG.farScrubber.fallbackDefault
        );
        if (this._reversedZ) {
          this._far = Infinity;
        } else if (!Number.isFinite(this._far) || this._far > maxStandardFar) {
          this._far = defaultStandardFar;
        }
        this._syncState();
      }),
      this.eventBus.on('pawn:modeChanged', ({ mode } = {}) => {
        if (mode) {
          this._controllerMode = mode;
          this._syncState();
        }
      }),
      this.eventBus.on('view:setMode', ({ mode } = {}) => {
        if (typeof mode === 'number') {
          this._viewMode = mode;
          this._syncState();
        }
      }),
      this.eventBus.on('settings:keybindsChanged', ({ keybinds } = {}) => {
        if (keybinds && typeof keybinds === 'object') this._applyKeybinds(keybinds);
      }),
      this.eventBus.on('config:loaded', ({ fileName, data } = {}) => {
        if (fileName === 'keybinds.json' && data && typeof data === 'object') {
          this._applyKeybinds(data);
        }
      }),
      this.eventBus.on('ui:scaleChanged', () => {
        requestAnimationFrame(() => this.syncAdaptiveWidths());
      }),
      this.eventBus.on('settings:appearanceChanged', () => {
        requestAnimationFrame(() => this.syncAdaptiveWidths());
      }),
      this.eventBus.on('theme:applied', () => {
        requestAnimationFrame(() => this.syncAdaptiveWidths());
      }),
    ].filter(Boolean);

    if (document.fonts?.ready) {
      document.fonts.ready.then(() => this.syncAdaptiveWidths());
    }
  }

  _getCameraOptions() {
    return this._getCamCfg();
  }

  _applyKeybinds(next) {
    this._keybinds = { ...defaultKeybinds, ...next };
    this._refreshShortcuts();
  }

  /** Formatted shortcut for a logical action, e.g. `AltLeft+KeyN` -> `Alt+N`. Empty when unbound. */
  _shortcutFor(action) {
    if (!action) return '';
    return formatKeyCombo(this._keybinds[action], '');
  }

  _makeShortcutEl(action) {
    const el = document.createElement('span');
    el.className = 'hud-vtb__shortcut';
    el.dataset.action = action ?? '';
    el.textContent = this._shortcutFor(action);
    return el;
  }

  _titleWithShortcut(baseTitle, action) {
    const base = String(baseTitle ?? '').replace(/\s*\([^)]*\)\s*$/, '');
    const sc = this._shortcutFor(action);
    return sc ? `${base} (${sc})` : base;
  }

  /** Re-renders every shortcut badge from the live keybind map, then re-measures adaptive widths. */
  _refreshShortcuts() {
    for (const el of this.el.querySelectorAll('.hud-vtb__shortcut[data-action]')) {
      el.textContent = this._shortcutFor(el.dataset.action);
    }
    const tbCfg = this._getToolbarCfg();
    for (const gm of tbCfg.gizmoModes ?? []) {
      const btn = this._gizmoBtns.get(gm.id);
      if (btn) btn.title = this._titleWithShortcut(gm.title ?? gm.label, gm.action);
    }
    if (this._spaceBtn) {
      const spaceCfg = tbCfg.spaceToggle ?? {};
      this._spaceBtn.title = this._titleWithShortcut(spaceCfg.title ?? '', spaceCfg.action);
    }
    if (this._projToggleBtn) {
      this._projToggleBtn.title = this._titleWithShortcut(
        VTB_CFG.cameraMenuLabels.projection,
        PROJECTION_ACTION
      );
    }
    this.syncAdaptiveWidths();
  }

  _getToolbarCfg() {
    return {
      ...defaultUiSettings.viewportToolbar,
      ...(this.config?.viewportToolbar ?? {}),
    };
  }

  _getCamCfg() {
    return {
      ...defaultUiSettings.cameraOptions,
      ...(this.config?.cameraOptions ?? {}),
    };
  }

  _toggleMenu(id) {
    const next = this._openMenu === id ? null : id;
    this._openMenu = next;
    for (const [key, menuEl] of this._menus.entries()) {
      menuEl.style.display = key === next ? '' : 'none';
    }
  }

  _closeMenus() {
    this._openMenu = null;
    for (const menuEl of this._menus.values()) {
      menuEl.style.display = 'none';
    }
  }

  _makePillButton(label, title = '', isDropdown = false, caretRight = false) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = isDropdown
      ? `hud-vtb__pill hud-vtb__pill--dropdown${caretRight ? ' hud-vtb__pill--caret-right' : ''}`
      : 'hud-vtb__pill';
    if (isDropdown) {
      btn.innerHTML = caretRight
        ? `<span class="hud-vtb__pill-text">${label}</span><span class="hud-vtb__caret">▾</span>`
        : `<span class="hud-vtb__caret">▾</span><span class="hud-vtb__pill-text">${label}</span>`;
    } else {
      btn.textContent = label;
    }
    if (title) btn.title = title;
    return btn;
  }

  _setDropdownText(btn, text) {
    if (!btn) return;
    const textEl = btn.querySelector('.hud-vtb__pill-text');
    if (textEl) {
      textEl.textContent = text;
    } else {
      btn.textContent = text;
    }
  }

  _setAdaptiveButtonWidth(btn, candidateLabels, isDropdown = false) {
    if (!btn) return;
    const maxWidth = this._measureMaxWidth(btn.className, candidateLabels, isDropdown);
    if (maxWidth > 0) {
      btn.style.width = `${maxWidth}px`;
      btn.style.minWidth = `${maxWidth}px`;
    }
  }

  /** Widest rendered width (CSS px, scale-normalised) among candidate labels/html for a class set. */
  _measureMaxWidth(className, candidateLabels, isDropdown = false) {
    if (!Array.isArray(candidateLabels) || candidateLabels.length === 0) return 0;
    const host = this.el.parentElement ?? document.body;
    const probe = document.createElement('span');
    probe.className = `${className} is-active`;
    probe.style.position = 'fixed';
    probe.style.visibility = 'hidden';
    probe.style.pointerEvents = 'none';
    probe.style.width = 'auto';
    probe.style.minWidth = '0';
    probe.style.maxWidth = 'none';
    host.appendChild(probe);

    const rectProbe = probe.getBoundingClientRect();
    const scaleFactor =
      probe.offsetWidth > 0 && rectProbe.width > 0 ? rectProbe.width / probe.offsetWidth : 1;

    let maxWidth = 0;
    for (const item of candidateLabels) {
      if (item && typeof item === 'object' && item.html) {
        probe.innerHTML = item.html;
      } else if (isDropdown) {
        probe.innerHTML = `<span class="hud-vtb__caret">▾</span><span class="hud-vtb__pill-text">${item}</span>`;
      } else {
        probe.textContent = item;
      }
      const w = Number((probe.getBoundingClientRect().width / scaleFactor).toFixed(2));
      if (w > maxWidth) maxWidth = w;
    }
    probe.remove();
    return maxWidth;
  }

  /** Makes every button in the set as wide as the widest one (current text included). */
  _equalizeButtonWidths(buttons) {
    const list = buttons.filter(Boolean);
    if (list.length === 0) return;
    for (const btn of list) {
      btn.style.width = '';
      btn.style.minWidth = '';
    }
    const candidates = list.map((btn) => ({ html: btn.innerHTML }));
    const width = this._measureMaxWidth(list[0].className, candidates, false);
    if (width <= 0) return;
    for (const btn of list) {
      btn.style.width = `${width}px`;
      btn.style.minWidth = `${width}px`;
    }
  }

  _buildUI() {
    const tbCfg = this._getToolbarCfg();
    const camCfg = this._getCamCfg();
    const nearScrubber = VTB_CFG.nearScrubber;
    const farScrubber = VTB_CFG.farScrubber;

    // 1. FILE DROPDOWN
    const fileWrap = document.createElement('div');
    fileWrap.className = 'hud-vtb__dropdown';
    const fileBtn = this._makePillButton(VTB_CFG.fileButtonLabel, VTB_CFG.fileButtonTitle, true);
    fileBtn.addEventListener('click', () => this._toggleMenu('file'));

    const fileMenu = document.createElement('div');
    fileMenu.className = 'hud-vtb__menu';
    fileMenu.style.display = 'none';
    for (const item of tbCfg.fileItems ?? []) {
      const row = document.createElement('button');
      row.type = 'button';
      row.className = 'hud-vtb__menu-item';
      row.innerHTML = `<span>${item.label}</span>`;
      row.appendChild(this._makeShortcutEl(item.action));
      row.addEventListener('click', () => {
        this._closeMenus();
        this.eventBus.emit('input:action:down', { action: item.action });
      });
      fileMenu.appendChild(row);
    }
    this._menus.set('file', fileMenu);
    fileWrap.append(fileBtn, fileMenu);

    // 2. GIZMO SEGMENTED GROUP
    const gizmoGroup = document.createElement('div');
    gizmoGroup.className = 'hud-vtb__segment';
    for (const gm of tbCfg.gizmoModes ?? []) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'hud-vtb__seg-btn';
      btn.innerHTML = `<span>${gm.label}</span>`;
      btn.appendChild(this._makeShortcutEl(gm.action));
      btn.title = this._titleWithShortcut(gm.title ?? gm.label, gm.action);
      btn.addEventListener('click', () => {
        this.eventBus.emit('gizmo:setMode', { mode: gm.id });
      });
      this._gizmoBtns.set(gm.id, btn);
      gizmoGroup.appendChild(btn);
    }

    // 3. COORDINATE SPACE TOGGLE
    const spaceCfg = tbCfg.spaceToggle ?? {};
    this._spaceBtn = document.createElement('button');
    this._spaceBtn.type = 'button';
    this._spaceBtn.className = 'hud-vtb__seg-btn';
    this._spaceBtn.title = this._titleWithShortcut(spaceCfg.title ?? '', spaceCfg.action);
    this._spaceBtn.innerHTML = `<span class="hud-vtb__space-text">${spaceCfg.globalLabel ?? ''}</span>`;
    this._spaceBtn.appendChild(this._makeShortcutEl(spaceCfg.action));
    this._spaceBtn.addEventListener('click', () => {
      this.eventBus.emit('gizmo:toggleSpace');
    });

    // 4. CAMERA DROPDOWN (Projection, Near Plane, Far Plane)
    const camWrap = document.createElement('div');
    camWrap.className = 'hud-vtb__dropdown';
    this._cameraDropBtn = this._makePillButton(
      VTB_CFG.projectionLabels.perspective,
      VTB_CFG.cameraButtonTitle,
      true
    );
    this._cameraDropBtn.addEventListener('click', () => this._toggleMenu('camera'));

    const camMenu = document.createElement('div');
    camMenu.className = 'hud-vtb__menu hud-vtb__menu--form';
    camMenu.style.display = 'none';

    const projRow = document.createElement('div');
    projRow.className = 'hud-vtb__form-row';
    const projLabel = document.createElement('span');
    projLabel.textContent = VTB_CFG.cameraMenuLabels.projection;
    const projToggle = document.createElement('button');
    projToggle.type = 'button';
    projToggle.className = 'hud-vtb__inline-toggle hud-vtb__seg-btn';
    projToggle.innerHTML = `<span class="hud-vtb__proj-text"></span>`;
    projToggle.appendChild(this._makeShortcutEl(PROJECTION_ACTION));
    projToggle.title = this._titleWithShortcut(VTB_CFG.cameraMenuLabels.projection, PROJECTION_ACTION);
    projToggle.addEventListener('click', () => {
      const next = this._projection === 'perspective' ? 'orthographic' : 'perspective';
      this.eventBus.emit('camera:setProjection', { projection: next });
    });
    this._projToggleBtn = projToggle;
    projRow.append(projLabel, projToggle);

    const fovScrubber = VTB_CFG.fovScrubber;
    const fovRow = document.createElement('div');
    fovRow.className = 'hud-vtb__form-row';
    const fovLabel = document.createElement('span');
    fovLabel.textContent = VTB_CFG.cameraMenuLabels.fov;
    const fovInput = document.createElement('input');
    fovInput.type = 'number';
    fovInput.className = 'hud-vtb__num-input';
    fovInput.step = String(fovScrubber.step);
    fovInput.value = String(this._fov);
    const fovLimits = () => ({
      def: Number(camCfg.defaultFov ?? fovScrubber.fallbackDefault),
      min: Number(camCfg.minFov ?? fovScrubber.fallbackMin),
      max: Number(camCfg.maxFov ?? fovScrubber.fallbackMax),
    });
    fovInput.addEventListener('change', () => {
      const { def, min, max } = fovLimits();
      const raw = fovInput.value.trim();
      const parsed = raw === '' ? def : Number(raw);
      const next = Number.isFinite(parsed) ? clamp(parsed, min, max) : def;
      fovInput.value = String(next);
      this.eventBus.emit('camera:updateLens', { fov: next });
    });
    this._fovInput = fovInput;
    fovRow.append(fovLabel, fovInput);

    const nearRow = document.createElement('div');
    nearRow.className = 'hud-vtb__form-row';
    const nearLabel = document.createElement('span');
    nearLabel.textContent = VTB_CFG.cameraMenuLabels.nearPlane;
    const nearInput = document.createElement('input');
    nearInput.type = 'number';
    nearInput.className = 'hud-vtb__num-input';
    nearInput.step = String(nearScrubber.step);
    nearInput.value = String(this._near);
    nearInput.addEventListener('change', () => {
      const def = Number(camCfg.defaultNear ?? nearScrubber.fallbackDefault);
      const min = Number(camCfg.minNear ?? nearScrubber.fallbackMin);
      const max = Number(camCfg.maxNear ?? nearScrubber.fallbackMax);
      const raw = nearInput.value.trim();
      const parsed = raw === '' ? def : Number(raw);
      const next = Number.isFinite(parsed) ? clamp(parsed, min, max) : def;
      nearInput.value = String(next);
      this.eventBus.emit('camera:updateLens', { near: next });
    });
    this._nearInput = nearInput;
    nearRow.append(nearLabel, nearInput);

    const farRow = document.createElement('div');
    farRow.className = 'hud-vtb__form-row';
    const farLabel = document.createElement('span');
    farLabel.textContent = VTB_CFG.cameraMenuLabels.farPlane;
    const farInput = document.createElement('input');
    farInput.type = 'text';
    farInput.inputMode = 'decimal';
    farInput.className = 'hud-vtb__num-input';
    farInput.value = Number.isFinite(this._far) ? String(this._far) : VTB_CFG.infinityDisplay;
    const commitFar = () => {
      const def = this._reversedZ
        ? Infinity
        : Number(camCfg.defaultFar ?? farScrubber.fallbackDefault);
      const min = Number(camCfg.minFar ?? farScrubber.fallbackMin);
      const stdMax = Number(camCfg.maxFar ?? farScrubber.fallbackMax);
      const raw = farInput.value.trim().toLowerCase();

      let next;
      if (raw === '') {
        next = def;
      } else if (raw === 'inf' || raw === 'infinity' || raw === '∞') {
        next = this._reversedZ ? Infinity : stdMax;
      } else {
        const parsed = Number(raw);
        if (Number.isNaN(parsed)) {
          next = this._far;
        } else {
          const clampedMin = Math.max(min, parsed);
          if (this._reversedZ) {
            next = clampedMin >= farScrubber.infiniteThreshold ? Infinity : clampedMin;
          } else {
            next = Math.min(stdMax, clampedMin);
          }
        }
      }

      this._far = next;
      farInput.value = Number.isFinite(next) ? String(next) : VTB_CFG.infinityDisplay;
      this.eventBus.emit('camera:updateLens', { far: next });
    };
    farInput.addEventListener('change', commitFar);
    farInput.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') {
        commitFar();
        farInput.blur();
      } else if (e.key === 'Escape') {
        farInput.value = Number.isFinite(this._far) ? String(this._far) : VTB_CFG.infinityDisplay;
        farInput.blur();
      }
    });
    this._farInput = farInput;
    farRow.append(farLabel, farInput);

    for (const handle of [nearLabel, nearInput]) {
      attachUeNumericScrubber({
        handleEl: handle,
        inputEl: nearInput,
        getValue: () => this._near,
        getStep: () => nearScrubber.step,
        getPrecision: () => nearScrubber.precision,
        getMin: () => Number(camCfg.minNear ?? nearScrubber.fallbackMin),
        getMax: () => Number(camCfg.maxNear ?? nearScrubber.fallbackMax),
        setValue: (next) => {
          nearInput.value = String(next);
          this.eventBus.emit('camera:updateLens', { near: next });
        },
      });
    }

    for (const handle of [farLabel, farInput]) {
      attachUeNumericScrubber({
        handleEl: handle,
        inputEl: farInput,
        // From Infinity the first drag turns it into a number: right clamps, left decreases normally.
        getValue: () => (Number.isFinite(this._far) ? this._far : farScrubber.reversedZMax),
        getStep: () => farScrubber.step,
        getPrecision: () => farScrubber.precision,
        getMin: () => Number(camCfg.minFar ?? farScrubber.fallbackMin),
        getMax: () =>
          this._reversedZ ? farScrubber.reversedZMax : Number(camCfg.maxFar ?? farScrubber.fallbackMax),
        setValue: (next) => {
          farInput.value = String(next);
          this.eventBus.emit('camera:updateLens', { far: next });
        },
      });
    }

    for (const handle of [fovLabel, fovInput]) {
      attachUeNumericScrubber({
        handleEl: handle,
        inputEl: fovInput,
        getValue: () => this._fov,
        getStep: () => fovScrubber.step,
        getPrecision: () => fovScrubber.precision,
        getMin: () => fovLimits().min,
        getMax: () => fovLimits().max,
        setValue: (next) => {
          fovInput.value = String(next);
          this.eventBus.emit('camera:updateLens', { fov: next });
        },
      });
    }

    camMenu.append(projRow, fovRow, nearRow, farRow);
    this._menus.set('camera', camMenu);
    camWrap.append(this._cameraDropBtn, camMenu);

    // 5. CONTROLLER MODE DROPDOWN
    const ctrlWrap = document.createElement('div');
    ctrlWrap.className = 'hud-vtb__dropdown';
    this._controllerDropBtn = this._makePillButton(
      VTB_CFG.defaultControllerLabel,
      VTB_CFG.controllerButtonTitle,
      true
    );
    this._controllerDropBtn.addEventListener('click', () => this._toggleMenu('controller'));

    const ctrlMenu = document.createElement('div');
    ctrlMenu.className = 'hud-vtb__menu';
    ctrlMenu.style.display = 'none';
    this._ctrlMenuItems = new Map();
    for (const cm of tbCfg.controllerModes ?? []) {
      const row = document.createElement('button');
      row.type = 'button';
      row.className = 'hud-vtb__menu-item';
      row.innerHTML = `<span>${cm.label}</span>`;
      row.appendChild(this._makeShortcutEl(cm.action));
      row.addEventListener('click', () => {
        this._closeMenus();
        this.eventBus.emit('pawn:setMode', { mode: cm.id });
      });
      this._ctrlMenuItems.set(cm.id, row);
      ctrlMenu.appendChild(row);
    }
    this._menus.set('controller', ctrlMenu);
    ctrlWrap.append(this._controllerDropBtn, ctrlMenu);

    // 6. VIEW MODE DROPDOWN (driven by viewModes.json)
    const viewWrap = document.createElement('div');
    viewWrap.className = 'hud-vtb__dropdown';
    this._viewDropBtn = this._makePillButton(
      VTB_CFG.defaultViewLabel,
      VTB_CFG.viewButtonTitle,
      true
    );
    this._viewDropBtn.addEventListener('click', () => this._toggleMenu('view'));

    const viewMenu = document.createElement('div');
    viewMenu.className = 'hud-vtb__menu';
    viewMenu.style.display = 'none';
    this._viewMenuItems = new Map();
    for (const vm of VIEW_MODES) {
      const row = document.createElement('button');
      row.type = 'button';
      row.className = 'hud-vtb__menu-item';
      row.innerHTML = `<span>${vm.label}</span>`;
      row.appendChild(this._makeShortcutEl(vm.action));
      row.addEventListener('click', () => {
        this._closeMenus();
        this.eventBus.emit('view:setMode', { mode: vm.mode });
      });
      this._viewMenuItems.set(vm.mode, row);
      viewMenu.appendChild(row);
    }
    this._menus.set('view', viewMenu);
    viewWrap.append(this._viewDropBtn, viewMenu);

    // 7. RIGHT-ALIGNED PRESET DROPDOWNS
    const rightGroup = document.createElement('div');
    rightGroup.className = 'hud-vtb__right-group';

    for (const presetCfg of tbCfg.presetMenus ?? []) {
      const wrap = document.createElement('div');
      wrap.className = 'hud-vtb__dropdown hud-vtb__dropdown--right';

      const btn = this._makePillButton(
        presetCfg.label,
        presetCfg.title ?? presetCfg.label,
        true,
        Boolean(presetCfg.caretRight)
      );
      btn.addEventListener('click', () => this._toggleMenu(presetCfg.id));

      const menu = document.createElement('div');
      menu.className = `hud-vtb__menu${presetCfg.alignRight ? ' hud-vtb__menu--right' : ''}`;
      menu.style.display = 'none';

      for (const item of presetCfg.items ?? []) {
        const row = document.createElement('button');
        row.type = 'button';
        row.className = 'hud-vtb__menu-item';
        row.innerHTML = `<span>${item.label}</span>`;

        let dragStarted = false;
        let pointerActive = false;
        let startX = 0;
        let startY = 0;

        const onWindowMove = (moveEvt) => {
          if (!pointerActive) return;
          if (!dragStarted) {
            const dist = Math.hypot(moveEvt.clientX - startX, moveEvt.clientY - startY);
            if (dist < VTB_CFG.presetDragThresholdPx) return;
            dragStarted = true;
            this._closeMenus();
            this.eventBus.emit('content:dragStart', {
              item: {
                category: presetCfg.id,
                presetType: item.type,
                label: item.label,
              },
              clientX: moveEvt.clientX,
              clientY: moveEvt.clientY,
            });
          } else {
            this.eventBus.emit('content:dragMove', {
              clientX: moveEvt.clientX,
              clientY: moveEvt.clientY,
            });
          }
        };

        const detachDrag = () => {
          window.removeEventListener('pointermove', onWindowMove, true);
          window.removeEventListener('pointerup', onWindowUp, true);
          window.removeEventListener('pointercancel', onWindowCancel, true);
          this._dragCleanups.delete(detachDrag);
        };

        const cleanupDrag = (upEvt, cancelled = false) => {
          if (!pointerActive) return;
          pointerActive = false;
          detachDrag();

          if (dragStarted) {
            this.eventBus.emit('content:dragEnd', {
              clientX: upEvt?.clientX ?? startX,
              clientY: upEvt?.clientY ?? startY,
              cancelled,
            });
          }
        };

        const onWindowUp = (upEvt) => cleanupDrag(upEvt, false);
        const onWindowCancel = (cancelEvt) => cleanupDrag(cancelEvt, true);

        row.addEventListener('pointerdown', (downEvt) => {
          if (downEvt.button !== 0) return;
          downEvt.stopPropagation();
          pointerActive = true;
          dragStarted = false;
          startX = downEvt.clientX;
          startY = downEvt.clientY;
          this._dragCleanups.add(detachDrag);
          window.addEventListener('pointermove', onWindowMove, true);
          window.addEventListener('pointerup', onWindowUp, true);
          window.addEventListener('pointercancel', onWindowCancel, true);
        });

        row.addEventListener('click', (clickEvt) => {
          clickEvt.stopPropagation();
          if (dragStarted) {
            dragStarted = false;
            return;
          }
          this._closeMenus();
          this.eventBus.emit(presetCfg.event, {
            type: item.type,
            label: item.label,
          });
        });

        menu.appendChild(row);
      }

      this._menus.set(presetCfg.id, menu);
      wrap.append(btn, menu);
      rightGroup.appendChild(wrap);
    }

    this.el.append(fileWrap, gizmoGroup, this._spaceBtn, camWrap, ctrlWrap, viewWrap, rightGroup);

    this.syncAdaptiveWidths();
    this._syncState();
  }

  syncAdaptiveWidths() {
    const tbCfg = this._getToolbarCfg();
    const spaceCfg = tbCfg.spaceToggle ?? {};
    const spaceShortcut = this._shortcutFor(spaceCfg.action);
    const projShortcut = this._shortcutFor(PROJECTION_ACTION);
    const projectionOptions = [
      VTB_CFG.projectionLabels.perspective,
      VTB_CFG.projectionLabels.orthographic,
    ];

    this._setAdaptiveButtonWidth(
      this._spaceBtn,
      [
        {
          html: `<span class="hud-vtb__space-text">${spaceCfg.globalLabel ?? ''}</span><span class="hud-vtb__shortcut">${spaceShortcut}</span>`,
        },
        {
          html: `<span class="hud-vtb__space-text">${spaceCfg.localLabel ?? ''}</span><span class="hud-vtb__shortcut">${spaceShortcut}</span>`,
        },
      ],
      false
    );
    this._setAdaptiveButtonWidth(this._cameraDropBtn, projectionOptions, true);
    this._setAdaptiveButtonWidth(
      this._projToggleBtn,
      projectionOptions.map((label) => ({
        html: `<span class="hud-vtb__proj-text">${label}</span><span class="hud-vtb__shortcut">${projShortcut}</span>`,
      })),
      false
    );
    this._equalizeButtonWidths([...this._gizmoBtns.values()]);
    this._setAdaptiveButtonWidth(
      this._controllerDropBtn,
      (tbCfg.controllerModes ?? []).map((c) => c.label),
      true
    );
    this._setAdaptiveButtonWidth(
      this._viewDropBtn,
      VIEW_MODES.map((v) => v.label),
      true
    );

    for (const menuEl of this._menus.values()) {
      menuEl.style.minWidth = '';
      // Keep the shortcut column as wide as the longest shortcut so every row lines up.
      const shortcuts = [...menuEl.querySelectorAll('.hud-vtb__menu-item .hud-vtb__shortcut')];
      if (shortcuts.length === 0) continue;
      const width = this._measureMaxWidth(
        'hud-vtb__shortcut',
        shortcuts.map((el) => ({ html: el.textContent || '&nbsp;' })),
        false
      );
      menuEl.style.setProperty('--vtb-shortcut-w', width > 0 ? `${width}px` : '0px');
    }
  }

  _syncState() {
    const tbCfg = this._getToolbarCfg();

    for (const [id, btn] of this._gizmoBtns.entries()) {
      btn.classList.toggle('is-active', id === this._gizmoMode);
    }

    if (this._spaceBtn) {
      const spaceCfg = tbCfg.spaceToggle ?? {};
      const labelEl = this._spaceBtn.querySelector('.hud-vtb__space-text');
      const nextText =
        this._gizmoSpace === 'local'
          ? (spaceCfg.localLabel ?? '')
          : (spaceCfg.globalLabel ?? '');
      if (labelEl) {
        labelEl.textContent = nextText;
      } else {
        this._spaceBtn.textContent = nextText;
      }
      this._spaceBtn.classList.remove('is-active');
    }

    const projTitle =
      this._projection === 'orthographic'
        ? VTB_CFG.projectionLabels.orthographic
        : VTB_CFG.projectionLabels.perspective;
    if (this._cameraDropBtn) {
      this._setDropdownText(this._cameraDropBtn, projTitle);
      this._cameraDropBtn.classList.remove('is-active');
    }
    if (this._projToggleBtn) {
      const projTextEl = this._projToggleBtn.querySelector('.hud-vtb__proj-text');
      if (projTextEl) projTextEl.textContent = projTitle;
      this._projToggleBtn.classList.remove('is-active');
    }

    if (this._fovInput && document.activeElement !== this._fovInput) {
      this._fovInput.value = String(Math.round(this._fov * 10) / 10);
    }
    if (this._nearInput && document.activeElement !== this._nearInput) {
      this._nearInput.value = String(this._near);
    }
    if (this._farInput && document.activeElement !== this._farInput) {
      this._farInput.value = Number.isFinite(this._far) ? String(this._far) : VTB_CFG.infinityDisplay;
    }

    const activeCtrl = (tbCfg.controllerModes ?? []).find((c) => c.id === this._controllerMode);
    if (this._controllerDropBtn) {
      this._setDropdownText(
        this._controllerDropBtn,
        activeCtrl?.label ?? VTB_CFG.defaultControllerLabel
      );
    }
    for (const [id, row] of this._ctrlMenuItems?.entries() ?? []) {
      row.classList.toggle('is-active', id === this._controllerMode);
    }

    const activeView = VIEW_MODES.find((v) => v.mode === this._viewMode);
    if (this._viewDropBtn) {
      this._setDropdownText(this._viewDropBtn, activeView?.label ?? VTB_CFG.defaultViewLabel);
    }
    for (const [mode, row] of this._viewMenuItems?.entries() ?? []) {
      row.classList.toggle('is-active', mode === this._viewMode);
    }
  }

  setVisible(visible) {
    this.visible = Boolean(visible);
    this.el.style.display = this.visible ? 'flex' : 'none';
    if (!this.visible) this._closeMenus();
  }

  mount(parent) {
    parent.appendChild(this.el);
    this.syncAdaptiveWidths();
  }

  dispose() {
    document.removeEventListener('pointerdown', this._onDocPointerDown);
    for (const cleanup of [...this._dragCleanups]) cleanup();
    this._dragCleanups.clear();
    for (const u of this._unsubs) u?.();
    this._unsubs = [];
    this.el.remove();
  }
}
