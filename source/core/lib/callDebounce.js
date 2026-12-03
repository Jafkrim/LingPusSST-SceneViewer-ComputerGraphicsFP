// trailing debounce with flush() and cancel()
export function callDebounce(fn, delay) {
  let timer   = null;
  let pending = null;

  const run = () => {
    timer = null;
    const args = pending;
    pending = null;
    if (args) fn(...args);
  };

  const call = (...args) => {
    pending = args;
    clearTimeout(timer);
    timer = setTimeout(run, delay);
  };

  call.flush = () => {
    if (timer === null) return;
    clearTimeout(timer);
    run();
  };

  call.cancel = () => {
    clearTimeout(timer);
    timer   = null;
    pending = null;
  };

  return call;
}
