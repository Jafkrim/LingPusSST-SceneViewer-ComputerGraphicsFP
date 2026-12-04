// preset: file name of the theme/preset plugin that applies.
export default {
  preset: 'dark',
};

// options: { plugins: { host, kind } } lists the plugin files of that folder, so a new preset file shows up by itself.
export const ui = {
  preset: { type: 'dropdown', label: 'Theme', options: { plugins: { host: 'theme', kind: 'preset' } } },
};
