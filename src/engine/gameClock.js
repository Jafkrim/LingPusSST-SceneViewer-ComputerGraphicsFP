import defaultTimeSettings from '@/config/timeSettings.json';
import { clamp, wrap } from '@/utils/math.js';
import { deepMerge } from '@/utils/object.js';

/**
 * Prepared simulation clock driving scaled game time and 24-hour calendar tracking.
 * Emits `time:tick` every engine frame while keeping `ctx.dt` as real frame delta.
 */
export class GameClock {
  constructor({ eventBus = null, config = {} } = {}) {
    this.eventBus = eventBus;
    this._config = deepMerge(defaultTimeSettings, config);

    this._minScale = Number(this._config.clock?.minTimeScale ?? 0);
    this._maxScale = Number(this._config.clock?.maxTimeScale ?? 10000);
    this.timeScale = this._clampScale(this._config.clock?.timeScale ?? 1);
    this.paused = Boolean(this._config.clock?.paused ?? false);

    this.hoursPerDay = Math.max(1, Number(this._config.calendar?.hoursPerDay ?? 24));
    this.dayLengthRealSeconds = Math.max(
      1,
      Number(this._config.calendar?.dayLengthRealSeconds ?? 1200)
    );
    this.gameElapsedSec = 0;
    this.timeOfDayHours = wrap(
      Number(this._config.calendar?.startTimeOfDayHours ?? 12),
      this.hoursPerDay
    );
    this.dayIndex = Math.max(0, Math.floor(Number(this._config.calendar?.startDayIndex ?? 0)));

    this._unsubs = this._bindEvents();
  }

  _clampScale(scale) {
    const num = Number(scale);
    if (!Number.isFinite(num)) return this.timeScale ?? 1;
    return clamp(num, this._minScale, this._maxScale);
  }

  _bindEvents() {
    if (!this.eventBus) return [];
    return [
      this.eventBus.on('time:setScale', ({ timeScale } = {}) => {
        if (typeof timeScale === 'number') this.setTimeScale(timeScale);
      }),
      this.eventBus.on('time:setPaused', ({ paused } = {}) => {
        if (typeof paused === 'boolean') this.setPaused(paused);
      }),
      this.eventBus.on('time:setTimeOfDay', ({ hours } = {}) => {
        if (typeof hours === 'number') this.setTimeOfDay(hours);
      }),
      this.eventBus.on('settings:timeChanged', (patch = {}) => {
        this.configure(patch);
      }),
      this.eventBus.on('config:loaded', ({ fileName, data } = {}) => {
        if (fileName === 'timeSettings.json' && data) {
          this.configure(data);
        }
      }),
    ].filter(Boolean);
  }

  configure(patch = {}) {
    this._config = deepMerge(this._config, patch);
    if (patch.clock) {
      if (typeof patch.clock.minTimeScale === 'number') this._minScale = patch.clock.minTimeScale;
      if (typeof patch.clock.maxTimeScale === 'number') this._maxScale = patch.clock.maxTimeScale;
      if (typeof patch.clock.timeScale === 'number') this.setTimeScale(patch.clock.timeScale);
      if (typeof patch.clock.paused === 'boolean') this.setPaused(patch.clock.paused);
    }
    if (patch.calendar) {
      if (typeof patch.calendar.hoursPerDay === 'number' && patch.calendar.hoursPerDay > 0) {
        this.hoursPerDay = patch.calendar.hoursPerDay;
      }
      if (
        typeof patch.calendar.dayLengthRealSeconds === 'number' &&
        patch.calendar.dayLengthRealSeconds > 0
      ) {
        this.dayLengthRealSeconds = patch.calendar.dayLengthRealSeconds;
      }
    }
  }

  setTimeScale(scale) {
    const next = this._clampScale(scale);
    if (next === this.timeScale) return this.timeScale;
    this.timeScale = next;
    this.eventBus?.emit('time:scaleChanged', { timeScale: this.timeScale });
    return this.timeScale;
  }

  setPaused(paused) {
    const next = Boolean(paused);
    if (next === this.paused) return this.paused;
    this.paused = next;
    return this.paused;
  }

  setTimeOfDay(hours) {
    const num = Number(hours);
    if (!Number.isFinite(num)) return this.timeOfDayHours;
    this.timeOfDayHours = wrap(num, this.hoursPerDay);
    return this.timeOfDayHours;
  }

  reset() {
    this.timeScale = this._clampScale(this._config.clock?.timeScale ?? 1);
    this.paused = Boolean(this._config.clock?.paused ?? false);
    this.gameElapsedSec = 0;
    this.timeOfDayHours = wrap(
      Number(this._config.calendar?.startTimeOfDayHours ?? 12),
      this.hoursPerDay
    );
    this.dayIndex = Math.max(0, Math.floor(Number(this._config.calendar?.startDayIndex ?? 0)));
  }

  getSnapshot() {
    return {
      gameElapsedSec: this.gameElapsedSec,
      timeOfDayHours: this.timeOfDayHours,
      dayIndex: this.dayIndex,
      timeScale: this.timeScale,
      paused: this.paused,
    };
  }

  update(realDt) {
    const dt = Number.isFinite(realDt) && realDt > 0 ? realDt : 0;
    const gameDt = this.paused ? 0 : dt * this.timeScale;

    if (gameDt > 0) {
      this.gameElapsedSec += gameDt;
      const hoursAdvanced = (gameDt / this.dayLengthRealSeconds) * this.hoursPerDay;
      const rawHours = this.timeOfDayHours + hoursAdvanced;
      const rolledDays = Math.floor(rawHours / this.hoursPerDay);
      this.timeOfDayHours = wrap(rawHours, this.hoursPerDay);

      if (rolledDays > 0) {
        this.dayIndex += rolledDays;
        this.eventBus?.emit('time:dayChanged', {
          dayIndex: this.dayIndex,
          timeOfDayHours: this.timeOfDayHours,
        });
      }
    }

    this.eventBus?.emit('time:tick', {
      gameDt,
      ...this.getSnapshot(),
    });

    return gameDt;
  }

  dispose() {
    for (const unsub of this._unsubs) unsub?.();
    this._unsubs = [];
  }
}
