// margin: metres added to the box on every side.
export default {
  margin : 0,
};

export const ui = {
  margin : { type: 'number', label: 'Box margin (m)', min: 0, max: 5, step: 0.01, restart: true },
};
