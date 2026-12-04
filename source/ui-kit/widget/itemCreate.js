import '../style/widget.css';

// Layout widget (not a field): a clickable card, like a world in a game's world list.
// { label, detail, badge, picture, onClick }: detail is a second line, badge a small tag on the picture, picture an image address.
// The picture frame is always there so cards line up; an image that cannot be loaded leaves it empty.
export function itemCreate({ label, detail = '', badge = '', picture = null, onClick }) {
  const item = document.createElement('button');
  item.type      = 'button';
  item.className = 'lp-item';

  const frame = document.createElement('span');
  frame.className = 'lp-item__frame';
  if (picture) {
    const image = document.createElement('img');
    image.className = 'lp-item__picture';
    image.alt       = '';
    image.src       = picture;
    image.addEventListener('error', () => image.remove());
    frame.append(image);
  }
  if (badge) {
    const tag = document.createElement('span');
    tag.className   = 'lp-item__badge';
    tag.textContent = badge;
    frame.append(tag);
  }

  const text = document.createElement('span');
  text.className = 'lp-item__text';
  const name = document.createElement('span');
  name.className   = 'lp-item__name';
  name.textContent = label;
  const more = document.createElement('span');
  more.className   = 'lp-item__detail';
  more.textContent = detail;
  text.append(name, more);

  item.append(frame, text);
  item.addEventListener('click', onClick);
  return item;
}
