// Preset lights: point, spot, area (directional sun/moon is owned by the Astronomical Time-of-Day system; legacy directional still deserializes).
export default {
  clickSpawnPosition : [0, 0, 0],
  defaultColor       : '#ffffff',
  rotationOrder      : 'YXZ',
  catalog : [
    { id: 'point', label: 'Point Light' },
    { id: 'spot',  label: 'Spot Light' },
    { id: 'area',  label: 'Area Light' },
  ],
  types : {
    directional : {
      defaultName       : 'DirectionalLight',
      targetName        : 'DirectionalLightTarget',
      intensity         : 2.8,
      castShadow        : true,
      shadowMapSize     : 2048,
      shadowBias        : -0.0005,
      shadowNormalBias  : 0.02,
      shadowRadius      : 1,
      aimLocalDirection : [0.35, -0.8, -0.5],
      shadowFit : {
        fallbackRadius : 50,
        minRadius      : 10,
        maxRadius      : 200,
        padding        : 1.1,
        depthMargin    : 1.0,
        near           : 0.1,
        texelSnap      : true,
      },
    },
    spot : {
      defaultName       : 'SpotLight',
      targetName        : 'SpotLightTarget',
      intensity         : 25,
      distance          : 30,
      angleRad          : 0.5235987755982988,
      penumbra          : 0.35,
      decay             : 2,
      castShadow        : true,
      shadowMapSize     : 1024,
      shadowBias        : -0.0005,
      shadowRadius      : 2,
      aimLocalDirection : [0, 0, -1],
    },
    area : {
      defaultName : 'AreaLight',
      intensity   : 6,
      width       : 1,
      height      : 1,
    },
    point : {
      defaultName   : 'PointLight',
      intensity     : 15,
      distance      : 25,
      decay         : 2,
      castShadow    : false,
      shadowMapSize : 512,
      shadowBias    : -0.0005,
      shadowRadius  : 1,
    },
  },
};

export const ui = {
  defaultColor : { type: 'color', label: 'Default light color' },
};
