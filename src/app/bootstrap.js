import { Engine } from '@/engine/engine.js';
import { EventBus } from '@/engine/eventBus.js';
import { InputManager } from '@/engine/inputManager.js';
import { ResourceTracker } from '@/engine/resourceTracker.js';
import { AssetResolver } from '@/engine/assetResolver.js';
import { SceneManager } from '@/world/sceneManager.js';
import { SpatialIndex } from '@/world/spatialIndex.js';
import { SceneSerializer } from '@/world/sceneSerializer.js';
import { PresetSpawner } from '@/world/presetSpawner.js';
import { PawnManager } from '@/pawn/pawnManager.js';
import { SurveyorController } from '@/pawn/controllers/surveyorController.js';
import { DroneController } from '@/pawn/controllers/droneController.js';
import { WalkController } from '@/pawn/controllers/walkController.js';
import { LightingRig } from '@/rendering/lighting/lightingRig.js';
import { TimeOfDaySystem } from '@/rendering/lighting/timeOfDaySystem.js';
import { ViewportGuides } from '@/rendering/viewportGuides.js';
import { RenderPipeline } from '@/rendering/renderPipeline.js';
import { bindShadowFit } from '@/world/directionalShadowFit.js';
import renderSettings from '@/config/renderSettings.json';
import { PRStyle } from '@/rendering/styles/prStyle.js';
import { BatchPoolManager } from '@/rendering/batching/batchPoolManager.js';
import { ViewModeController } from '@/rendering/viewModes/index.js';
import { ThemeManager } from '@/ui/themes/themeManager.js';
import { UIManager } from '@/ui/uiManager.js';
import { isEditableElement } from '@/ui/panels/shared/domHelpers.js';
import { SelectionTool } from '@/tools/selectionTool.js';
import { PlacementTool } from '@/tools/placementTool.js';
import { TransformTool } from '@/tools/transformTool.js';
import { ContentActivationRouter } from '@/app/contentActivationRouter.js';
import { SceneActionController } from '@/app/sceneActionController.js';
import defaultUiSettings from '@/config/uiSettings.json';

/**
 * Bootstraps all engine, world, pawn, rendering, UI, and authoring-tool subsystems
 * and starts the main loop.
 */
