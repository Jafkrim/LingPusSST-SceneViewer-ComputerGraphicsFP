// toneMapping: the name of a three.js tone mapping without the "ToneMapping" ending (No, Linear, Reinhard, Cineon, ACESFilmic, AgX, Neutral).
export default {
  toneMapping : 'ACESFilmic',
  exposure    : 0.65,
  shadows     : true,
};

export const ui = {
  toneMapping : { type: 'dropdown', label: 'Tone mapping', options: ['No', 'Linear', 'Reinhard', 'Cineon', 'ACESFilmic', 'AgX', 'Neutral'] },
  exposure    : { type: 'slider', label: 'Exposure', min: 0.1, max: 4, step: 0.05 },
};
