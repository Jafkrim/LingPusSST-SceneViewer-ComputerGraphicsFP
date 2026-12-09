// Right sidebar dock panel: Scene Outliner Hierarchy tree + Inspector / Render tabbed properties.
import { buttonCreate }   from '../../../ui-kit/widget/buttonCreate.js';
import { checkboxCreate } from '../../../ui-kit/widget/checkboxCreate.js';
import { readonlyCreate } from '../../../ui-kit/widget/readonlyCreate.js';
import { sectionCreate }  from '../../../ui-kit/widget/sectionCreate.js';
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

      const rebuildRenderTab = () => {
        renderBody.replaceChildren();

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

        // Scene Environment toggles (Sky, Lighting, Ground, Landmarks) + Clear HDRI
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
