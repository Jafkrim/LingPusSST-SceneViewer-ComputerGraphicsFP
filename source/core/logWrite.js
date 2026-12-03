export default function logWrite({ prefix, level, levels }, env = globalThis) {
  const min = levels.indexOf(level);
  if (min < 0) throw new Error(`[log] unknown level "${level}"`);

  const write = (name, tag, args) => {
    if (levels.indexOf(name) < min) return;
    const sink = env.console?.[name] ?? env.console?.log;
    sink?.call(env.console, `[${prefix}:${tag}]`, ...args);
  };

  const tag = (label) => Object.fromEntries(levels.map((name) => [name, (...args) => write(name, label, args)]));

  return { tag, ...tag('core') };
}
