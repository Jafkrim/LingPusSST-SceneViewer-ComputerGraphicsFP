import '../style/widget.css';

// Layout widget (not a field): titled groups of cards, the first group on top. A group is one row of cards that scrolls sideways when the width is short (the mouse wheel scrolls it too while it can move that way); the panel body scrolls up and down.
// { groups: [{ title, children, empty }] }: `empty` is the text shown when a group has no children, centred in a box the size of a card.

export function shelfCreate({ groups = [] }) {
  const shelf = document.createElement('div');
  shelf.className = 'lp-shelf';

  for (const { title, children = [], empty = '' } of groups) {
    const group = document.createElement('div');
    group.className = 'lp-shelf__group';

    const heading = document.createElement('h2');
    heading.className   = 'lp-shelf__title';
    heading.textContent = title;

    const track = document.createElement('div');
    track.className = 'lp-shelf__track';
    // a wheel turn over a row that can move sideways moves the row; at either end (or in a row that fits) the panel body gets the wheel
    track.addEventListener('wheel', (event) => {
      if (event.ctrlKey || event.deltaX !== 0 || event.deltaY === 0) return;
      const room = track.scrollWidth - track.clientWidth;
      if (room <= 0) return;
      const next = Math.min(room, Math.max(0, track.scrollLeft + event.deltaY));
      if (next === track.scrollLeft) return;
      track.scrollLeft = next;
      event.preventDefault();
    }, { passive: false });
    if (children.length) {
      track.append(...children);
    } else {
      // The same box as a card: a hidden copy of the card's parts keeps the size identical, and the message is centred over the whole box.
      const note = document.createElement('div');
      note.className = 'lp-shelf__empty';
      const shape = document.createElement('div');
      shape.className = 'lp-shelf__shape';
      const frame = document.createElement('span');
      frame.className = 'lp-item__frame';
      const text = document.createElement('span');
      text.className = 'lp-item__text';
      for (const part of ['lp-item__name', 'lp-item__detail']) {
        const line = document.createElement('span');
        line.className   = part;
        line.textContent = '\u00a0';
        text.append(line);
      }
      shape.append(frame, text);
      const message = document.createElement('span');
      message.className   = 'lp-shelf__message';
      message.textContent = empty;
      note.append(shape, message);
      track.append(note);
    }

    group.append(heading, track);
    shelf.append(group);
  }
  return shelf;
}
