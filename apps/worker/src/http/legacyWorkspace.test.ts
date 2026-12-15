import { expect, it } from "vite-plus/test";

import { legacyWorkspaceRequest } from "./legacyWorkspace.ts";

it("rejects legacy task, agent and review ingress including websocket upgrades", () => {
  for (const path of [
    "/api/sync/events",
    "/api/turns",
    "/api/review/schedule",
    "/api/gmail/import",
    "/api/pair",
    "/api/images",
    "/api/settings/model",
    "/rpc",
  ]) {
    expect(legacyWorkspaceRequest(new Request("https://example.test" + path))).toBe(true);
  }
  expect(
    legacyWorkspaceRequest(
      new Request("https://example.test/arbitrary", {
        headers: { Upgrade: "websocket" },
      }),
    ),
  ).toBe(true);
  expect(legacyWorkspaceRequest(new Request("https://example.test/health"))).toBe(false);
});
