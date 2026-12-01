import defaultUiSettings from '@/config/uiSettings.json';
import hudSettings from '@/config/hudSettings.json';
import worldSettings from '@/config/worldSettings.json';
import renderSettings from '@/config/renderSettings.json';
import viewModesConfig from '@/config/viewModes.json';

const CAMERA_MODE_ACTIONS = Object.freeze({
  'camera.mode.surveyor': 'surveyor',
  'camera.mode.drone': 'drone',
  'camera.mode.walk': 'walk',
});

/**
 * Coordinates scene lifecycle actions (new/load/save) and controller-mode switching shortcuts.
 */
export class SceneActionController {
  constructor({
    eventBus,
    sceneManager,
    sceneSerializer,
    lightingRig,
    viewportGuides,
    pawnManager,
    uiManager,
    selectionTool,
    transformTool,
    placementTool = null,
    engine = null,
    uiSettings = defaultUiSettings,
    isBlocked = null,
  }) {
    if (!eventBus || !sceneManager || !sceneSerializer || !pawnManager) {
      throw new Error('SceneActionController requires core scene and pawn subsystems.');
    }

    this.eventBus = eventBus;
    this.sceneManager = sceneManager;
    this.sceneSerializer = sceneSerializer;
    this.lightingRig = lightingRig;
    this.viewportGuides = viewportGuides;
    this.pawnManager = pawnManager;
    this.uiManager = uiManager;
    this.selectionTool = selectionTool;
    this.transformTool = transformTool;
    this.placementTool = placementTool;
    this.engine = engine;
    this.uiSettings = uiSettings;
    this.isBlocked = isBlocked;

    this._unsubs = [
      this.eventBus.on('scene:requestLoadFromDisk', () => this.triggerSceneLoad()),
      this.eventBus.on('scene:resetForLoad', () => this.resetEngineState()),
      this.eventBus.on('input:action:down', ({ action } = {}) => {
        if (!action || this.isBlocked?.()) return;

        if (action === 'scene.new') {
          this.triggerSceneNew();
          return;
        }
        if (action === 'scene.load') {
          this.triggerSceneLoad();
          return;
        }
        if (action === 'scene.save') {
          this.triggerSceneSave();
          return;
        }
        if (action in CAMERA_MODE_ACTIONS) {
          const nextMode = CAMERA_MODE_ACTIONS[action];
          if (nextMode !== 'surveyor') {
            this.selectionTool?.clearSelection?.();
          }
          this.pawnManager.setMode(nextMode);
        }
      }),
    ];
  }

  isSceneActionAllowed() {
    if (this.isBlocked?.()) return false;
    const allowedModes =
      this.uiSettings?.sceneActions?.allowedModes ??
      this.sceneSerializer.saveConfig?.allowedModes ??
      ['surveyor'];
    return allowedModes.includes(this.pawnManager.activeMode);
  }

  /**
   * "New Scene" behaves like a fresh page load: scene, camera (mode, projection, FOV, transform),
   * lighting, game clock, tools, gizmo, view mode, render settings AND every HUD layout value
   * return to defaults. Only persisted preferences (theme, UI scale, animations, keybinds) are kept.
   */
  resetEngineState() {
    const defaultName =
      this.uiSettings?.sceneSave?.defaultFileName ?? worldSettings.defaultSceneName;

    if (this.placementTool?._activeDrag) this.placementTool._cancelDrag();
    if (this.transformTool?.isDragging) this.transformTool._cancelDrag();
    this.selectionTool?.clearSelection?.();
    this.sceneSerializer.newScene();
    this.sceneManager.setSceneNameFromFile(defaultName);
    this.lightingRig?.resetToDefault?.();
    this.viewportGuides?.resetToDefault?.();
    this.engine?.clock?.reset?.();
    this.pawnManager.resetToDefault();
    this.uiManager?.resetToDefault?.();
    this.eventBus.emit('settings:graphicsChanged', { reversedZ: renderSettings.renderer.reversedZ });

    this.eventBus.emit('viewport:guidesChanged', { ...defaultUiSettings.viewportGuides });
    this.eventBus.emit('gizmo:setMode', {
      mode: this.uiSettings?.gizmo?.mode ?? defaultUiSettings.gizmo.mode,
    });
    if (this.transformTool?.space === 'local') {
      this.eventBus.emit('gizmo:toggleSpace');
    }
    this.eventBus.emit('view:setMode', { mode: viewModesConfig.default });
  }

  triggerSceneNew() {
    // Works from every camera mode (Drone/Walk too); resetEngineState() returns to Surveyor.
    if (this.isBlocked?.()) return;
    const confirmed = window.confirm(hudSettings.sceneActions.newSceneConfirmMessage);
    if (!confirmed) return;
    this.resetEngineState();
  }

  async triggerSceneSave() {
    if (!this.isSceneActionAllowed()) return;
    try {
      const savedResult = await this.sceneSerializer.saveScene();
      const savedName = savedResult?.fileName ?? savedResult?.name;
      if (savedName) {
        this.sceneManager.setSceneNameFromFile(savedName);
      }
    } catch (err) {
      if (err?.name !== 'AbortError') {
        console.error('Failed to save scene:', err);
      }
    }
  }

  async triggerSceneLoad() {
    if (!this.isSceneActionAllowed()) return;
    try {
      // Same refresh as New Scene (camera, lighting, tools, HUD...), applied once a file is picked.
      const loaded = await this.sceneSerializer.loadSceneFromDisk({
        beforeLoad: () => this.resetEngineState(),
      });
      const loadedName = loaded?.fileName ?? loaded?.name;
      if (loadedName) {
        this.sceneManager.setSceneNameFromFile(loadedName);
      }
    } catch (err) {
      if (err?.name !== 'AbortError') {
        console.error('Failed to load scene:', err);
      }
    }
  }

  dispose() {
    for (const unsub of this._unsubs) unsub?.();
    this._unsubs = [];
  }
}
