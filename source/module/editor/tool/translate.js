import { toolBaseCreate } from '../lib/toolBase.js';

let active = null;
export function activate(ctx, api) {
  active = toolBaseCreate({ ctx, api, mode: 'translate' });
  ctx.scope.add(() => { active = null; });
}
export function update() { active?.update(); }
