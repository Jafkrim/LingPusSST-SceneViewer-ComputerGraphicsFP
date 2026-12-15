// Astronomical solar ephemeris (NOAA equations) computing sun direction, altitude, azimuth, and diurnal factors
// from timezone offset, local clock, time offset, day of year, latitude, and longitude.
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

export function readRealtimeClock(timezoneOffsetHours, now = new Date()) {
  const utcMs     = now.getTime();
  const tzMs      = (Number(timezoneOffsetHours) || 0) * 3600000;
  const shifted   = new Date(utcMs + tzMs);
  const yearStart = Date.UTC(shifted.getUTCFullYear(), 0, 1);
  const dayOfYear = Math.floor((Date.UTC(shifted.getUTCFullYear(), shifted.getUTCMonth(), shifted.getUTCDate()) - yearStart) / 86400000) + 1;
  const timeHours = shifted.getUTCHours() + shifted.getUTCMinutes() / 60 + shifted.getUTCSeconds() / 3600;
  return { timeHours: wrapHours(timeHours), dayOfYear: numberClamp(dayOfYear, 1, 366) };
}

export function computeAstronomicalSolarState({
  timeHours           = 12,
  timeOffsetHours     = 0,
  timezoneOffsetHours = 0,
  dayOfYear           = 172,
  latitude            = 0,
  longitude           = 0,
  northYawDeg         = 0,
} = {}, outDir = new Vector3()) {
  const rawHours       = Number(timeHours) || 0;
  const offsetHours    = Number(timeOffsetHours) || 0;
  const tzHours        = Number(timezoneOffsetHours) || 0;
  const latDeg         = numberClamp(Number(latitude) || 0, -89.9, 89.9);
  const lonDeg         = numberClamp(Number(longitude) || 0, -180, 180);

  const totalHours     = rawHours + offsetHours;
  const dayShift       = Math.floor(totalHours / 24);
  const effectiveHours = wrapHours(totalHours);
  const doy            = ((((Math.round(Number(dayOfYear) || 1) - 1 + dayShift) % 365) + 365) % 365) + 1;

  // 1. Fractional year gamma (radians)
  const gamma = ((2 * Math.PI) / 365) * (doy - 1 + (effectiveHours - 12) / 24);

  // 2. Equation of time (minutes)
  const eqTime = 229.18 * (
    0.000075
    + 0.001868 * Math.cos(gamma)
    - 0.032077 * Math.sin(gamma)
    - 0.014615 * Math.cos(2 * gamma)
    - 0.040849 * Math.sin(2 * gamma)
  );

  // 3. Solar declination (radians)
  const decl = 0.006918
    - 0.399912 * Math.cos(gamma)
    + 0.070257 * Math.sin(gamma)
    - 0.006758 * Math.cos(2 * gamma)
    + 0.000907 * Math.sin(2 * gamma)
    - 0.002697 * Math.cos(3 * gamma)
    + 0.001480 * Math.sin(3 * gamma);

  // 4. True solar time (minutes) & solar hour angle (degrees)
  const timeOffsetMin = eqTime + 4 * lonDeg - 60 * tzHours;
  const tst           = ((effectiveHours * 60 + timeOffsetMin) % 1440 + 1440) % 1440;
  const hourAngleDeg  = tst / 4 - 180;
  const hourAngleRad  = hourAngleDeg * DEG2RAD;
  const latRad        = latDeg * DEG2RAD;

  // 5. Solar elevation (altitude) & azimuth (clockwise from geographic North)
  const sinElev      = numberClamp(Math.sin(latRad) * Math.sin(decl) + Math.cos(latRad) * Math.cos(decl) * Math.cos(hourAngleRad), -1, 1);
  const elevRad      = Math.asin(sinElev);
  const cosElev      = Math.max(1e-5, Math.cos(elevRad));
  const cosAz        = numberClamp((Math.sin(decl) - Math.sin(latRad) * sinElev) / (Math.cos(latRad) * cosElev), -1, 1);
  let azimuthDeg     = Math.acos(cosAz) * RAD2DEG;
  if (hourAngleDeg > 0) azimuthDeg = (360 - azimuthDeg) % 360;

  // 6. World vector (+Y up, -Z North, +X East, rotated by northYawDeg)
  const worldAzRad = (azimuthDeg + (Number(northYawDeg) || 0)) * DEG2RAD;
  outDir.set(
    Math.cos(elevRad) * Math.sin(worldAzRad),
    sinElev,
    -Math.cos(elevRad) * Math.cos(worldAzRad)
  ).normalize();

  const elevationDeg   = elevRad * RAD2DEG;
  const dayFactor      = numberClamp((sinElev + 0.10) / 0.48, 0, 1);
  const twilightFactor = numberClamp(1 - Math.abs(sinElev) / 0.26, 0, 1);
  const nightFactor    = numberClamp((-sinElev + 0.04) / 0.32, 0, 1);

  return {
    timeHours           : wrapHours(rawHours),
    effectiveHours,
    timeOffsetHours     : offsetHours,
    timezoneOffsetHours : tzHours,
    dayOfYear           : doy,
    latitude            : latDeg,
    longitude           : lonDeg,
    elevationDeg,
    azimuthDeg,
    dayFactor,
    twilightFactor,
    nightFactor,
    clockLabel          : formatTimeHours(effectiveHours),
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
