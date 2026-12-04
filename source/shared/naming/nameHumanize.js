// 'sprintMultiplier' -> 'Sprint multiplier'. Words of a camelCase name, for labels people read.
export function nameHumanize(name) {
  const text = String(name).replace(/[A-Z]/g, (letter) => ` ${letter.toLowerCase()}`);
  return text.charAt(0).toUpperCase() + text.slice(1);
}
