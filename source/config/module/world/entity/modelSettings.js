// glTF / glb model loader with Draco, Meshopt, and optional BatchedMesh instancing.
export default {
  useBatching      : true,
  dracoDecoderPath : 'https://www.gstatic.com/draco/versioned/decoders/1.5.7/',
};

export const ui = {
  useBatching : { type: 'checkbox', label: 'Batch identical models' },
};