export function bootstrapApp() {
  const canvas = document.getElementById('viewport');
  const hudRoot = document.getElementById('hud-root');

  if (!canvas || !hudRoot) {
    throw new Error('Root DOM elements (#viewport, #hud-root) not found.');
  }

  window.addEventListener(
    'contextmenu',
    (e) => {
      if (isEditableElement(e.target)) return;
      e.preventDefault();
    },
    { capture: true }
  );

  const eventBus = new EventBus();
  const engine = new Engine({ canvas, eventBus });

  const initialKeybinds = engine.getConfig('keybinds.json');
  const initialCameraSettings = engine.getConfig('cameraSettings.json');
  const initialUiSettings = engine.getConfig('uiSettings.json');
  const initialTimeSettings = engine.getConfig('timeSettings.json');

  // Apply CSS theme tokens before constructing SceneManager, ViewportGuides, or RenderPipeline
  // so 3D backdrop, grid, axes, and outline read resolved theme values immediately.
  const themeManager = new ThemeManager({
    eventBus,
    initialThemeId: initialUiSettings?.theme ?? defaultUiSettings.theme,
  });

  const inputManager = new InputManager({
    target: canvas,
    eventBus,
    keybinds: initialKeybinds,
  });
  engine.register('inputManager', inputManager, 0);

  const resourceTracker = new ResourceTracker({ eventBus });
  engine.register('resourceTracker', resourceTracker, 2);

  const assetResolver = new AssetResolver({
    eventBus,
    resourceTracker,
    config: initialUiSettings.contentBrowser,
  });
  engine.register('assetResolver', assetResolver, 5);

  const sceneManager = new SceneManager({
    eventBus,
    defaultSceneName: initialUiSettings.sceneSave?.defaultFileName,
  });
  engine.register('sceneManager', sceneManager, 10);

  const batchPool = new BatchPoolManager({
    scene: sceneManager.scene,
    eventBus,
  });
  sceneManager.batchPool = batchPool;
  engine.register('batchPool', batchPool, 12);

  const spatialIndex = new SpatialIndex({ sceneManager, eventBus, batchPool });
  engine.register('spatialIndex', spatialIndex, 15);

  const sceneSerializer = new SceneSerializer({
    sceneManager,
    assetResolver,
    eventBus,
    resourceTracker,
    batchPool,
    config: initialUiSettings.sceneSave,
  });
  engine.register('sceneSerializer', sceneSerializer, 16);

  const pawnManager = new PawnManager({
    eventBus,
    inputManager,
    aspect: engine.width / engine.height,
    config: {
      ...(initialCameraSettings?.camera ?? {}),
      reversedZ: renderSettings.renderer.reversedZ,
    },
  });
  engine.register('pawnManager', pawnManager, 20);
  pawnManager.setSceneBoundsProvider(() => sceneManager.worldGroup);

  const controllerDeps = {
    manager: pawnManager,
    camera: pawnManager.camera,
    inputManager,
    eventBus,
    spatialIndex,
  };

  const surveyorController = new SurveyorController({
    ...controllerDeps,
    config: initialCameraSettings.surveyor,
  });
  const droneController = new DroneController({
    ...controllerDeps,
    config: initialCameraSettings.drone,
  });
  const walkController = new WalkController({
    ...controllerDeps,
    config: initialCameraSettings.walk,
  });

  pawnManager.registerController('surveyor', surveyorController);
  pawnManager.registerController('drone', droneController);
  pawnManager.registerController('walk', walkController);
  pawnManager.setMode('surveyor');

  bindShadowFit({ eventBus, provider: () => sceneManager.worldGroup });
  const lightingRig = new LightingRig({ scene: sceneManager.scene, sceneManager, eventBus });
  engine.register('lightingRig', lightingRig, 30);

  const timeOfDaySystem = new TimeOfDaySystem({
    eventBus,
    lightingRig,
    config: initialTimeSettings?.dayNight,
  });
  engine.register('timeOfDaySystem', timeOfDaySystem, 32);

  const viewportGuides = new ViewportGuides({
    scene: sceneManager.scene,
    camera: pawnManager.camera,
    eventBus,
  });
  engine.register('viewportGuides', viewportGuides, 35);

  const renderPipeline = new RenderPipeline({
    canvas,
    scene: sceneManager.scene,
    camera: pawnManager.camera,
    eventBus,
    viewportGuides,
    config: {
      reversedZ: renderSettings.renderer.reversedZ,
    },
  });
  engine.register('renderPipeline', renderPipeline, 100);

  renderPipeline.registerStyle('pr', new PRStyle({ pipeline: renderPipeline, eventBus }));
  renderPipeline.setStyle('pr');

  const uiManager = new UIManager({
    root: hudRoot,
    eventBus,
    renderPipeline,
    assetResolver,
    sceneManager,
    pawnManager,
    themeManager,
    config: { ui: initialUiSettings },
  });
  engine.register('uiManager', uiManager, 110);

  const isModalBlocked = () => Boolean(uiManager.settingsPanel?.visible);

  const viewModeController = new ViewModeController({
    eventBus,
    renderPipeline,
    sceneManager,
    isInputBlocked: isModalBlocked,
  });
  renderPipeline.viewModeController = viewModeController;
  engine.register('viewModeController', viewModeController, 105);

  const presetSpawner = new PresetSpawner({ eventBus, sceneManager, lightingRig });
  engine.register('presetSpawner', presetSpawner, 112);

  const selectionTool = new SelectionTool({
    sceneManager,
    camera: pawnManager.camera,
    eventBus,
    batchPool,
    pawnManager,
    uiManager,
  });
  renderPipeline.selectionTool = selectionTool;
  engine.register('selectionTool', selectionTool, 115);

  const placementTool = new PlacementTool({
    canvas,
    sceneManager,
    sceneSerializer,
    assetResolver,
    camera: pawnManager.camera,
    eventBus,
    batchPool,
    selectionTool,
    pawnManager,
    uiManager,
    config: initialUiSettings,
  });
  engine.register('placementTool', placementTool, 116);

  const transformTool = new TransformTool({
    canvas,
    scene: sceneManager.scene,
    camera: pawnManager.camera,
    eventBus,
    selectionTool,
    sceneManager,
    batchPool,
    inputManager,
    pawnManager,
    surveyorController,
    uiManager,
    config: initialUiSettings,
  });
  engine.register('transformTool', transformTool, 117);

  const contentActivationRouter = new ContentActivationRouter({
    eventBus,
    sceneSerializer,
    sceneManager,
    isBlocked: isModalBlocked,
  });
  engine.register('contentActivationRouter', contentActivationRouter, 120);

  const sceneActionController = new SceneActionController({
    eventBus,
    sceneManager,
    sceneSerializer,
    lightingRig,
    viewportGuides,
    pawnManager,
    uiManager,
    selectionTool,
    transformTool,
    placementTool,
    engine,
    uiSettings: initialUiSettings,
    isBlocked: isModalBlocked,
  });
  engine.register('sceneActionController', sceneActionController, 125);

  viewportGuides.resetToDefault?.();
  eventBus.emit('viewport:guidesChanged', { ...defaultUiSettings.viewportGuides });
  pawnManager.resetToDefault();

  eventBus.on('camera:activeCameraChanged', ({ camera: nextCam } = {}) => {
    if (!nextCam) return;
    renderPipeline.camera = nextCam;
    selectionTool.camera = nextCam;
    placementTool.camera = nextCam;
  });

  eventBus.on('ui:viewportLayoutChanged', () => {
    const width = Math.max(1, Math.round(canvas.clientWidth || window.innerWidth));
    const height = Math.max(1, Math.round(canvas.clientHeight || window.innerHeight));

    if (typeof engine.resize === 'function') {
      engine.resize(width, height);
    } else {
      pawnManager.setAspect?.(width / height);
      renderPipeline.resize?.(width, height);
    }

    renderPipeline.update?.(0, {
      engine,
      scene: sceneManager.scene,
      camera: pawnManager.camera,
    });
  });

  eventBus.on('ui:contentBrowserVisibilityChanged', ({ visible } = {}) => {
    if (visible && pawnManager.activeMode !== 'surveyor') {
      pawnManager.setMode('surveyor');
    }
  });

  eventBus.on('input:pointerdown', ({ button } = {}) => {
    if (isModalBlocked()) return;
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    if (button === 0 || button === 2) {
      eventBus.emit('ui:closeContentBrowser');
    }
  });

  eventBus.on('config:loaded', ({ fileName, data } = {}) => {
    if (!data) return;
    if (fileName === 'keybinds.json') {
      inputManager.setKeybinds(data);
    } else if (fileName === 'cameraSettings.json') {
      if (data.surveyor) surveyorController.configure(data.surveyor);
      if (data.drone) droneController.configure(data.drone);
      if (data.walk) walkController.configure(data.walk);
    } else if (fileName === 'uiSettings.json') {
      if (data.contentBrowser) assetResolver.configure(data.contentBrowser);
      if (data.sceneSave) {
        sceneSerializer.configure(data.sceneSave);
        if (data.sceneSave.defaultFileName) {
          sceneManager.setSceneNameFromFile(data.sceneSave.defaultFileName);
        }
      }
    }
  });

  assetResolver.refreshManifest().catch((err) => {
    console.warn('Content manifest discovery failed:', err);
  });

  const onBeforeUnload = (e) => {
    e.preventDefault();
    e.returnValue = '';
  };

  window.addEventListener('beforeunload', onBeforeUnload);
  window.addEventListener(
    'unload',
    () => {
      window.removeEventListener('beforeunload', onBeforeUnload);
      engine.dispose();
    },
    { once: true }
  );

  engine.start();
  return engine;
}
