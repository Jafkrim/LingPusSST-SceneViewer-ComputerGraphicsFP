export function virtualModuleCreate(id, getSource) {
  const resolvedId = '\0' + id;

  return {
    resolvedId,
    resolveId : (requested) => (requested === id ? resolvedId : null),
    load      : (requested) => (requested === resolvedId ? getSource() : null),
  };
}
