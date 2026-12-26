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
    version: '1.2.0',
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
  const stores = STORES.filter(store => Array.isArray(backupObj.data[store]));
  if (stores.length === 0) throw new Error('Este arquivo não tem dados do ObraMaster.');

  // Tudo numa transação só: se um item falhar, os dados que já estavam no aparelho continuam lá
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(stores, 'readwrite');
    tx.oncomplete = () => resolve(true);
    tx.onabort = () => reject(tx.error || new Error('Backup com dados inválidos. Nada foi alterado.'));
    try {
      for (const store of stores) {
        const os = tx.objectStore(store);
        os.clear();
        for (const item of backupObj.data[store]) os.put(item);
      }
    } catch {
      tx.abort();
    }
  });
}