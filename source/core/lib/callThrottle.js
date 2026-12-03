// leading + trailing throttle with flush() and cancel()
export function callThrottle(fn, interval) {
  let last    = -Infinity;
  let timer   = null;
  let pending = null;

  const fire = (args) => {
    last = Date.now();
    fn(...args);
  };

  const call = (...args) => {
    const wait = interval - (Date.now() - last);
    if (wait <= 0) {
      clearTimeout(timer);
      timer   = null;
      pending = null;
      fire(args);
      return;
    }

    pending = args;
    timer ??= setTimeout(() => {
      timer = null;
      const next = pending;
      pending = null;
      if (next) fire(next);
    }, wait);
  };

  call.flush = () => {
    clearTimeout(timer);
    timer = null;
    if (!pending) return;
    const next = pending;
    pending = null;
    fire(next);
  };

  call.cancel = () => {
    clearTimeout(timer);
    timer   = null;
    pending = null;
  };

  return call;
}
