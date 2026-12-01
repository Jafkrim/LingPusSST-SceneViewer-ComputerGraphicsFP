import * as THREE from 'three';
import defaultUiSettings from '@/config/uiSettings.json';
import { createPresetLight, syncLightTransform } from '@/world/presetLight.js';
import { createPresetShape } from '@/world/presetShape.js';
import { makeUniqueSceneName } from '@/utils/sceneName.js';
import { computeBottomOffsetY, findSurfaceSnapPoint } from '@/world/surfaceSnap.js';

export class PlacementTool {
  constructor({
    canvas,
    sceneManager,
    sceneSerializer,
    assetResolver,
    camera,
    eventBus,
    batchPool = null,
    selectionTool = null,
    pawnManager = null,
    uiManager = null,
    config = defaultUiSettings,
  }) {
    if (!canvas || !sceneManager || !sceneSerializer || !assetResolver || !camera || !eventBus) {
      throw new Error(
        'PlacementTool requires canvas, sceneManager, sceneSerializer, assetResolver, camera, and eventBus.'
      );
    }

    this.canvas = canvas;
    this.sceneManager = sceneManager;
    this.sceneSerializer = sceneSerializer;
    this.assetResolver = assetResolver;
    this.camera = camera;
    this.eventBus = eventBus;
    this.batchPool = batchPool;
    this.selectionTool = selectionTool;
    this.pawnManager = pawnManager;
    this.uiManager = uiManager;
    this.config = config;

    this._activeDrag = null;
    this._dragToken = 0;
    this._raycaster = new THREE.Raycaster();
    this._raycaster.firstHitOnly = true;
    this._ndc = new THREE.Vector2();

    this._unsubs = [
      this.eventBus.on('camera:activeCameraChanged', ({ camera: nextCam } = {}) => {
        if (nextCam) this.camera = nextCam;
      }),
      this.eventBus.on('content:hoverAsset', (item) => {
        if (this._isPlaceableItem(item) && this.batchPool?.prewarmTemplate) {
          this.batchPool.prewarmTemplate(item.logicalPath, this.assetResolver);
        }
      }),
      this.eventBus.on('content:dragStart', (payload) => this._onDragStart(payload)),
      this.eventBus.on('content:dragMove', (payload) => this._onDragMove(payload)),
      this.eventBus.on('content:dragEnd', (payload) => this._onDragEnd(payload)),
      this.eventBus.on('render:beforeFrame', () => {
        if (this._activeDrag?.needsRaycast && this._activeDrag.lastClient) {
          this._activeDrag.needsRaycast = false;
          this._updateEntityAtClient(
            this._activeDrag.lastClient.x,
            this._activeDrag.lastClient.y
          );
        }
      }),
      this.eventBus.on('input:action:down', ({ action } = {}) => {
        if (action === 'tool.cancel' && this._activeDrag) {
          this._cancelDrag();
        }
      }),
    ].filter(Boolean);
  }

  _getConfig() {
    return {
      ...defaultUiSettings.placementTool,
      ...(this.config?.placementTool ?? {}),
    };
  }

  _isPlaceableItem(item) {
    if (!item) return false;
    if (item.category === 'presetLight' || item.category === 'presetShape') {
      return Boolean(item.presetType);
    }
    if (!item.logicalPath) return false;
    const cfg = this._getConfig();
    const allowed = cfg.allowedCategories ?? [];
    if (item.category && allowed.includes(item.category)) return true;

    const lower = item.logicalPath.toLowerCase();
    return lower.endsWith('.glb') || lower.endsWith('.gltf') || lower.endsWith('.prefab.json');
  }

  _clientToCanvasNdc(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) {
      return { inside: false, ndcX: 0, ndcY: 0 };
    }
    const inside =
      clientX >= rect.left &&
      clientX <= rect.right &&
      clientY >= rect.top &&
      clientY <= rect.bottom;

