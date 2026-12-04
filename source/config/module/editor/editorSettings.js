// mount: CSS selector of the layer the editor panels are shown in (a layer of index.html).
// tool: file name of the editor/tool plugin that is chosen ('' = none). One tool runs at a time.
export default {
  mount : '#editor',
  tool  : '',
};

export const ui = {
  tool : { type: 'dropdown', label: 'Active tool', options: { plugins: { host: 'editor', kind: 'tool' } } },
};
