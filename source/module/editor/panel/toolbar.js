// Top viewport toolbar: File, Camera, Controller, ViewMode, Gizmos, Space toggle, Add Light/Shape/Camera (click or drag), Settings, Play.
import { scrubNumberCreate } from '../../../ui-kit/widget/scrubNumberCreate.js';
import { toolbarCreate }     from '../../../ui-kit/widget/toolbarCreate.js';

export const index = 10;

export function activate(ctx) {
  return {
    title : ctx.settings.get('title'),
    slot  : 'top',
    build() {
      const editor    = ctx.service.require('editor');
      const world     = ctx.service.require('world');
      const camera    = ctx.service.require('camera');
      const rendering = ctx.service.require('rendering');
      const tb        = toolbarCreate();

      // 1. File dropdown
      tb.addDropdown({
        label     : 'File',
        title     : 'Scene File Actions',
        buildBody : (close) => {
          const items = [
            { label: 'New Scene',             shortcut: 'Alt+N',        onClick: () => editor.run('newScene') },
            { label: 'Load Local .scene.json', shortcut: 'Alt+O',       onClick: () => editor.run('loadScene') },
            { label: 'Save Scene',            shortcut: 'Alt+S',        onClick: () => editor.run('saveScene') },
            { label: 'Undo',                  shortcut: 'Ctrl+Z',       onClick: () => editor.run('undo') },
            { label: 'Redo',                  shortcut: 'Ctrl+Shift+Z', onClick: () => editor.run('redo') },
          ];
          return items.map((item) => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'lp-tb-menu__item';
            btn.innerHTML = '';
            const l = document.createElement('span');
            l.textContent = item.label;
            const s = document.createElement('span');
            s.className   = 'lp-tb-menu__shortcut';
            s.textContent = item.shortcut;
            btn.append(l, s);
            btn.addEventListener('click', () => { close(); item.onClick(); });
            return btn;
          });
        },
      });

      // 2. Camera Projection & Clipping dropdown
      const camDrop = tb.addDropdown({
        label     : camera.projection === 'orthographic' ? 'Orthogonal' : 'Perspective',
        title     : 'Camera Projection & Clipping (Y)',
        buildBody : () => {
          const lens = camera.lens();
          const projBtn = document.createElement('button');
          projBtn.type = 'button';
          projBtn.className = 'lp-tb-menu__item';
          const pLbl = document.createElement('span');
          pLbl.textContent = `Projection: ${camera.projection === 'orthographic' ? 'Orthogonal' : 'Perspective'}`;
          const pKey = document.createElement('span');
          pKey.className = 'lp-tb-menu__shortcut';
          pKey.textContent = 'Y';
          projBtn.append(pLbl, pKey);
          projBtn.addEventListener('click', () => {
            camera.toggleProjection();
            pLbl.textContent = `Projection: ${camera.projection === 'orthographic' ? 'Orthogonal' : 'Perspective'}`;
          });

          const mkRow = (label, opts) => {
            const row = document.createElement('div');
            row.className = 'lp-tb-menu__row';
            const l = document.createElement('span');
            l.className = 'lp-tb-menu__label';
            l.textContent = label;
            const sc = scrubNumberCreate(opts);
            row.append(l, sc.root);
            return row;
          };

          const get = ctx.settings.get;
          return [
            projBtn,
            mkRow('FOV', {
              value: lens.fov, step: get('fovStep'), precision: get('fovPrecision'), min: 15, max: 110,
              onInput : (v) => camera.updateLens({ fov: v }),
              onChange: (v) => camera.updateLens({ fov: v }),
            }),
            mkRow('Near', {
              value: lens.near, step: get('nearStep'), precision: get('nearPrecision'), min: 0.001, max: 50,
              onInput : (v) => camera.updateLens({ near: v }),
              onChange: (v) => camera.updateLens({ near: v }),
            }),
            mkRow('Far', {
              value: lens.far, step: get('farStep'), precision: get('farPrecision'), min: 50, max: get('infiniteThreshold'),
              infinityThreshold: get('infiniteThreshold'),
              onInput : (v) => camera.updateLens({ far: v }),
              onChange: (v) => camera.updateLens({ far: v }),
            }),
          ];
        },
      });

      // 3. Controller mode dropdown (Walk / Surveyor / Drone)
      const camModes = camera.modes();
      const ctrlDrop = tb.addDropdown({
        label     : camModes.find((m) => m.id === camera.mode)?.label ?? 'Surveyor',
        title     : 'Camera Controller Mode',
        buildBody : (close) => camera.modes().map((m, i) => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = `lp-tb-menu__item${m.id === camera.mode ? ' is-active' : ''}`;
          const l = document.createElement('span'); l.textContent = m.label;
          const k = document.createElement('span'); k.className = 'lp-tb-menu__shortcut'; k.textContent = String(i + 1);
          btn.append(l, k);
          btn.addEventListener('click', () => { close(); camera.setMode(m.id); });
          return btn;
        }),
      });

      // 4. Diagnostic View Mode dropdown
      const viewModes = rendering.viewModes();
      const viewDrop  = tb.addDropdown({
        label     : viewModes.find((v) => v.id === rendering.viewMode)?.label ?? 'Lit',
        title     : 'Viewport Shading View Mode (4-9)',
        buildBody : (close) => rendering.viewModes().map((vm, i) => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = `lp-tb-menu__item${vm.id === rendering.viewMode ? ' is-active' : ''}`;
          const l = document.createElement('span'); l.textContent = vm.label;
          const k = document.createElement('span'); k.className = 'lp-tb-menu__shortcut'; k.textContent = String(4 + i);
          btn.append(l, k);
          btn.addEventListener('click', () => { close(); rendering.setViewMode(vm.id); });
          return btn;
        }),
      });

      tb.addDivider();

      // 5. Transform gizmo mode buttons
      const gizmoSeg = tb.addSegmented({
        active : editor.tool.get(),
        items  : [
          { id: 'select',    label: 'Select',   title: 'Select Only (Q)' },
          { id: 'translate', label: 'Location', title: 'Location Gizmo (W)' },
          { id: 'rotate',    label: 'Rotation', title: 'Rotation Gizmo (E)' },
          { id: 'scale',     label: 'Scale',    title: 'Scale Gizmo (R)' },
        ],
        onSelect : (id) => editor.tool.set(id),
      });

      // 6. Global / Local coordinate space toggle
      const spaceBtn = tb.addButton({
        label   : editor.space.get() === 'local' ? 'Local' : 'Global',
        title   : 'Toggle Global / Local Space (T)',
        onClick : () => editor.run('toggleSpace'),
      });
      spaceBtn.classList.toggle('is-active', editor.space.get() === 'local');

      // 7. Add Light / Add Shape / Add Camera preset menus (click -> default pos or drag -> viewport place)
      const addPresetMenu = (kind, label, title) => tb.addDropdown({
        label,
        title,
        alignRight : true,
        buildBody  : (close) => world.presets(kind).map((item) => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'lp-tb-menu__item';
          btn.textContent = item.label;

          btn.addEventListener('pointerdown', (e) => {
            if (e.button !== 0) return;
            const startX = e.clientX;
            const startY = e.clientY;
            const thresh = ctx.settings.get('presetDragThresholdPx');
            let dragging = false;

            const move = (ev) => {
              if (!dragging && Math.hypot(ev.clientX - startX, ev.clientY - startY) >= thresh) {
                dragging = true;
                close();
                editor.placement.start({ kind: 'preset', presetKind: kind, presetType: item.id, label: item.label }, ev.clientX, ev.clientY);
              } else if (dragging) {
                editor.placement.move(ev.clientX, ev.clientY);
              }
            };
            const up = (ev, cancelled = false) => {
              globalThis.removeEventListener('pointermove', move);
              globalThis.removeEventListener('pointerup', onUp);
              globalThis.removeEventListener('pointercancel', onCancel);
              if (dragging) editor.placement.end({ clientX: ev.clientX, clientY: ev.clientY, cancelled });
              else if (!cancelled) { close(); editor.run('spawnPreset', { kind, type: item.id, label: item.label }); }
            };
            const onUp     = (ev) => up(ev, false);
            const onCancel = (ev) => up(ev, true);
            globalThis.addEventListener('pointermove', move);
            globalThis.addEventListener('pointerup', onUp);
            globalThis.addEventListener('pointercancel', onCancel);
          });

          return btn;
        }),
      });

      addPresetMenu('light',  '+ Light',  'Add Light (Click to spawn or Drag to place)');
      addPresetMenu('shape',  '+ Shape',  'Add Shape (Click to spawn or Drag to place)');
      addPresetMenu('camera', '+ Camera', 'Add Camera Preset (Click to spawn or Drag to place)');

      tb.addButton({
        label      : 'Settings',
        title      : 'Open Editor & Engine Settings',
        alignRight : true,
        onClick    : () => editor.run('openSettings'),
      });

      const playBtn = tb.addButton({
        label      : 'Play',
        title      : 'Enter Play Mode (P)',
        alignRight : true,
        onClick    : () => ctx.mode.request('playing'),
      });
      playBtn.classList.add('is-active');

      // Event subscriptions
      ctx.on('camera:activeCameraChanged', ({ projection }) => camDrop.setLabel(projection === 'orthographic' ? 'Orthogonal' : 'Perspective'));
      ctx.on('camera:modeChanged', ({ mode }) => ctrlDrop.setLabel(camera.modes().find((m) => m.id === mode)?.label ?? mode));
      ctx.on('rendering:viewModeChanged', ({ id }) => viewDrop.setLabel(rendering.viewModes().find((v) => v.id === id)?.label ?? id));
      ctx.on('editor:toolChanged', ({ tool }) => gizmoSeg.setActive(tool));
      ctx.on('editor:spaceChanged', ({ space }) => {
        spaceBtn.textContent = space === 'local' ? 'Local' : 'Global';
        spaceBtn.classList.toggle('is-active', space === 'local');
      });

      ctx.scope.add(() => tb.dispose());
      return tb.root;
    },
  };
}
