// one page-unload handler that asks the guards synchronously (info.reason === 'unload'; a promise cannot be awaited there)
export function guardUnload(env, guards, event) {
  if (!env.addEventListener) return () => {};

  const handler = (e) => {
    for (const guard of guards) {
      let answer;
      try {
        answer = guard({ reason: 'unload' });
      } catch {
        answer = false;
      }
      if (answer === false || typeof answer === 'string') {
        e.preventDefault();
        e.returnValue = '';
        return;
      }
    }
  };

  env.addEventListener(event, handler);
  return () => env.removeEventListener(event, handler);
}
