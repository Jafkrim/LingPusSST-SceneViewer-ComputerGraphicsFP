// Entity builder for assets { type: 'box', size: [w, h, d], color }. The type is this file's name.
// A builder returns { build(entity) -> Object3D }. The scene load calls it for every entity whose asset type is this file.
import { BoxGeometry, Mesh, MeshStandardMaterial } from 'three';

export const activate = (ctx) => ({
  build(entity) {
    const asset = entity.asset ?? {};
    const size  = asset.size  ?? ctx.settings.get('size');
    const color = asset.color ?? ctx.settings.get('color');

    const mesh = new Mesh(new BoxGeometry(...size), new MeshStandardMaterial({ color, roughness: ctx.settings.get('roughness') }));
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  },
});
