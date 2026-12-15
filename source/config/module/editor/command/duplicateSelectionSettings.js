// protectSpawn: the spawn entity (world setting `spawnCategory`, PlayerStart by default) cannot be duplicated, so a scene keeps exactly one.
export default {
  protectSpawn : true,
};

export const ui = {
  protectSpawn : { type: 'checkbox', label: 'Protect PlayerStart from duplication' },
};