    const ndcX = ((clientX - rect.left) / rect.width) * 2 - 1;
    const ndcY = -((clientY - rect.top) / rect.height) * 2 + 1;
    return { inside, ndcX, ndcY };
  }

  _getSurfaceRoots() {
    const roots = [];
    if (this.batchPool?.batchRoot) roots.push(this.batchPool.batchRoot);
    if (this.sceneManager.worldGroup) roots.push(this.sceneManager.worldGroup);
    return roots;
  }

  /**
   * Drag-and-drop only (the gizmo never snaps to objects): non-light assets snap onto the surface of
   * existing objects under the cursor. The ground plane and lights never snap; with no object hit the
   * entity floats at `defaultDropDistance` along the cursor ray.
   */
  _computePlacementPosition(ndcX, ndcY, minBottomOffsetY, draggedEntity) {
    const cfg = this._getConfig();
    this._ndc.set(ndcX, ndcY);
    this._raycaster.setFromCamera(this._ndc, this.camera);

    if (cfg.snapToSurface && !draggedEntity?.isLight) {
      const point = findSurfaceSnapPoint({
        raycaster: this._raycaster,
        roots: this._getSurfaceRoots(),
        ignoreEntities: [draggedEntity],
        batchPool: this.batchPool,
        snapToVertex: cfg.snapToNearestVertex,
        vertexRadius: cfg.vertexSnapRadius,
        bottomOffsetY: minBottomOffsetY,
        firstHitOnly: true,
      });
      if (point) return point;
    }

    // Empty-space fallback: project forward along the camera ray
    return this._raycaster.ray.origin
      .clone()
      .addScaledVector(this._raycaster.ray.direction, cfg.defaultDropDistance);
  }

  _spawnPresetEntity(item) {
    if (item.category === 'presetLight') {
      const cleanBase = (item.label || 'Light').replace(/\s+/g, '');
      const name = makeUniqueSceneName(this.sceneManager.scene, cleanBase);
      const light = createPresetLight(item.presetType, {
        scene: this.sceneManager.scene,
        name,
      });
      const id = `preset_light_${Date.now()}_${Math.floor(Math.random() * 10000)}`;
      return this.sceneManager.addEntity(
        id,
        light,
        { name, type: light.type, presetCategory: 'BasicLight', presetType: item.presetType },
        this.sceneManager.lightingGroup ?? this.sceneManager.worldGroup
      );
    }

    const cleanBase = (item.label || 'Shape').replace(/\s+/g, '');
    const name = makeUniqueSceneName(this.sceneManager.scene, cleanBase);
    const mesh = createPresetShape(item.presetType, { name });
    const id = `preset_shape_${Date.now()}_${Math.floor(Math.random() * 10000)}`;
    return this.sceneManager.addEntity(
      id,
      mesh,
      { name, type: 'Mesh', presetCategory: 'BasicShape', presetType: item.presetType },
      this.sceneManager.worldGroup
    );
  }

  async _ensureSpawnedForDrag(drag) {
    if (drag.entity || drag.spawning) return;
    drag.spawning = true;

    try {
      const spawned =
        drag.item.category === 'presetLight' || drag.item.category === 'presetShape'
          ? this._spawnPresetEntity(drag.item)
          : await this.sceneSerializer.spawnEntityFromAsset(drag.item.logicalPath, {
              transform: {
                position: [0, 0, 0],
                rotation: [0, 0, 0],
                scale: [1, 1, 1],
              },
            });

      if (!this._activeDrag || this._activeDrag.token !== drag.token) {
        if (spawned?.userData?.entityId) {
          this.sceneManager.removeEntity(spawned.userData.entityId);
        }
        return;
      }

      drag.entity = spawned;
      drag.minBottomOffsetY = computeBottomOffsetY([spawned], spawned.position.y, this.batchPool);

      // Show the gizmo and selection outline on the entity while it is being dragged.
      this.selectionTool?.selectObject?.(spawned);

      if (drag.lastClient) {
        this._updateEntityAtClient(drag.lastClient.x, drag.lastClient.y);
      }
    } catch (err) {
      console.error('Failed to spawn dragged asset:', err);
      if (this._activeDrag?.token === drag.token) {
        this._cancelDrag();
      }
    } finally {
      drag.spawning = false;
    }
  }

  _updateEntityAtClient(clientX, clientY) {
    const drag = this._activeDrag;
    if (!drag) return;

    drag.lastClient = { x: clientX, y: clientY };
    const { inside, ndcX, ndcY } = this._clientToCanvasNdc(clientX, clientY);
    drag.insideViewport = inside;

    if (!inside) {
      if (drag.entity) drag.entity.visible = false;
      return;
    }

    if (!drag.entity) {
      this._ensureSpawnedForDrag(drag);
      return;
    }

    drag.entity.visible = true;
    const pos = this._computePlacementPosition(
      ndcX,
      ndcY,
      drag.minBottomOffsetY,
      drag.entity
    );
    drag.entity.position.copy(pos);
    if (drag.entity.isLight) {
      syncLightTransform(drag.entity);
    } else {
      drag.entity.updateMatrixWorld(true);
    }
    // Batched models only redraw when told their transform changed (also refreshes gizmo/outline).
    this.eventBus.emit('entity:transformUpdated', {
      target: drag.entity,
      id: drag.entity.userData?.entityId ?? drag.entity.uuid,
    });
  }

  _onDragStart({ item, clientX, clientY } = {}) {
    if (this.uiManager?.settingsPanel?.visible) return;
    if (!this._isPlaceableItem(item)) return;

    if (this.pawnManager && this.pawnManager.activeMode !== 'surveyor') {
      this.pawnManager.setMode('surveyor');
    }

    this.selectionTool?.clearSelection?.();

    const token = ++this._dragToken;
    this._activeDrag = {
      item,
      token,
      entity: null,
      spawning: false,
      minBottomOffsetY: 0,
      insideViewport: false,
      lastClient: null,
    };

    if (typeof clientX === 'number' && typeof clientY === 'number') {
      this._updateEntityAtClient(clientX, clientY);
    }
  }

  _onDragMove({ clientX, clientY } = {}) {
    if (!this._activeDrag) return;
    if (typeof clientX === 'number' && typeof clientY === 'number') {
      this._activeDrag.lastClient = { x: clientX, y: clientY };
      this._activeDrag.needsRaycast = true;
    }
  }

  _onDragEnd({ clientX, clientY, cancelled } = {}) {
    const drag = this._activeDrag;
    if (!drag) return;

    if (!cancelled && typeof clientX === 'number' && typeof clientY === 'number') {
      this._updateEntityAtClient(clientX, clientY);
    }

    const placedEntity = !cancelled && drag.insideViewport ? drag.entity : null;

    if (!placedEntity && drag.entity?.userData?.entityId) {
      this.sceneManager.removeEntity(drag.entity.userData.entityId);
      this.selectionTool?.clearSelection?.();
    }

    this._dragToken += 1;
    this._activeDrag = null;

    if (placedEntity) {
      placedEntity.visible = true;
      this.selectionTool?.selectObject?.(placedEntity);
      this.eventBus.emit('scene:changed', {
        reason: 'place',
        id: placedEntity.userData?.entityId ?? placedEntity.uuid,
      });
    }
  }

  _cancelDrag() {
    const drag = this._activeDrag;
    this._dragToken += 1;
    this._activeDrag = null;

    if (drag?.entity?.userData?.entityId) {
      this.sceneManager.removeEntity(drag.entity.userData.entityId);
      this.selectionTool?.clearSelection?.();
    }
  }

  dispose() {
    this._cancelDrag();
    for (const u of this._unsubs) u?.();
    this._unsubs = [];
  }
}
