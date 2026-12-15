// Right sidebar dock panel: Scene Outliner Hierarchy tree + Inspector / Render tabbed properties.
import { buttonCreate }   from '../../../ui-kit/widget/buttonCreate.js';
import { checkboxCreate } from '../../../ui-kit/widget/checkboxCreate.js';
import { dropdownCreate } from '../../../ui-kit/widget/dropdownCreate.js';
import { numberCreate }   from '../../../ui-kit/widget/numberCreate.js';
import { readonlyCreate } from '../../../ui-kit/widget/readonlyCreate.js';
import { sectionCreate }  from '../../../ui-kit/widget/sectionCreate.js';
import { sliderCreate }   from '../../../ui-kit/widget/sliderCreate.js';
import { tabsCreate }     from '../../../ui-kit/widget/tabsCreate.js';
import { treeCreate }     from '../../../ui-kit/widget/treeCreate.js';
import { numberClamp }    from '../../../shared/math/numberClamp.js';

export const index = 20;

export function activate(ctx) {
  return {
    title : ctx.settings.get('title'),
    slot  : 'right',
    build() {
      const editor    = ctx.service.require('editor');
      const world     = ctx.service.require('world');
      const camera    = ctx.service.require('camera');
      const rendering = ctx.service.require('rendering');
      const settings  = ctx.service.require('settings');
      const get       = ctx.settings.get;

      const root = document.createElement('div');
      root.className = 'lp-sidebar';

      // 1. Top Outliner Pane
      const topPane = document.createElement('div');
      topPane.className = 'lp-sidebar__top';
      topPane.style.height = '220px';

      const head = document.createElement('div');
      head.className = 'lp-sidebar__head';
      const headTitle = document.createElement('span');
      headTitle.textContent = `${get('hierarchyTitle')} — ${world.sceneName() ?? 'untitled'}`;
      head.append(headTitle);

      const tree = treeCreate({
        emptyText   : get('emptyText'),
        onSelect    : (ids) => editor.selection.set(ids),
        onFocusItem : (id) => {
          editor.selection.set([id]);
          if (camera.mode !== 'surveyor') camera.setMode('surveyor');
          ctx.emit('input:action', { action: 'camera.focus' });
        },
        canReorder : () => true,
        onReorder  : (ids, targetId, opts) => world.reorderEntities(ids, targetId, opts),
      });

      topPane.append(head, tree.root);

      // 2. Vertical Splitter
      const splitter = document.createElement('div');
      splitter.className = 'lp-sidebar__split';
      const onSplitDown = (e) => {
        if (e.button !== 0) return;
        e.preventDefault();
        const startY = e.clientY;
        const startH = topPane.getBoundingClientRect().height;
        const move   = (ev) => {
          const next = Math.round(numberClamp(startH + (ev.clientY - startY), get('minHierarchyPx'), get('maxHierarchyPx')));
          topPane.style.height = `${next}px`;
        };
        const up = () => {
          globalThis.removeEventListener('pointermove', move);
          globalThis.removeEventListener('pointerup', up);
          globalThis.removeEventListener('pointercancel', up);
        };
        globalThis.addEventListener('pointermove', move);
        globalThis.addEventListener('pointerup', up);
        globalThis.addEventListener('pointercancel', up);
      };
      splitter.addEventListener('pointerdown', onSplitDown);

      // 3. Bottom Inspector / Render Tabs
      const bottomPane    = document.createElement('div');
      bottomPane.className = 'lp-sidebar__bottom';
      const inspectorBody = document.createElement('div');
      inspectorBody.className = 'lp-sidebar__scroll';
      const renderBody    = document.createElement('div');
      renderBody.className = 'lp-sidebar__scroll';

      const tabs = tabsCreate({
        tabs: [
          { id: 'inspector', label: get('inspectorTitle'), content: inspectorBody },
          { id: 'render',    label: get('renderTitle'),    content: renderBody },
        ],
        activeId: 'inspector',
      });
      bottomPane.append(tabs.root);
      root.append(topPane, splitter, bottomPane);

      // Rebuild helpers
      const rebuildHierarchy = () => {
        headTitle.textContent = `${get('hierarchyTitle')} — ${world.sceneName() ?? 'untitled'}`;
        const wRoots = world.roots();
        const buildGroup = (key, label, rootObj) => {
          if (!rootObj) return null;
          const children = [];
          for (const child of rootObj.children ?? []) {
            if (child.userData?.excludeFromHierarchy || !child.userData?.entityId) continue;
            children.push({
              key      : child.userData.entityId,
              entityId : child.userData.entityId,
              label    : child.name || child.userData.entityId,
            });
          }
          return { key, label, muted: true, children };
        };
        const nodes = [
          buildGroup('LightingRig', 'Lighting', wRoots?.lighting),
          buildGroup('WorldEntities', 'World', wRoots?.entities),
        ].filter(Boolean);
        tree.setNodes(nodes);
        tree.setSelected(editor.selection.get());
      };

      const sectionOpenState = new Map();
      const rebuildInspector = () => {
        const list     = editor.selection.get();
        const sections = editor.sections(list);
        if (!sections.length) {
          const empty = document.createElement('div');
          empty.className   = 'lp-tree__empty';
          empty.textContent = get('inspectorEmptyMsg');
          inspectorBody.replaceChildren(empty);
          return;
        }
        inspectorBody.replaceChildren(...sections.map((sec) => sectionCreate({
          title    : sec.title,
          children : [sec.element],
          open     : sectionOpenState.get(sec.id) ?? true,
          onToggle : (open) => sectionOpenState.set(sec.id, open),
        })));
      };

      let solarReadoutVal = null;
      const updateSolarReadout = (tod) => {
        if (!solarReadoutVal || !tod) return;
        const elev = Number.isFinite(tod.elevationDeg) ? `${tod.elevationDeg.toFixed(1)}°` : '—';
        const az   = Number.isFinite(tod.azimuthDeg) ? `${Math.round(tod.azimuthDeg)}°` : '—';
        solarReadoutVal.textContent = `${tod.clockLabel ?? '—'} · Elev ${elev} · Az ${az}`;
      };

      const rebuildRenderTab = () => {
        renderBody.replaceChildren();
        solarReadoutVal = null;

        // Rendering Style & Tone Mapping section
        const renderHandle = settings.handle('rendering');
        const prHandle     = settings.handle('rendering.pr');
        if (renderHandle || prHandle) {
          const eRange = get('exposureRange');
          const styleControls = [];
          if (renderHandle) {
            styleControls.push(dropdownCreate({
              label    : 'Style',
              value    : renderHandle.get('style'),
              options  : get('styleOptions'),
              onChange : (v) => renderHandle.set('style', v),
            }));
          }
          if (prHandle) {
            styleControls.push(
              dropdownCreate({
                label    : 'Tone Mapping',
                value    : prHandle.get('toneMapping'),
                options  : get('toneMappingOptions'),
                onChange : (v) => prHandle.set('toneMapping', v),
              }),
              sliderCreate({
                label    : 'Exposure',
                value    : prHandle.get('exposure'),
                min      : eRange.min,
                max      : eRange.max,
                step     : eRange.step,
                onChange : (v) => prHandle.set('exposure', v),
              })
            );
          }
          styleControls.push(buttonCreate({
            label   : 'Capture Clean PNG (F12)',
            onClick : () => editor.run('captureScreenshot'),
          }));
          renderBody.append(sectionCreate({ title: 'Style & Tone Mapping', children: styleControls, open: true }));
        }

        // Astronomical Daycycle & Fog section
        const skyHandle = settings.handle('world.sky');
        const fogHandle = settings.handle('world.fog');
        if (skyHandle) {
          const tRange   = get('timeRange');
          const offRange = get('timeOffsetRange');
          const tzRange  = get('timezoneRange');
          const doyRange = get('dayOfYearRange');
          const latRange = get('latitudeRange');
          const lonRange = get('longitudeRange');
          const nRange   = get('northYawRange');
          const cRange   = get('cycleSpeedRange');

          const readoutRow = readonlyCreate({ label: 'Solar', value: '—' });
          solarReadoutVal  = readoutRow.querySelector('.lp-readonly') ?? readoutRow.lastElementChild;
          updateSolarReadout(world.timeOfDay?.());

          const todControls = [
            readoutRow,
            dropdownCreate({
              label    : 'Sky Mode',
              value    : skyHandle.get('mode'),
              options  : get('skyModeOptions'),
              onChange : (v) => skyHandle.set('mode', v),
            }),
            dropdownCreate({
              label    : 'Clock Mode',
              value    : skyHandle.get('clockMode'),
              options  : get('clockModeOptions'),
              onChange : (v) => skyHandle.set('clockMode', v),
            }),
            sliderCreate({
              label    : 'Clock (h)',
              value    : skyHandle.get('timeHours'),
              min      : tRange.min,
              max      : tRange.max,
              step     : tRange.step,
              onChange : (v) => skyHandle.set('timeHours', v),
            }),
            sliderCreate({
              label    : 'Time Offset',
              value    : skyHandle.get('timeOffsetHours'),
              min      : offRange.min,
              max      : offRange.max,
              step     : offRange.step,
              onChange : (v) => skyHandle.set('timeOffsetHours', v),
            }),
            sliderCreate({
              label    : 'Timezone (UTC)',
              value    : skyHandle.get('timezoneOffsetHours'),
              min      : tzRange.min,
              max      : tzRange.max,
              step     : tzRange.step,
              onChange : (v) => skyHandle.set('timezoneOffsetHours', v),
            }),
            sliderCreate({
              label    : 'Day of Year',
              value    : skyHandle.get('dayOfYear'),
              min      : doyRange.min,
              max      : doyRange.max,
              step     : doyRange.step,
              onChange : (v) => skyHandle.set('dayOfYear', v),
            }),
            numberCreate({
              label    : 'Latitude',
              value    : skyHandle.get('latitude'),
              min      : latRange.min,
              max      : latRange.max,
              step     : latRange.step,
              onChange : (v) => skyHandle.set('latitude', v),
            }),
            numberCreate({
              label    : 'Longitude',
              value    : skyHandle.get('longitude'),
              min      : lonRange.min,
              max      : lonRange.max,
              step     : lonRange.step,
              onChange : (v) => skyHandle.set('longitude', v),
            }),
            sliderCreate({
              label    : 'North Yaw',
              value    : skyHandle.get('northYawDeg'),
              min      : nRange.min,
              max      : nRange.max,
              step     : nRange.step,
              onChange : (v) => skyHandle.set('northYawDeg', v),
            }),
            sliderCreate({
              label    : 'Sim Speed',
              value    : skyHandle.get('cycleSpeed'),
              min      : cRange.min,
              max      : cRange.max,
              step     : cRange.step,
              onChange : (v) => skyHandle.set('cycleSpeed', v),
            }),
          ];
          if (fogHandle) {
            const fRange = get('fogScaleRange');
            todControls.push(
              checkboxCreate({
                label    : 'Distance Fog',
                value    : Boolean(fogHandle.get('visible')),
                onChange : (v) => world.setEnvironmentVisible('fog', Boolean(v)),
              }),
              sliderCreate({
                label    : 'Fog Density',
                value    : fogHandle.get('densityScale'),
                min      : fRange.min,
                max      : fRange.max,
                step     : fRange.step,
                onChange : (v) => fogHandle.set('densityScale', v),
              })
            );
          }
          renderBody.append(sectionCreate({ title: 'Astronomical Daycycle & Fog', children: todControls, open: true }));
        }

        // Post-Processing section
        const ppHandle = settings.handle('rendering.bloomGrade');
        if (ppHandle) {
          const bsRange = get('bloomStrengthRange');
          const btRange = get('bloomThresholdRange');
          const vRange  = get('vignetteRange');
          const sRange  = get('saturationRange');
          const ctRange = get('contrastRange');
          const ppControls = [
            checkboxCreate({
              label    : 'Bloom',
              value    : Boolean(ppHandle.get('bloomEnabled')),
              onChange : (v) => ppHandle.set('bloomEnabled', Boolean(v)),
            }),
            sliderCreate({
              label    : 'Bloom Strength',
              value    : ppHandle.get('bloomStrength'),
              min      : bsRange.min,
              max      : bsRange.max,
              step     : bsRange.step,
              onChange : (v) => ppHandle.set('bloomStrength', v),
            }),
            sliderCreate({
              label    : 'Bloom Threshold',
              value    : ppHandle.get('bloomThreshold'),
              min      : btRange.min,
              max      : btRange.max,
              step     : btRange.step,
              onChange : (v) => ppHandle.set('bloomThreshold', v),
            }),
            checkboxCreate({
              label    : 'Vignette',
              value    : Boolean(ppHandle.get('vignetteEnabled')),
              onChange : (v) => ppHandle.set('vignetteEnabled', Boolean(v)),
            }),
            sliderCreate({
              label    : 'Vignette Strength',
              value    : ppHandle.get('vignetteStrength'),
              min      : vRange.min,
              max      : vRange.max,
              step     : vRange.step,
              onChange : (v) => ppHandle.set('vignetteStrength', v),
            }),
            sliderCreate({
              label    : 'Saturation',
              value    : ppHandle.get('saturation'),
              min      : sRange.min,
              max      : sRange.max,
              step     : sRange.step,
              onChange : (v) => ppHandle.set('saturation', v),
            }),
            sliderCreate({
              label    : 'Contrast',
              value    : ppHandle.get('contrast'),
              min      : ctRange.min,
              max      : ctRange.max,
              step     : ctRange.step,
              onChange : (v) => ppHandle.set('contrast', v),
            }),
          ];
          renderBody.append(sectionCreate({ title: 'Post-Processing', children: ppControls, open: false }));
        }

        // Depth Buffer section
        const dState = rendering.depthState();
        const depthChild = checkboxCreate({
          label    : 'Reversed-Z Depth Buffer',
          value    : dState.requested,
          onChange : (v) => rendering.setReversedZ(v),
        });
        if (!dState.supported) {
          depthChild.title = 'Not supported by this GPU/browser (Standard-Z active)';
        }
        const depthItems = [depthChild];
        if (dState.pendingRestart) {
          depthItems.push(readonlyCreate({ label: 'Status', value: 'Reload required for swap' }));
        }
        renderBody.append(sectionCreate({ title: 'Depth Buffer', children: depthItems, open: true }));

        // Viewport Guides section
        const guidesHandle = settings.handle('world.viewportGuides');
        if (guidesHandle) {
          const guideControls = get('guidesLabels').map((g) => checkboxCreate({
            label    : g.label,
            value    : Boolean(guidesHandle.get(g.key)),
            onChange : (v) => guidesHandle.set(g.key, Boolean(v)),
          }));
          renderBody.append(sectionCreate({ title: 'Viewport Guides', children: guideControls, open: true }));
        }

        // Scene Environment toggles (Sky, Lighting, Fog, Ground, Landmarks) + Clear HDRI
        const envs = world.environments();
        if (envs.length > 0) {
          const envControls = envs.map((env) => checkboxCreate({
            label    : env.label,
            value    : env.visible,
            onChange : (v) => world.setEnvironmentVisible(env.id, v),
          }));
          if (world.currentHdri()) {
            envControls.push(buttonCreate({
              label   : 'Clear Active HDRI',
              onClick : () => { world.setHdri(null); rebuildRenderTab(); },
            }));
          }
          renderBody.append(sectionCreate({ title: 'Environment', children: envControls, open: true }));
        }
      };

      rebuildHierarchy();
      rebuildInspector();
      rebuildRenderTab();

      ctx.on('editor:selectionChanged', ({ selection }) => {
        tree.setSelected(selection);
        rebuildInspector();
      });
      ctx.on('world:changed', rebuildHierarchy);
      ctx.on('world:sceneLoaded', rebuildHierarchy);
      ctx.on('world:entityAdded', rebuildHierarchy);
      ctx.on('world:entityRemoved', rebuildHierarchy);
      ctx.on('world:environmentChanged', rebuildRenderTab);
      ctx.on('world:hdriChanged', rebuildRenderTab);
      ctx.on('world:timeOfDayChanged', updateSolarReadout);
      ctx.on('rendering:reversedZChanged', rebuildRenderTab);

      ctx.scope.add(() => {
        splitter.removeEventListener('pointerdown', onSplitDown);
        tree.dispose();
        root.remove();
      });

      return root;
    },
  };
}
