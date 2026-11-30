import engineSettings from '@/config/engineSettings.json';

const { handleDbName, handleStoreName, publicDirKey } = engineSettings.assetResolver;

function openHandleDb() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      resolve(null);
      return;
    }
    const req = indexedDB.open(handleDbName, 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore(handleStoreName);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function getStoredPublicHandle() {
  try {
    const db = await openHandleDb();
    if (!db) return null;
    return await new Promise((resolve) => {
      const tx = db.transaction(handleStoreName, 'readonly');
      const req = tx.objectStore(handleStoreName).get(publicDirKey);
      req.onsuccess = () => resolve(req.result ?? null);
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

export async function storePublicHandle(handle) {
  try {
    const db = await openHandleDb();
    if (!db || !handle) return;
    await new Promise((resolve) => {
      const tx = db.transaction(handleStoreName, 'readwrite');
      tx.objectStore(handleStoreName).put(handle, publicDirKey);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {}
}
