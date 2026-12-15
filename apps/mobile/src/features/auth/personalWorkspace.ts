import { createClient } from "@eddy-works/never-rest/client";
import { bytesToHex } from "@noble/hashes/utils";
import { pairingContract } from "@yatma/contracts/health";
import { parseWorkspaceSetup, workspaceProofInput } from "@yatma/core";
import * as Crypto from "expo-crypto";

import { makeWorkspaceKey, signWorkspace, type WorkspaceKey } from "./workspaceKey";

async function randomKey() {
  return bytesToHex(await Crypto.getRandomBytesAsync(32));
}

/** Paste only into the private YATMA_SETUP field in the user's Cloudflare dashboard. */
export async function generateSetupCode(owner: string) {
  return `yatma1.${owner}.${await randomKey()}.${await randomKey()}`;
}

export function workerOrigin(address: string) {
  const input = address.trim();
  const url = new URL(input.includes("://") ? input : "https://" + input);
  if (
    url.protocol !== "https:" ||
    !/^[\w-]+\.[\w-]+\.workers\.dev$/.test(url.hostname) ||
    url.port ||
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    url.pathname !== "/"
  ) {
    throw new Error("Invalid Worker address");
  }
  return url.origin;
}

export async function prepareWorkspace(owner: string, address: string, code: string) {
  const setup = parseWorkspaceSetup(code);
  if (!setup || setup.owner !== owner) throw new Error("Setup code belongs to another account");
  return makeWorkspaceKey(workerOrigin(address), setup.access);
}

/** Only a Worker with this device's secret can answer the fresh, origin-bound challenge. */
export async function verifyWorkspace(key: WorkspaceKey) {
  const origin = workerOrigin(key.origin);
  const nonce = await randomKey();
  const api = createClient(pairingContract, {
    baseUrl: origin,
    fetch: (input, init) => fetch(input, { ...init, credentials: "omit", redirect: "error" }),
  });
  const response = await api.proveWorkspace({ body: { nonce } });
  const expected = await signWorkspace(key, workspaceProofInput("server", origin, nonce));
  if (!response.isOk() || response.value.proof !== expected)
    throw new Error("Workspace verification failed");
}

/** Recheck the destination before credentials are issued, including after a reload. */
export function workspaceSession(key: WorkspaceKey) {
  const origin = workerOrigin(key.origin);
  let verifiedUntil = 0;
  let verifying: Promise<void> | undefined;
  async function getToken() {
    if (Date.now() >= verifiedUntil) {
      verifying ??= verifyWorkspace(key)
        .then(() => {
          verifiedUntil = Date.now() + 30_000;
        })
        .finally(() => {
          verifying = undefined;
        });
      await verifying;
    }
    const now = String(Date.now());
    const signature = await signWorkspace(key, workspaceProofInput("client", origin, now));
    return `p1.${now}.${signature}`;
  }
  return { origin, getToken };
}
