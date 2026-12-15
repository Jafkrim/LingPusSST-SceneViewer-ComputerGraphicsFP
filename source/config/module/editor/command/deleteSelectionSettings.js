// protectSpawn: the spawn entity (world setting `spawnCategory`, PlayerStart by default) cannot be deleted by this command.
export default {
  protectSpawn : true,
};

export const ui = {
  protectSpawn : { type: 'checkbox', label: 'Protect PlayerStart from deletion' },
};
