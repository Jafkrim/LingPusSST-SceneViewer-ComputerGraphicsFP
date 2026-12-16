// Teleports the active camera pose to a target entity, explicit world coordinates, or activates a placed Camera Preset for guided tours.
import { Vector3 } from 'three';

export const appModes = ['playing'];

const tmpPos = new Vector3();

export function activate(ctx) {
  return {
    run(target, params = {}) {
      const camera = ctx.service.require('camera');
      const world  = ctx.service.get('world');
      const eyeY   = Number.isFinite(params.eyeHeightOffset) ? params.eyeHeightOffset : ctx.settings.get('eyeHeightOffset');

      if (params.targetId && world) {
        const entry = world.entity(params.targetId);
        if (entry?.object?.userData?.isCameraPreset) {
          ctx.emit('world:activateCameraPreset', { id: params.targetId });
          return { moved: true, cameraPresetId: params.targetId };
        }
      }

      let dest = null;
      let yaw  = params.yaw;

      if (Array.isArray(params.position) && params.position.length >= 3) {
        dest = { x: Number(params.position[0]) || 0, y: (Number(params.position[1]) || 0) + eyeY, z: Number(params.position[2]) || 0 };
      } else if (params.targetId && world) {
        const entry = world.entity(params.targetId);
        if (entry?.object) {
          entry.object.getWorldPosition(tmpPos);
          dest = { x: tmpPos.x, y: tmpPos.y + eyeY, z: tmpPos.z };
          if (!Number.isFinite(yaw)) yaw = entry.object.rotation.y;
        }
      }

      if (!dest) return { moved: false, reason: 'no valid teleport destination' };

      const nextPose = { position: dest };
      if (Number.isFinite(yaw)) nextPose.yaw = yaw;
      if (Number.isFinite(params.pitch)) nextPose.pitch = params.pitch;
      camera.pose.set(nextPose);
      return { moved: true, position: dest };
    },
  };
}
