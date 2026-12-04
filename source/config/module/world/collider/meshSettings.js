// skipHidden: a mesh that is not visible (itself or a parent) does not collide.
export default {
  skipHidden : true,
};

export const ui = {
  skipHidden : { type: 'checkbox', label: 'Hidden meshes do not collide', restart: true },
};
