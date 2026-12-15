import { serve, type Handlers } from "@eddy-works/never-rest/server";
import { pairingContract } from "@yatma/contracts/health";
import { parseWorkspaceSetup, workspaceProofInput } from "@yatma/core";
import { createHmac, timingSafeEqual } from "node:crypto";
import { Buffer } from "node:buffer";
import { ok } from "neverthrow";

type Setup = NonNullable<ReturnType<typeof parseWorkspaceSetup>>;

function sign(setup: Setup, role: "server" | "client", origin: string, challenge: string) {
  return createHmac("sha256", Buffer.from(setup.access, "hex"))
    .update(workspaceProofInput(role, origin, challenge))
    .digest();
}

/** Only prove possession for this request's own HTTPS origin. */
export function pairingApi(setup: Setup, origin: string) {
  const handlers: Handlers<typeof pairingContract, undefined> = {
    proveWorkspace: ({ body }) =>
      ok({ proof: sign(setup, "server", origin, body.nonce).toString("hex") }),
  };
  return serve(pairingContract, handlers, { origin: "yatma-pair", disclosure: "public" });
}

/** Accept short-lived origin-bound credentials, never a Clerk session or the setup code. */
export function personalOwner(secret: string, origin: string, token: string) {
  const setup = parseWorkspaceSetup(secret);
  const match = /^p1\.(\d{13})\.([a-f0-9]{64})$/.exec(token);
  if (!setup || !match || Math.abs(Date.now() - Number(match[1])) > 60_000) return null;
  const expected = sign(setup, "client", origin, match[1]!);
  return timingSafeEqual(expected, Buffer.from(match[2]!, "hex")) ? setup.owner : null;
}

export function personalEncryptionKey(secret: string) {
  const setup = parseWorkspaceSetup(secret);
  return setup ? Buffer.from(setup.encryption, "hex").toString("base64") : null;
}
