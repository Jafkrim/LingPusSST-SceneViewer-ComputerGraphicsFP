import defaultUiSettings from '@/config/uiSettings.json';
import defaultCameraSettings from '@/config/cameraSettings.json';
import defaultKeybinds from '@/config/keybinds.json';
import engineSettings from '@/config/engineSettings.json';
import { deepMerge } from '@/utils/object.js';

const { storagePrefix, devEndpoint } = engineSettings.configStore;

const DEFAULT_CONFIGS = {
  'uiSettings.json': defaultUiSettings,
  'cameraSettings.json': defaultCameraSettings,
  'keybinds.json': defaultKeybinds,
};

/** Manages loading, merging, and persisting user settings across dev endpoint, folder handle, and localStorage. */
export class ConfigStore {
  constructor({ eventBus }) {
    this.eventBus = eventBus;
    this._dirHandle = null;
    this._configs = {};
    this._unsubs = [];

    for (const [fileName, defaults] of Object.entries(DEFAULT_CONFIGS)) {
      this._configs[fileName] = this._readStorageSync(fileName, structuredClone(defaults));
    }

    this._bindEvents();
    this.hydrateFromDisk();
  }

  _bindEvents() {
    this._unsubs = [
      this.eventBus.on('config:save', ({ fileName, data, merge = true } = {}) => {
        if (!fileName || !data) return;
        const base = this._configs[fileName] ?? DEFAULT_CONFIGS[fileName] ?? {};
        const next = merge ? deepMerge(base, data) : data;
        this.saveConfigFile(fileName, next);
      }),
      this.eventBus.on('config:reset', ({ fileName } = {}) => {
        if (fileName) this.resetConfigFile(fileName);
      }),
      this.eventBus.on('config:linkDirectory', () => {
        this.linkLocalConfigDir();
      }),
      this.eventBus.on('settings:cameraChanged', (patch = {}) => {
        const next = deepMerge(this._configs['cameraSettings.json'], patch);
        this.saveConfigFile('cameraSettings.json', next);
      }),
      this.eventBus.on('settings:keybindsChanged', ({ keybinds } = {}) => {
        if (keybinds) this.saveConfigFile('keybinds.json', keybinds);
      }),
      this.eventBus.on('settings:postProcessChanged', (patch = {}) => {
        const next = deepMerge(this._configs['postProcessSettings.json'] ?? {}, patch);
        this.saveConfigFile('postProcessSettings.json', next);
      }),
    ];
  }

  _sanitizeUiSessionState(data) {
    if (!data || typeof data !== 'object') return data;
    const clean = structuredClone(data);
    clean.panels = structuredClone(defaultUiSettings.panels);
    clean.hudHidden = Boolean(defaultUiSettings.hudHidden);
    if (clean.editorPanel && typeof clean.editorPanel === 'object') {
      clean.editorPanel.activeTab = defaultUiSettings.editorPanel.activeTab;
    }
    return clean;
  }

  _normalizeLoaded(fileName, fallback, rawData) {
    const merged = deepMerge(fallback, rawData);
    return fileName === 'uiSettings.json' ? this._sanitizeUiSessionState(merged) : merged;
  }

  _readStorageSync(fileName, fallback) {
    if (import.meta.env.DEV) {
      return fileName === 'uiSettings.json' ? this._sanitizeUiSessionState(fallback) : fallback;
    }
    try {
      const raw = window.localStorage.getItem(`${storagePrefix}${fileName}`);
      if (!raw) {
        return fileName === 'uiSettings.json' ? this._sanitizeUiSessionState(fallback) : fallback;
      }
      return this._normalizeLoaded(fileName, fallback, JSON.parse(raw));
    } catch {
      return fallback;
    }
  }

  getConfig(fileName) {
    return this._configs[fileName] ?? structuredClone(DEFAULT_CONFIGS[fileName] ?? {});
  }

  async loadConfigFile(fileName, fallback = DEFAULT_CONFIGS[fileName] ?? {}) {
    if (import.meta.env.DEV) {
      try {
        const res = await fetch(`${devEndpoint}/${encodeURIComponent(fileName)}`, {
          cache: 'no-store',
        });
        if (res.ok) {
          const merged = this._normalizeLoaded(fileName, fallback, await res.json());
          this._configs[fileName] = merged;
          return merged;
        }
      } catch {}
    }

    if (this._dirHandle) {
      try {
        const fh = await this._dirHandle.getFileHandle(fileName);
        const file = await fh.getFile();
        const merged = this._normalizeLoaded(fileName, fallback, JSON.parse(await file.text()));
        this._configs[fileName] = merged;
        return merged;
      } catch {}
    }

    const stored = this._readStorageSync(fileName, fallback);
    this._configs[fileName] = stored;
    return stored;
  }

  async saveConfigFile(fileName, data) {
    this._configs[fileName] = data;
    const toPersist =
      fileName === 'uiSettings.json' ? this._sanitizeUiSessionState(data) : data;
    const serialized = `${JSON.stringify(toPersist, null, 2)}\n`;

    if (import.meta.env.DEV) {
      try {
        await fetch(`${devEndpoint}/${encodeURIComponent(fileName)}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: serialized,
        });
      } catch {}
    }

    if (this._dirHandle) {
      try {
        const fh = await this._dirHandle.getFileHandle(fileName, { create: true });
        const writable = await fh.createWritable();
        await writable.write(serialized);
        await writable.close();
      } catch {}
    }

    try {
      window.localStorage.setItem(`${storagePrefix}${fileName}`, serialized);
    } catch {}
  }

  async resetConfigFile(fileName) {
    const defaults = structuredClone(DEFAULT_CONFIGS[fileName] ?? {});
    await this.saveConfigFile(fileName, defaults);
    this.eventBus.emit('config:loaded', { fileName, data: defaults });
  }

  async linkLocalConfigDir() {
    if (!window.showDirectoryPicker) return false;
    try {
      this._dirHandle = await window.showDirectoryPicker({ mode: 'readwrite' });
      for (const [fileName, data] of Object.entries(this._configs)) {
        await this.saveConfigFile(fileName, data);
      }
      return true;
    } catch {
      return false;
    }
  }

  async hydrateFromDisk() {
    for (const [fileName, defaults] of Object.entries(DEFAULT_CONFIGS)) {
      const data = await this.loadConfigFile(fileName, structuredClone(defaults));
      this.eventBus.emit('config:loaded', { fileName, data });
    }
  }

  dispose() {
    for (const unsub of this._unsubs) unsub?.();
    this._unsubs = [];
    this._dirHandle = null;
  }
}
