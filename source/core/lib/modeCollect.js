// The mode list is detected: transition keys and targets, plus every mode a module names. start must be one of them.
// unreachable: modes no transition leads to (except start), usually a typo in an appModes list.
// badPhases: entries of the per-mode phase map that name an unknown mode or phase.
export function modeCollect(entries, { transitions, phaseMap, phases, start, anyMode }) {
  const modes = new Set(Object.keys(transitions));
  const targets = new Set();

  for (const list of Object.values(transitions)) {
    for (const mode of list) {
      modes.add(mode);
      targets.add(mode);
    }
  }
  for (const entry of entries) {
    for (const mode of entry.appModes) {
      if (mode !== anyMode) modes.add(mode);
    }
  }

  const badPhases = [];
  for (const [mode, list] of Object.entries(phaseMap)) {
    if (!modes.has(mode)) badPhases.push({ mode, phase: mode });
    for (const phase of list) {
      if (!phases.includes(phase)) badPhases.push({ mode, phase });
    }
  }

  return {
    modes       : [...modes],
    unreachable : [...modes].filter((mode) => mode !== start && !targets.has(mode)),
    badPhases,
  };
}
