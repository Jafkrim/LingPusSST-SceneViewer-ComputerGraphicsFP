// Host settings for the world feature.
export default {
  restartDelay   : 150,
  restartAlso    : {
    entity   : ['world.sceneLoad', 'world.spatial'],
    collider : ['world.spatial', 'environment'],
  },
  inPlace        : ['world.sceneSerialize', 'world.viewportGuides', 'world.hdri', 'world.sky', 'world.lighting', 'world.fog', 'world.globalIllumination'],
  kinds          : ['entity', 'collider', 'system', 'environment'],
  schemaVersion  : 1,
  defaultPack    : 'lingPusITS',
  defaultSceneName : 'untitled',
  sceneParam     : 'scene',
  spawnCategory  : 'playerStart',
  pushIterations : 4,
  pushSlack      : 0.001,
  rayBackfaces   : false,
  batchPool      : {
    initialCapacity    : 32,
    minCapacity        : 4,
    growthFactor       : 2,
    maxShadowTriangles : 50000,
    rootGroupName      : 'BatchedWorldRoot',
  },
};

export const ui = {
  schemaVersion    : { type: 'readonly', label: 'Scene file version' },
  defaultPack      : { type: 'readonly', label: 'Default pack' },
  defaultSceneName : { type: 'readonly', label: 'Default scene name' },
  spawnCategory    : { type: 'readonly', label: 'Player start category' },
  pushIterations   : { type: 'number', label: 'Collision push iterations', min: 1, max: 10, step: 1 },
  pushSlack        : { type: 'number', label: 'Collision slack (m)', min: 0, max: 0.05, step: 0.0005 },
  rayBackfaces     : { type: 'checkbox', label: 'Rays hit back faces' },
};
