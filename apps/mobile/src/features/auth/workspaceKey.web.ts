import { bytesToHex, hexToBytes } from "@noble/hashes/utils";

type WorkspaceKey = { origin: string; access: CryptoKey };

/** IndexedDB can persist a non-extractable signing key without keeping the setup code. */
export async function makeWorkspaceKey(origin: string, access: string): Promise<WorkspaceKey> {
  const key = await crypto.subtle.importKey(
    "raw",
    new Uint8Array(hexToBytes(access)),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  return { origin, access: key };
}

export async function signWorkspace(key: WorkspaceKey, data: Uint8Array) {
  return bytesToHex(
    new Uint8Array(await crypto.subtle.sign("HMAC", key.access, new Uint8Array(data))),
  );
}

function transact<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>) {
  return new Promise<T>((resolve, reject) => {
    const open = indexedDB.open("yatma-personal", 1);
    open.onupgradeneeded = () => open.result.createObjectStore("keys");
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      try {
        const tx = db.transaction("keys", mode);
        const request = run(tx.objectStore("keys"));
        tx.oncomplete = () => resolve(request.result);
        tx.onabort = () => reject(tx.error);
      } catch (error) {
        reject(error);
      } finally {
        db.close();
      }
    };
  });
}

export async function loadWorkspaceKey(owner: string): Promise<WorkspaceKey | null> {
  return (await transact("readonly", (store) => store.get(owner))) ?? null;
}

export async function storeWorkspaceKey(owner: string, key: WorkspaceKey | null) {
  if (key) await transact("readwrite", (store) => store.put(key, owner));
  else await transact("readwrite", (store) => store.delete(owner));
}
