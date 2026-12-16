// NOAA astronomical solar ephemeris: equation of time, declination, true solar time, elevation, azimuth, and diurnal factors.
import { Color, Vector3 } from 'three';
import { numberClamp } from '../../../shared/math/numberClamp.js';

const DEG2RAD = Math.PI / 180;
const RAD2DEG = 180 / Math.PI;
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

export function getLocalClockHours(timezoneOffsetHours = 0, now = new Date()) {
  const utcHours = now.getUTCHours() + now.getUTCMinutes() / 60 + now.getUTCSeconds() / 3600;
  return wrapHours(utcHours + (Number(timezoneOffsetHours) || 0));
}

export function getCurrentDayOfYear(now = new Date()) {
  const start = Date.UTC(now.getUTCFullYear(), 0, 0);
  const curr  = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  return Math.max(1, Math.min(365, Math.floor((curr - start) / 86400000)));
}

export function formatSolarSummary(solar) {
  if (!solar) return 'Solar —';
  const timeStr = formatTimeHours(solar.solarTimeHours ?? solar.timeHours);
  const elevStr = Number.isFinite(solar.elevationDeg) ? `${solar.elevationDeg.toFixed(1)}°` : '—';
  const azStr   = Number.isFinite(solar.azimuthDeg) ? `${Math.round(solar.azimuthDeg)}°` : '—';
  return `Solar ${timeStr} · Elev ${elevStr} · Az ${azStr}`;
}

// Supports both computeSolarState(optionsObject, outDir) and legacy computeSolarState(timeHours, azimuthDeg, outDir).
export function computeSolarState(input, secondArg, thirdArg) {
  let opts;
  let outDir;
  if (typeof input === 'object' && input !== null) {
    opts   = input;
    outDir = secondArg instanceof Vector3 ? secondArg : new Vector3();
  } else {
    opts   = { timeHours: input, northYawDeg: secondArg };
    outDir = thirdArg instanceof Vector3 ? thirdArg : new Vector3();
  }

  const baseHours           = wrapHours(opts.timeHours ?? 12);
  const timeOffsetHours     = Number(opts.timeOffsetHours) || 0;
  const timezoneOffsetHours = Number.isFinite(Number(opts.timezoneOffsetHours)) ? Number(opts.timezoneOffsetHours) : 7;
  const dayOfYear           = numberClamp(Math.round(Number(opts.dayOfYear) || 172), 1, 365);
  const latitude            = numberClamp(Number.isFinite(Number(opts.latitude)) ? Number(opts.latitude) : -7.2819, -89.9, 89.9);
  const longitude           = numberClamp(Number.isFinite(Number(opts.longitude)) ? Number(opts.longitude) : 112.7953, -180, 180);
  const northYawDeg         = Number(opts.northYawDeg) || 0;

  const localClockHours = wrapHours(baseHours + timeOffsetHours);

  // NOAA fractional year gamma (radians)
  const gamma = ((2 * Math.PI) / 365) * ((dayOfYear - 1) + (localClockHours - 12) / 24);

  // Equation of time (minutes)
  const equationOfTimeMin = 229.18 * (
    0.000075
    + 0.001868 * Math.cos(gamma)
    - 0.032077 * Math.sin(gamma)
    - 0.014615 * Math.cos(2 * gamma)
    - 0.040849 * Math.sin(2 * gamma)
  );

  // Solar declination angle (radians)
  const declRad = 0.006918
    - 0.399912 * Math.cos(gamma)
    + 0.070257 * Math.sin(gamma)
    - 0.006758 * Math.cos(2 * gamma)
    + 0.000907 * Math.sin(2 * gamma)
    - 0.002697 * Math.cos(3 * gamma)
    + 0.00148 * Math.sin(3 * gamma);

  // True solar time (minutes) and hour angle (degrees)
  const timeOffsetMin  = equationOfTimeMin + 4 * longitude - 60 * timezoneOffsetHours;
  const trueSolarMin   = (((localClockHours * 60 + timeOffsetMin) % 1440) + 1440) % 1440;
  const solarTimeHours = trueSolarMin / 60;
  const hourAngleDeg   = trueSolarMin / 4 - 180;
  const hourAngleRad   = hourAngleDeg * DEG2RAD;

  const latRad    = latitude * DEG2RAD;
  const sinLat    = Math.sin(latRad);
  const cosLat    = Math.cos(latRad);
  const sinDecl   = Math.sin(declRad);
  const cosDecl   = Math.cos(declRad);

  const cosZenith = numberClamp(sinLat * sinDecl + cosLat * cosDecl * Math.cos(hourAngleRad), -1, 1);
  const zenithRad = Math.acos(cosZenith);
  const elevRad   = Math.PI * 0.5 - zenithRad;
  const sinElev   = Math.sin(elevRad);
  const cosElev   = Math.cos(elevRad);

  // Geographic azimuth clockwise from True North (0=N, 90=E, 180=S, 270=W)
  const denom = Math.max(1e-6, cosElev);
  const sinAz = (-Math.sin(hourAngleRad) * cosDecl) / denom;
  const cosAz = (sinDecl - sinLat * sinElev) / Math.max(1e-6, cosLat * denom);
  const azimuthDeg = ((Math.atan2(sinAz, cosAz) * RAD2DEG) + 360) % 360;

  // Map geographic azimuth into Three.js world space (-Z = North, +X = East, rotated by northYawDeg)
  const sceneAzRad = (azimuthDeg + northYawDeg) * DEG2RAD;
  outDir.set(
    Math.sin(sceneAzRad) * cosElev,
    sinElev,
    -Math.cos(sceneAzRad) * cosElev,
  ).normalize();

  const elevationDeg   = elevRad * RAD2DEG;
  const dayFactor      = numberClamp((sinElev + 0.12) / 0.52, 0, 1);
  const twilightFactor = numberClamp(1 - Math.abs(sinElev) / 0.28, 0, 1);
  const nightFactor    = numberClamp((-sinElev + 0.05) / 0.35, 0, 1);

  return {
    timeHours           : baseHours,
    localClockHours,
    solarTimeHours,
    timeOffsetHours,
    timezoneOffsetHours,
    dayOfYear,
    latitude,
    longitude,
    northYawDeg,
    equationOfTimeMin,
    declinationDeg      : declRad * RAD2DEG,
    hourAngleDeg,
    azimuthDeg,
    elevationDeg,
    horiz               : Math.abs(cosElev),
    dayFactor,
    twilightFactor,
    nightFactor,
    sunDirection        : outDir,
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
