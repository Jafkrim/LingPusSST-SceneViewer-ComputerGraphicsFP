// manifestService / watchService / writeService: services provided by app/main.js from virtual modules.
// idSeparator: joins pack id and scene name in a scene id (<pack>:<scene>). Neither may contain it.
// sceneFolder: folder of a pack that holds scenes. rootLabel: root node title shown in Content Browser.
export default {
  manifestService : 'content-manifest',
  watchService    : 'content-watch',
  writeService    : 'content-write',
  idSeparator     : ':',
  sceneFolder     : 'scenes',
  rootLabel       : 'content',
};
