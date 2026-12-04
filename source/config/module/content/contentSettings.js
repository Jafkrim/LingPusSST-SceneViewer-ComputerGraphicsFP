// manifestService: the service the app layer provides with the scanned content (see app/main.js).
// watchService: the service the app layer provides to subscribe to content changes (see app/main.js).
// idSeparator: joins pack id and scene name in a scene id (<pack>:<scene>). Neither may contain it.
// sceneFolder: the folder of a pack that holds scenes; the file ending comes from contentScan.folders for that folder.
export default {
  manifestService : 'content-manifest',
  watchService    : 'content-watch',
  idSeparator     : ':',
  sceneFolder     : 'scenes',
};
