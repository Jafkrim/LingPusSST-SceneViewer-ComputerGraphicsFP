import * as THREE from 'three';
import timeSettings from '@/config/timeSettings.json';
import lightingSettings from '@/config/lightingSettings.json';
import { clamp, lerp, wrap } from '@/utils/math.js';
import { syncLightTransform } from '@/world/presetLight.js';

const DEG2RAD = THREE.MathUtils.DEG2RAD;
const _skyDir = new THREE.Vector3();
const _rayDir = new THREE.Vector3();
const _origin = new THREE.Vector3(0, 0, 0);
const _up = new THREE.Vector3(0, 1, 0);
const _lookMat = new THREE.Matrix4();
const _tmpQuat = new THREE.Quaternion();
const _dayColor = new THREE.Color();
const _horizonColor = new THREE.Color();

/**
 * Pure solar/lunar angle calculation from a 24-hour clock value.
 * Exported for standalone unit verification and future sky/weather integrations.
 */
export function computeCelestialAngles(timeOfDayHours, config = timeSettings.dayNight) {
  const sunriseHour = Number(config.sunriseHour ?? 6);
  const sunsetHour = Number(config.sunsetHour ?? 18);
  const peakElevationDeg = Number(config.peakElevationDeg ?? 70);
  const azimuthAtSunriseDeg = Number(config.azimuthAtSunriseDeg ?? 90);
  const hour = wrap(Number(timeOfDayHours) || 0, 24);

  let sunElevationDeg;
  let sunAzimuthDeg;

  if (hour >= sunriseHour && hour <= sunsetHour) {
    const daySpan = Math.max(0.01, sunsetHour - sunriseHour);
    const dayProgress = (hour - sunriseHour) / daySpan;
    sunElevationDeg = Math.sin(dayProgress * Math.PI) * peakElevationDeg;
    sunAzimuthDeg = wrap(azimuthAtSunriseDeg + dayProgress * 180, 360);
  } else {
    const nightSpan = Math.max(0.01, 24 - (sunsetHour - sunriseHour));
    const shiftedHour = hour < sunriseHour ? hour + 24 : hour;
    const nightProgress = (shiftedHour - sunsetHour) / nightSpan;
    sunElevationDeg = -Math.sin(nightProgress * Math.PI) * peakElevationDeg;
    sunAzimuthDeg = wrap(azimuthAtSunriseDeg + 180 + nightProgress * 180, 360);
  }

  const moonElevationDeg = -sunElevationDeg;
  const moonAzimuthDeg = wrap(sunAzimuthDeg + 180, 360);
  const isDay = sunElevationDeg >= 0;
  const daylightFactor = clamp(sunElevationDeg / Math.max(1, peakElevationDeg), 0, 1);

  return {
    elevationDeg: sunElevationDeg,
    azimuthDeg: sunAzimuthDeg,
    sunElevationDeg,
    sunAzimuthDeg,
    moonElevationDeg,
    moonAzimuthDeg,
    isDay,
    daylightFactor,
  };
}

/** Orients a directional light along `(elevationDeg, azimuthDeg)` using the shared ZXY aim convention. */
export function applyCelestialDirection(light, elevationDeg, azimuthDeg) {
  if (!light) return;
  const elevRad = elevationDeg * DEG2RAD;
  const azimRad = azimuthDeg * DEG2RAD;
  const cosElev = Math.cos(elevRad);

  _skyDir.set(
    cosElev * Math.sin(azimRad),
    Math.sin(elevRad),
    cosElev * Math.cos(azimRad)
  ).normalize();

  // Directional light casts rays along its local -Z axis; look from sky toward origin.
  _rayDir.copy(_skyDir).negate();
  _lookMat.lookAt(_origin, _rayDir, _up);
  _tmpQuat.setFromRotationMatrix(_lookMat);

  light.rotation.order = 'ZXY';
  light.quaternion.copy(_tmpQuat);
  light.rotation.setFromQuaternion(_tmpQuat, 'ZXY');
  syncLightTransform(light);
}

/**
 * Prepared Day-Night cycle scaffold.
 * Ships disabled (`timeSettings.dayNight.enabled = false`) so initial scene lighting is untouched.
 */
export class TimeOfDaySystem {
  constructor({
    eventBus,
    lightingRig = null,
    config = timeSettings.dayNight,
    palette = lightingSettings.dayNightPalette,
  }) {
    if (!eventBus) throw new Error('TimeOfDaySystem requires eventBus.');

    this.eventBus = eventBus;
    this.lightingRig = lightingRig;
    this.config = { ...timeSettings.dayNight, ...(config ?? {}) };
    this.palette = { ...lightingSettings.dayNightPalette, ...(palette ?? {}) };
    this.enabled = Boolean(this.config.enabled);
    this.lastState = null;

    this._unsubs = [
      this.eventBus.on('time:tick', ({ timeOfDayHours } = {}) => {
        if (!this.enabled || typeof timeOfDayHours !== 'number') return;
        this.applyTimeOfDay(timeOfDayHours);
      }),
      this.eventBus.on('settings:dayNightChanged', (patch = {}) => {
        this.configure(patch);
      }),
      this.eventBus.on('config:loaded', ({ fileName, data } = {}) => {
        if (fileName === 'timeSettings.json' && data?.dayNight) {
          this.configure(data.dayNight);
        }
      }),
    ];
  }

  configure(patch = {}) {
    this.config = { ...this.config, ...patch };
    if (typeof patch.enabled === 'boolean') {
      this.enabled = patch.enabled;
    }
  }

  setEnabled(enabled) {
    this.enabled = Boolean(enabled);
    this.config.enabled = this.enabled;
  }

  applyTimeOfDay(timeOfDayHours) {
    if (!this.enabled) return null;

    const angles = computeCelestialAngles(timeOfDayHours, this.config);
    this.lastState = { timeOfDayHours, ...angles };

    if (this.lightingRig) {
      if (this.config.driveSunLight && this.lightingRig.sunLight) {
        const sun = this.lightingRig.sunLight;
        applyCelestialDirection(sun, angles.sunElevationDeg, angles.sunAzimuthDeg);
        if (angles.isDay) {
          _dayColor.set(this.palette.daySunColor);
          _horizonColor.set(this.palette.horizonSunColor);
          sun.color.copy(_horizonColor).lerp(_dayColor, angles.daylightFactor);
          sun.intensity = lerp(
            this.palette.horizonSunIntensity,
            this.palette.daySunIntensity,
            angles.daylightFactor
          );
        } else {
          sun.intensity = 0;
        }
      }

      if (this.config.driveMoonLight && this.lightingRig.moonLight) {
        const moon = this.lightingRig.moonLight;
        applyCelestialDirection(moon, angles.moonElevationDeg, angles.moonAzimuthDeg);
        moon.color.set(this.palette.moonColor);
        moon.intensity = angles.isDay ? 0 : this.palette.moonIntensity;
      }

      if (this.lightingRig.ambientLight) {
        this.lightingRig.ambientLight.intensity = lerp(
          this.palette.nightAmbientIntensity,
          this.palette.dayAmbientIntensity,
          angles.daylightFactor
        );
      }
    }

    this.eventBus.emit('environment:timeOfDayChanged', this.lastState);
    return this.lastState;
  }

  dispose() {
    for (const unsub of this._unsubs) unsub?.();
    this._unsubs = [];
  }
}
