export default function scopeOpen(name, onError = () => {}) {
  const disposers = [];
  let closed = false;

  const run = (disposer) => {
    try {
      disposer();
    } catch (error) {
      onError(error, name);
    }
  };

  const scope = {
    name,

    get closed() {
      return closed;
    },

    add(disposer) {
      if (typeof disposer !== 'function') throw new TypeError(`scope "${name}": disposer must be a function`);
      if (closed) run(disposer);
      else disposers.push(disposer);
      return disposer;
    },

    open(childName) {
      const child = scopeOpen(`${name}/${childName}`, onError);
      scope.add(child.close);
      child.add(() => {
        const at = disposers.indexOf(child.close);
        if (at >= 0) disposers.splice(at, 1);
      });
      return child;
    },

    close() {
      if (closed) return;
      closed = true;
      while (disposers.length) run(disposers.pop());
    },
  };

  return scope;
}
