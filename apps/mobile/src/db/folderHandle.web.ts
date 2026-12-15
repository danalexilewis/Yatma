type WritableDirectory = FileSystemDirectoryHandle & {
  queryPermission(options: { mode: "readwrite" }): Promise<PermissionState>;
};

const browser = globalThis as typeof globalThis & {
  showDirectoryPicker?: (options: { mode: "readwrite" }) => Promise<WritableDirectory>;
};

export function supportsFolderPicker() {
  return typeof browser.showDirectoryPicker === "function" && !!browser.indexedDB;
}

export async function pickFolder() {
  if (!browser.showDirectoryPicker) throw Error("Folder picker is unavailable");
  return browser.showDirectoryPicker({ mode: "readwrite" });
}

/** Store structured-cloneable directory handles in IndexedDB, outside the journal. */
async function accessHandle(key: string, handle?: WritableDirectory) {
  const database = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("yatma-folder-handles", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("handles");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  try {
    return await new Promise<WritableDirectory | undefined>((resolve, reject) => {
      const transaction = database.transaction("handles", handle ? "readwrite" : "readonly");
      const store = transaction.objectStore("handles");
      const request = handle ? store.put(handle, key) : store.get(key);
      transaction.oncomplete = () => resolve(handle ?? request.result);
      transaction.onabort = () => reject(transaction.error);
    });
  } finally {
    database.close();
  }
}

export function readFolderHandle(key: string) {
  return accessHandle(key);
}

export async function saveFolderHandle(key: string, handle: WritableDirectory) {
  await accessHandle(key, handle);
}
