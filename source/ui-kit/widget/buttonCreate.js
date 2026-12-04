import '../style/widget.css';

export function buttonCreate({ label, onClick }) {
  const button = document.createElement('button');
  button.type      = 'button';
  button.className = 'lp-button';
  button.textContent = label;
  button.addEventListener('click', onClick);
  return button;
}
