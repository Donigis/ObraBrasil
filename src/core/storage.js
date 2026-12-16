/**
 * Camada de persistência 100% offline usando IndexedDB com backup/restauração JSON.
 */

const DB_NAME = 'ObraMasterProDB';
const DB_VERSION = 1;
const STORES = ['meta', 'orcamento', 'precos', 'fotos'];

let dbPromise = null;

export function openDB() {
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);

    req.onupgradeneeded = (event) => {
      const db = event.target.result;
      if (!db.objectStoreNames.contains('meta')) {
        db.createObjectStore('meta', { keyPath: 'key' });
      }
      if (!db.objectStoreNames.contains('orcamento')) {
        db.createObjectStore('orcamento', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('precos')) {
        db.createObjectStore('precos', { keyPath: 'codigo' });
      }
      if (!db.objectStoreNames.contains('fotos')) {
        db.createObjectStore('fotos', { keyPath: 'id' });
      }
    };

    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });

  return dbPromise;
}

export async function dbGet(storeName, key) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const req = tx.objectStore(storeName).get(key);
    req.onsuccess = () => resolve(req.result ?? null);
    req.onerror = () => reject(req.error);
  });
}

export async function dbGetAll(storeName) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const req = tx.objectStore(storeName).getAll();
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = () => reject(req.error);
  });
}

export async function dbPut(storeName, value) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).put(value);
    tx.oncomplete = () => resolve(value);
    tx.onerror = () => reject(tx.error);
  });
}

export async function dbDelete(storeName, key) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).delete(key);
    tx.oncomplete = () => resolve(true);
    tx.onerror = () => reject(tx.error);
  });
}

export async function dbClear(storeName) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).clear();
    tx.oncomplete = () => resolve(true);
    tx.onerror = () => reject(tx.error);
  });
}

export async function exportFullBackup() {
  const payload = {
    app: 'ObraMaster PRO',
    version: '1.0.0',
    exportedAt: new Date().toISOString(),
    data: {}
  };

  for (const store of STORES) {
    payload.data[store] = await dbGetAll(store);
  }
  return payload;
}

export async function importFullBackup(backupObj) {
  if (!backupObj || !backupObj.data) {
    throw new Error('Arquivo de backup inválido.');
  }

  for (const store of STORES) {
    if (Array.isArray(backupObj.data[store])) {
      await dbClear(store);
      for (const item of backupObj.data[store]) {
        await dbPut(store, item);
      }
    }
  }
  return true;
}