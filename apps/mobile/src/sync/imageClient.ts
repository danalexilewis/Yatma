import { getSyncEngine } from "./engine";

/** Uploaded cover URLs are stable references, never public URLs or bearer tokens. */
export function isStoredImageUrl(uri: string): boolean {
  try {
    return /^\/api\/images\/[0-9a-f-]{36}$/.test(new URL(uri).pathname);
  } catch {
    return false;
  }
}

export async function readStoredImage(uri: string): Promise<string> {
  const engine = getSyncEngine();
  if (!engine) throw new Error("Connect to Yatma to load uploaded images.");
  return engine.client.readImage(uri);
}

export async function uploadStoredImage(bytes: Uint8Array, contentType: string): Promise<string> {
  const engine = getSyncEngine();
  if (!engine) throw new Error("Connect to Yatma before uploading an image.");
  return engine.client.uploadImage(bytes, contentType);
}

/** Identity fence for in-memory private image data; changes when sync changes accounts. */
export function imageSession(): unknown {
  return getSyncEngine()?.client ?? null;
}
