// Limits a number to the range [min, max].
export const numberClamp = (value, min, max) => Math.min(max, Math.max(min, value));
