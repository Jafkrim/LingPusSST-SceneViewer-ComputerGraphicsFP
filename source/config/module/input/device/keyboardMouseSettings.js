// lockTarget: CSS selector of the element that holds the pointer lock (the viewport layer in index.html).
// blockZoom: stop the ways to zoom the page from the page itself (ctrl + wheel, ctrl + a zoomKeys key, pinch), so the layout keeps its size.
// zoomKeys: KeyboardEvent.key values that zoom when pressed with ctrl or cmd.
export default {
  lockTarget : '#viewport',
  blockZoom  : true,
  zoomKeys   : ['+', '-', '=', '_', '0'],
};

export const ui = {
  blockZoom : { type: 'checkbox', label: 'Block page zoom and pinch' },
};
