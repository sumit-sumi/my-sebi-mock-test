/**
 * IndexedDB Storage Layer for My SEBI Mock Test
 * Database: sebi_mock_db (v1)
 * Stores: folders, pdfs, mocks, attempts, settings
 */

(function () {
  const DB_NAME = 'sebi_mock_db';
  const DB_VERSION = 1;
  let dbInstance = null;

  function uid(prefix = 'id') {
    return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
  }

  function openDB() {
    if (dbInstance) return Promise.resolve(dbInstance);
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);

      request.onupgradeneeded = (event) => {
        const db = event.target.result;

        if (!db.objectStoreNames.contains('folders')) {
          const s = db.createObjectStore('folders', { keyPath: 'id' });
          s.createIndex('parentId', 'parentId', { unique: false });
        }
        if (!db.objectStoreNames.contains('pdfs')) {
          const s = db.createObjectStore('pdfs', { keyPath: 'id' });
          s.createIndex('folderId', 'folderId', { unique: false });
        }
        if (!db.objectStoreNames.contains('mocks')) {
          const s = db.createObjectStore('mocks', { keyPath: 'id' });
          s.createIndex('folderId', 'folderId', { unique: false });
        }
        if (!db.objectStoreNames.contains('attempts')) {
          const s = db.createObjectStore('attempts', { keyPath: 'id' });
          s.createIndex('mockId', 'mockId', { unique: false });
          s.createIndex('folderId', 'folderId', { unique: false });
        }
        if (!db.objectStoreNames.contains('settings')) {
          db.createObjectStore('settings', { keyPath: 'key' });
        }
      };

      request.onsuccess = (event) => {
        dbInstance = event.target.result;
        resolve(dbInstance);
      };

      request.onerror = (event) => {
        reject(event.target.error || new Error('Failed to open IndexedDB'));
      };
    });
  }

  async function tx(storeName, mode, callback) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(storeName, mode);
      const store = transaction.objectStore(storeName);
      let result;
      try {
        result = callback(store);
      } catch (err) {
        reject(err);
        return;
      }
      transaction.oncomplete = () => resolve(result && result.result !== undefined ? result.result : result);
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error);
    });
  }

  function getAll(storeName) {
    return openDB().then(
      (db) =>
        new Promise((resolve, reject) => {
          const req = db.transaction(storeName, 'readonly').objectStore(storeName).getAll();
          req.onsuccess = () => resolve(req.result || []);
          req.onerror = () => reject(req.error);
        })
    );
  }

  function getById(storeName, id) {
    return openDB().then(
      (db) =>
        new Promise((resolve, reject) => {
          const req = db.transaction(storeName, 'readonly').objectStore(storeName).get(id);
          req.onsuccess = () => resolve(req.result || null);
          req.onerror = () => reject(req.error);
        })
    );
  }

  function putItem(storeName, item) {
    return tx(storeName, 'readwrite', (store) => store.put(item)).then(() => item);
  }

  function deleteById(storeName, id) {
    return tx(storeName, 'readwrite', (store) => store.delete(id));
  }

  async function getSetting(key, defaultValue = null) {
    const row = await getById('settings', key);
    return row ? row.value : defaultValue;
  }

  function setSetting(key, value) {
    return putItem('settings', { key, value });
  }

  /**
   * Build starter folder structure on first launch
   */
  async function seedIfEmpty() {
    const seeded = await getSetting('library_seeded', false);
    if (seeded) return;

    const existing = await getAll('folders');
    if (existing.length > 0) {
      await setSetting('library_seeded', true);
      return;
    }

    const now = Date.now();
    const rootId = uid('fld');
    const mgmtId = uid('fld');
    const costingId = uid('fld');
    const econId = uid('fld');
    const commId = uid('fld');
    const finId = uid('fld');
    const caId = uid('fld');

    const starterFolders = [
      { id: rootId, name: 'SEBI Grade A – Phase 2', parentId: null, order: 0, createdAt: now },
      { id: mgmtId, name: 'Management', parentId: rootId, order: 0, createdAt: now + 1 },
      { id: costingId, name: 'Costing', parentId: rootId, order: 1, createdAt: now + 2 },
      { id: econId, name: 'Economics', parentId: rootId, order: 2, createdAt: now + 3 },
      { id: commId, name: 'Commerce and Accountancy', parentId: rootId, order: 3, createdAt: now + 4 },
      { id: finId, name: 'Finance', parentId: rootId, order: 4, createdAt: now + 5 },
      { id: caId, name: 'Current Affairs', parentId: rootId, order: 5, createdAt: now + 6 },

      // Management chapters
      { id: uid('fld'), name: 'Chapter 1 – Motivation Part 1', parentId: mgmtId, order: 0, createdAt: now + 7 },
      { id: uid('fld'), name: 'Chapter 2 – Motivation Part 2', parentId: mgmtId, order: 1, createdAt: now + 8 },
      { id: uid('fld'), name: 'Chapter 3 – Communication', parentId: mgmtId, order: 2, createdAt: now + 9 },
      { id: uid('fld'), name: 'Chapter 4 – Leadership', parentId: mgmtId, order: 3, createdAt: now + 10 },

      // Costing chapters
      { id: uid('fld'), name: 'Chapter 1 – Cost Accounting', parentId: costingId, order: 0, createdAt: now + 11 },
      { id: uid('fld'), name: 'Chapter 2 – Marginal Costing', parentId: costingId, order: 1, createdAt: now + 12 },

      // Finance chapters
      { id: uid('fld'), name: 'Chapter 1 – Time Value of Money', parentId: finId, order: 0, createdAt: now + 13 },
      { id: uid('fld'), name: 'Chapter 2 – Bonds', parentId: finId, order: 1, createdAt: now + 14 },
    ];

    for (const f of starterFolders) {
      await putItem('folders', f);
    }
    await setSetting('library_seeded', true);
  }

  /**
   * Collect all descendant folder IDs (including rootId itself)
   */
  function getDescendantFolderIds(folders, rootId) {
    const ids = new Set([rootId]);
    let added = true;
    while (added) {
      added = false;
      for (const f of folders) {
        if (f.parentId && ids.has(f.parentId) && !ids.has(f.id)) {
          ids.add(f.id);
          added = true;
        }
      }
    }
    return Array.from(ids);
  }

  /**
   * Build breadcrumb array from root to folderId
   */
  function getFolderPath(folders, folderId) {
    if (!folderId) return [];
    const map = new Map(folders.map((f) => [f.id, f]));
    const path = [];
    let current = map.get(folderId);
    const guard = new Set();
    while (current && !guard.has(current.id)) {
      guard.add(current.id);
      path.unshift(current);
      current = current.parentId ? map.get(current.parentId) : null;
    }
    return path;
  }

  function getFolderPathLabel(folders, folderId) {
    const path = getFolderPath(folders, folderId);
    return path.length ? path.map((f) => f.name).join(' / ') : 'My Library (Root)';
  }

  /**
   * Cascade delete a folder and everything inside it
   */
  async function deleteFolderCascade(folderId) {
    const [folders, pdfs, mocks, attempts] = await Promise.all([
      getAll('folders'),
      getAll('pdfs'),
      getAll('mocks'),
      getAll('attempts'),
    ]);
    const toDelete = new Set(getDescendantFolderIds(folders, folderId));
    const mockIdsToDelete = new Set();

    for (const fid of toDelete) {
      await deleteById('folders', fid);
    }
    for (const p of pdfs) {
      if (toDelete.has(p.folderId)) await deleteById('pdfs', p.id);
    }
    for (const m of mocks) {
      if (toDelete.has(m.folderId)) {
        mockIdsToDelete.add(m.id);
        await deleteById('mocks', m.id);
      }
    }
    for (const a of attempts) {
      if (toDelete.has(a.folderId) || mockIdsToDelete.has(a.mockId)) {
        await deleteById('attempts', a.id);
      }
    }
  }

  /**
   * Export entire database (excluding large raw PDF blobs) for backup
   */
  async function exportBackup() {
    const [folders, pdfs, mocks, attempts, settings] = await Promise.all([
      getAll('folders'),
      getAll('pdfs'),
      getAll('mocks'),
      getAll('attempts'),
      getAll('settings'),
    ]);
    const lightPdfs = pdfs.map((p) => {
      const { blob, ...rest } = p;
      return rest;
    });
    return {
      version: 1,
      exportedAt: new Date().toISOString(),
      folders,
      pdfs: lightPdfs,
      mocks,
      attempts,
      settings: settings.filter((s) => s.key !== 'ai_api_key'),
    };
  }

  async function importBackup(data) {
    if (!data || typeof data !== 'object') throw new Error('Invalid backup file');
    const stores = ['folders', 'pdfs', 'mocks', 'attempts', 'settings'];
    for (const name of stores) {
      if (Array.isArray(data[name])) {
        for (const item of data[name]) {
          await putItem(name, item);
        }
      }
    }
  }

  window.SebiDB = {
    uid,
    openDB,
    getAll,
    getById,
    putItem,
    deleteById,
    getSetting,
    setSetting,
    seedIfEmpty,
    getDescendantFolderIds,
    getFolderPath,
    getFolderPathLabel,
    deleteFolderCascade,
    exportBackup,
    importBackup,
  };
})();
