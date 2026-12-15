// Host settings for the editor module.
export default {
  mount                  : '#editor',
  tool                   : 'translate',
  space                  : 'global',
  snapGridSize           : 1,
  uniformScale           : true,
  hudHidden              : false,
  historyMaxEntries      : 40,
  sidebarWidthPx         : 300,
  contentBrowserHeightPx : 270,
  panelsVisible : {
    toolbar        : true,
    sidebar        : true,
    contentBrowser : true,
    stats          : true,
    viewportGizmo  : true,
  },
  placement : {
    defaultDropDistance   : 12,
    snapToSurface         : true,
    snapToNearestVertex   : false,
    vertexSnapRadius      : 0.45,
  },
  pieMenus : {
    panels : {
      title         : 'Editor Panels',
      radiusPx      : 156,
      verticalFactor: 0.84,
      squirclePower : 1.65,
      items : [
        { id: 'toolbar',        label: 'Toolbar',         angleDeg: -90 },
        { id: 'viewportGizmo',  label: 'Viewport Gizmo',  angleDeg: -18 },
        { id: 'sidebar',        label: 'Sidebar',         angleDeg: 54  },
        { id: 'settings',       label: 'Settings',        angleDeg: 126 },
        { id: 'stats',          label: 'Statistics',      angleDeg: -162 },
      ],
    },
    camera : {
      title         : 'Camera Views',
      radiusPx      : 146,
      verticalFactor: 0.88,
      squirclePower : 1.42,
      items : [
        { id: 'top',    label: 'Top',    angleDeg: -90  },
        { id: 'back',   label: 'Back',   angleDeg: -30  },
        { id: 'right',  label: 'Right',  angleDeg: 30   },
        { id: 'bottom', label: 'Bottom', angleDeg: 90   },
        { id: 'left',   label: 'Left',   angleDeg: 150  },
        { id: 'front',  label: 'Front',  angleDeg: -150 },
      ],
    },
  },
};

export const ui = {
  tool         : { type: 'dropdown', label: 'Active tool', options: { plugins: { host: 'editor', kind: 'tool' } } },
  space        : { type: 'dropdown', label: 'Gizmo coordinate space', options: ['global', 'local'] },
  snapGridSize : { type: 'number', label: 'Snap grid size (m)', min: 0.001, max: 100, step: 0.05 },
  uniformScale : { type: 'checkbox', label: 'Uniform scale by default' },
  hudHidden    : { type: 'checkbox', label: 'Hide editor HUD' },
};
