// An angle in radians brought into the range [-PI, PI]. The same direction, but the number cannot grow without end
// (a camera that keeps turning in one direction would otherwise save an ever larger yaw).
export const angleWrap = (angle) => angle - Math.PI * 2 * Math.round(angle / (Math.PI * 2));
