import { buttonCreate }     from '../../../ui-kit/widget/buttonCreate.js';
import { panelCreate }      from '../../../ui-kit/widget/panelCreate.js';
import { settingsTreeCreate } from '../../../ui-kit/widget/settingsTreeCreate.js';
import { fieldProblem }     from '../../../ui-kit/widgetRender.js';

const opened = new Set();   // ids of the sections the user opened: kept while the screen is built again (a reset), emptied when it is opened

// Warns once per ui entry that cannot be shown (unknown type, missing option); the setting is then not shown.
export function settingsCheck(ctx) {
  const service = ctx.service.require('settings');

  for (const id of service.ids()) {
    for (const [key, entry] of Object.entries(service.ui(id))) {
      const problem = fieldProblem(entry);
      if (problem) ctx.log.warn(`setting "${id}.${key}": ${problem}, not shown`);
    }
  }
}

// The settings screen, built only from the ui descriptions via shared settingsTreeCreate widget.
export function settingsBuild(ctx, api, { refresh = false } = {}) {
  if (!refresh) opened.clear();
  const get     = ctx.settings.get;
  const service = ctx.service.require('settings');

  return panelCreate({
    title    : get('title'),
    size     : get('panelSize'),
    children : settingsTreeCreate({
      service,
      separator   : get('idSeparator'),
      resetLabel  : get('resetLabel'),
      restartMark : get('restartMark'),
      opened,
      onRefresh   : () => api.refresh(),
    }),
    footer   : [buttonCreate({ label: get('backLabel'), onClick: () => api.home() })],
  });
}
