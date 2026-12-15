import { hmac } from "@noble/hashes/hmac";
import { sha256 } from "@noble/hashes/sha256";
import { bytesToHex, hexToBytes } from "@noble/hashes/utils";
import * as SecureStore from "expo-secure-store";

export type WorkspaceKey = { origin: string; access: string };

export async function makeWorkspaceKey(origin: string, access: string): Promise<WorkspaceKey> {
  return { origin, access };
}

export async function signWorkspace(key: WorkspaceKey, data: Uint8Array) {
  return bytesToHex(hmac(sha256, hexToBytes(key.access), data));
}

export async function loadWorkspaceKey(owner: string): Promise<WorkspaceKey | null> {
  const raw = await SecureStore.getItemAsync("yatma.personal." + owner);
  return raw ? JSON.parse(raw) : null;
}

export async function storeWorkspaceKey(owner: string, key: WorkspaceKey | null) {
  const name = "yatma.personal." + owner;
  if (!key) return SecureStore.deleteItemAsync(name);
  await SecureStore.setItemAsync(name, JSON.stringify(key), {
    keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
  });
}
