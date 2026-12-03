// true when the name starts with the hidden prefix (for example ".gitkeep"); an empty prefix hides nothing
export const hiddenCheck = (name, prefix) => Boolean(prefix) && name.startsWith(prefix);
