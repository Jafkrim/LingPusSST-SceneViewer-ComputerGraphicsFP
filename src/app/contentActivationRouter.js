/**
 * Routes Content Browser asset activation events (`models`, `prefabs`, `scenes`, `environments`)
 * to the corresponding loader or spawner while respecting active modal locks.
 */
export class ContentActivationRouter {
  constructor({ eventBus, sceneSerializer, sceneManager, isBlocked = null }) {
    if (!eventBus || !sceneSerializer || !sceneManager) {
      throw new Error('ContentActivationRouter requires eventBus, sceneSerializer, and sceneManager.');
    }

    this.eventBus = eventBus;
    this.sceneSerializer = sceneSerializer;
    this.sceneManager = sceneManager;
    this.isBlocked = isBlocked;

    this._unsub = this.eventBus.on('content:activateAsset', async (item) => {
      if (this.isBlocked?.()) return;
      if (!item?.logicalPath) return;

      try {
        if (item.category === 'models' || item.category === 'prefabs') {
          await this.sceneSerializer.spawnEntityFromAsset(item.logicalPath);
        } else if (item.category === 'scenes') {
          // Same refresh as New Scene (handled by SceneActionController) before the scene loads.
          this.eventBus.emit('scene:resetForLoad', { source: 'contentBrowser' });
          await this.sceneSerializer.loadScene(item.logicalPath);
          this.sceneManager.setSceneNameFromFile(item.fileName ?? item.logicalPath);
        } else if (item.category === 'environments') {
          this.eventBus.emit('environment:loadRequest', { logicalPath: item.logicalPath });
        }
      } catch (err) {
        console.error('Failed to activate content asset:', err);
      }
    });
  }

  dispose() {
    this._unsub?.();
    this._unsub = null;
  }
}
