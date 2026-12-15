// Host settings for the interaction feature (look-at raycasting and trigger action).
export default {
  maxDistance     : 6.0,
  lightPickRadius : 0.45,
  useAction       : 'interaction.use',
  defaultPrompt   : 'Interact',
};

export const ui = {
  maxDistance : { type: 'slider', label: 'Interact reach (m)', min: 1, max: 20, step: 0.5 },
};
