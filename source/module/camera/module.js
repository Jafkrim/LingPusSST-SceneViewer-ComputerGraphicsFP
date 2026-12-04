// Host of the camera feature. Plugin folder: mode. Owns the one PerspectiveCamera and the one neutral pose, and provides the "camera" service.
//
// Pose: { position: { x, y, z }, yaw, pitch }. The host owns it and puts it on the camera every frame. A camera mode reads and writes it:
// plugin.activate(ctx, api) receives api = { pose } (the host's own object, change it in place). A mode never touches the camera object.
// The chosen camera mode depends on the app mode: setting "modeFor" = { <app mode>: <plugin file name> }. An app mode that is not listed runs none.
//
// Per mode settings (read by the host, so a mode needs no code for them):
//   start         partial pose the mode starts from when nothing else applies
//   onSwitchFrom  'inherit' (take the pose the previous mode left; the saved pose only after a page load) | 'restore-own' (the pose this mode saved last)
//   action, keys  the input action that switches to this mode, and the key codes bound to it (the host binds them, input is not edited)
//
//   useSpawn      true: the first pose is the world's spawn point (the PlayerStart entity of the scene) when the mode has no saved pose
//
// Saved in ctx.session, key = setting "sessionKey" with {scene} (the scene id of the world service, setting "sceneFallback" while it has none) and {mode} (plugin file) filled in:
// { pose, state }, where state is the mode's own serializeState() data (crouch, orbit target, ...) given back to restoreState().
import { pluginTrack } from '../../shared/plugin/pluginTrack.js';
import { poseCopy, poseCreate, poseSame, poseSet } from './lib/poseKeep.js';
import { PerspectiveCamera } from 'three';

let camera    = null;
let hostCtx   = null;
let tracker   = null;
let owner     = null;     // handle of the mode whose pose is in `pose`
let ready     = false;    // a mode has set the pose since the page loaded
let kept      = null;     // the pose last written to the session
let waited    = 0;
const pose    = poseCreate();
const binds   = new Map();   // plugin id -> unbind

const chosen = (ctx) => ctx.settings.get('modeFor')[ctx.mode.current] ?? null;

// the scene id comes from the world service (<pack>:<scene>); sceneFallback is used while the world has none
const sceneOf = (ctx) => ctx.service.get('world')?.sceneId() ?? ctx.settings.get('sceneFallback');

const keyOf = (ctx, file) => ctx.settings.get('sessionKey')
  .replace('{scene}', sceneOf(ctx))
  .replace('{mode}', file);

// writes the pose and the private state of the mode that owns the pose
function keep(ctx) {
  if (!owner) return;
  ctx.session.set(keyOf(ctx, owner.file), { pose: poseCopy(pose), state: owner.has('serializeState') ? owner.serializeState() : null });
  kept   = poseCopy(pose);
  waited = 0;
}

// binds the keys of every camera mode that can run in the current app mode
function bindKeys(ctx) {
  const input = ctx.service.require('input');
  const live  = new Set(ctx.plugins('mode').map((handle) => handle.id));

  for (const [id, unbind] of binds) {
    if (!live.has(id)) { unbind(); binds.delete(id); }
  }
  for (const handle of ctx.plugins('mode')) {
    const keys = handle.ctx.settings.get('keys') ?? [];
    if (binds.has(handle.id) || !keys.length) continue;
    binds.set(handle.id, input.bind(handle.ctx.settings.get('action'), keys));
  }
}

export default {
  init(ctx) {
    hostCtx = ctx;
    const get = ctx.settings.get;
    camera = new PerspectiveCamera(get('fov'), get('aspect'), get('near'), get('far'));

    // fov, near and far can change while running (the settings screen); the aspect belongs to rendering
    ctx.settings.onChange(() => {
      camera.fov  = get('fov');
      camera.near = get('near');
      camera.far  = get('far');
      camera.updateProjectionMatrix();
    });

    ctx.service.provide('camera', {
      object: camera,
      // the camera mode chosen for the current app mode (null: none)
      get mode() { return chosen(ctx); },
      // a copy of the pose, and a way to change it (partial pose); both work whatever mode runs
      pose: {
        get : () => poseCopy(pose),
        set : (partial) => poseSet(pose, partial),
      },
      // switch the camera mode of the current app mode; false when no such mode runs here
      setMode(file) {
        if (!ctx.plugins('mode').some((handle) => handle.file === file)) return false;
        if (file === chosen(ctx)) return true;
        keep(ctx);
        ctx.settings.set('modeFor', { ...get('modeFor'), [ctx.mode.current]: file });
        tracker?.sync();
        return true;
      },
    });
  },

  async activate(ctx) {
    tracker = pluginTrack(ctx, 'mode', {
      api    : { pose },
      pick   : (handle) => handle.file === chosen(ctx),
      before : (handle) => {
        const mine   = ctx.session.get(keyOf(ctx, handle.file));
        const policy = handle.ctx.settings.get('onSwitchFrom');

        if (mine?.state != null && handle.has('restoreState')) handle.restoreState(mine.state);
        // first pose of a mode: its saved pose, else the scene's spawn (only for a mode with useSpawn), else its own start
        const spawn = handle.ctx.settings.get('useSpawn') ? ctx.service.get('world')?.spawn() : null;
        if (policy === 'restore-own' || !ready) poseSet(pose, mine?.pose ?? spawn ?? handle.ctx.settings.get('start'));

        owner = handle;
        ready = true;
        kept  = poseCopy(pose);
      },
    });

    // the kernel has already stopped plugins that left the mode; their state is still readable
    ctx.on('mode:changed', () => keep(ctx));
    ctx.on('app:flush', () => keep(ctx));
    ctx.on('input:action', ({ action }) => {
      const handle = ctx.plugins('mode').find((item) => item.ctx.settings.get('action') === action);
      if (handle) ctx.service.get('camera').setMode(handle.file);
    });
    ctx.on('rendering:resized', ({ aspect }) => {
      camera.aspect = aspect;
      camera.updateProjectionMatrix();
    });

    await tracker.start(() => bindKeys(ctx));
  },

  update(frame) {
    tracker?.update(frame);

    // autosave: only while the pose changes, and not more often than saveInterval seconds
    if (owner?.active) {
      if (poseSame(pose, kept)) waited = 0;
      else if ((waited += frame.rawDt) >= hostCtx.settings.get('saveInterval')) keep(hostCtx);
    }

    camera.position.set(pose.position.x, pose.position.y, pose.position.z);
    camera.rotation.set(pose.pitch, pose.yaw, 0, 'YXZ');
  },

  deactivate(ctx) {
    keep(ctx);
    for (const unbind of binds.values()) unbind();
    binds.clear();
    tracker?.clear();
  },

  dispose() {
    hostCtx = null;
    owner = null;
    ready = false;
  },
};
