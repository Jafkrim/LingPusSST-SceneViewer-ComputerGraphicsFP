// kinds: plugin folders the world activates, in this order (entity builders and colliders first: the scene load and the spatial system need them).
// schemaVersion: version written to and accepted from a .scene.json.
// defaultPack: the pack whose default scene is loaded when the launch request names none.
// sceneParam: key of the scene id in the mode params (ctx.mode.params), for example { scene: 'lingPusITS:sandbox' }.
// spawnCategory: category of the entity that marks where the player starts.
// pushIterations: how many times a capsule is pushed out of the solids per query (a corner needs more than one).
// pushSlack: metres a capsule may sink into a surface before it is pushed (stops jitter and false "inside geometry" answers).
// rayBackfaces: true: a ray also hits the back of a triangle. false: only the front, so the player never stands on the underside of a floor.
// restartDelay: ms to wait after a setting changed, so a slider that is dragged applies once. A change in a plugin restarts that plugin and the ones its kind or id lists
// in restartAlso (plugin kind or id -> kinds or ids that follow it: a builder or collider change rebuilds what was built from it). inPlace: plugins left running when their settings change.
export default {
  restartDelay   : 150,
  restartAlso    : {
    entity   : ['world.sceneLoad', 'world.spatial'],
    collider : ['world.spatial', 'environment'],
  },
  inPlace        : ['world.sceneSerialize'],
  kinds          : ['entity', 'collider', 'system', 'environment'],
  schemaVersion  : 1,
  defaultPack    : 'lingPusITS',
  sceneParam     : 'scene',
  spawnCategory  : 'playerStart',
  pushIterations : 4,
  pushSlack      : 0.001,
  rayBackfaces   : false,
};

export const ui = {
  schemaVersion  : { type: 'readonly', label: 'Scene file version' },
  defaultPack    : { type: 'readonly', label: 'Default pack' },
  spawnCategory  : { type: 'readonly', label: 'Player start category' },
  pushIterations : { type: 'number', label: 'Collision push iterations', min: 1, max: 10, step: 1 },
  pushSlack      : { type: 'number', label: 'Collision slack (m)', min: 0, max: 0.05, step: 0.0005 },
  rayBackfaces   : { type: 'checkbox', label: 'Rays hit back faces' },
};
