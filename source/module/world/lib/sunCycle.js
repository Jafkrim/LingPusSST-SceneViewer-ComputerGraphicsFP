// Computes solar direction, elevation, and smooth diurnal factors from timeHours (0..24).
import { Color, Vector3 } from 'three';
import { numberClamp } from '../../../shared/math/numberClamp.js';

const DEG2RAD = Math.PI / 180;
const tmpA    = new Color();
const tmpB    = new Color();
const tmpC    = new Color();

export function wrapHours(hours) {
  const n = Number(hours);
  if (!Number.isFinite(n)) return 0;
  return ((n % 24) + 24) % 24;
}

export function formatTimeHours(hours) {
  const wrapped = wrapHours(hours);
  const h = Math.floor(wrapped);
  const m = Math.floor((wrapped - h) * 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function computeSolarState(timeHours, azimuthDeg, outDir = new Vector3()) {
  const wrapped   = wrapHours(timeHours);
  // 06:00 -> 0 deg (sunrise), 12:00 -> +90 deg (zenith), 18:00 -> 0 deg (sunset), 00:00 -> -90 deg
  const hourAngle = ((wrapped - 6) / 24) * Math.PI * 2;
  const sinElev   = Math.sin(hourAngle);
  const cosElev   = Math.cos(hourAngle);
  const azRad     = (Number(azimuthDeg) || 0) * DEG2RAD;

  // Tilt the arc slightly along azimuth so shadows sweep naturally across the ground plane.
  const horiz = Math.abs(cosElev);
  const x = Math.cos(azRad) * cosElev;
  const z = Math.sin(azRad) * cosElev;
  const y = sinElev;
  outDir.set(x, y, z).normalize();

  const elevationDeg   = Math.asin(numberClamp(sinElev, -1, 1)) / DEG2RAD;
  const dayFactor      = numberClamp((sinElev + 0.12) / 0.52, 0, 1);
  const twilightFactor = numberClamp(1 - Math.abs(sinElev) / 0.28, 0, 1);
  const nightFactor    = numberClamp((-sinElev + 0.05) / 0.35, 0, 1);

  return {
    timeHours: wrapped,
    azimuthDeg: Number(azimuthDeg) || 0,
    elevationDeg,
    horiz,
    dayFactor,
    twilightFactor,
    nightFactor,
    sunDirection: outDir,
  };
}

export function sampleDiurnalColor(palette, solar, outColor = new Color()) {
  tmpA.set(palette.night);
  tmpB.set(palette.twilight);
  tmpC.set(palette.day);

  if (solar.elevationDeg <= 0) {
    const t = numberClamp(solar.twilightFactor, 0, 1);
    return outColor.copy(tmpA).lerp(tmpB, t);
  }
  const t = numberClamp(solar.dayFactor, 0, 1);
  return outColor.copy(tmpB).lerp(tmpC, t);
}
