const retiredPaths = [
  "/rpc",
  "/api/pair",
  "/api/sync",
  "/api/turns",
  "/api/review",
  "/api/gmail",
  "/api/images",
  "/api/settings",
];

/** Fence legacy workspace handlers before auth and Durable Object dispatch. */
export function legacyWorkspaceRequest(request: Request): boolean {
  const path = new URL(request.url).pathname;
  return (
    request.headers.get("upgrade")?.toLowerCase() === "websocket" ||
    retiredPaths.some((prefix) => path === prefix || path.startsWith(prefix + "/"))
  );
}
