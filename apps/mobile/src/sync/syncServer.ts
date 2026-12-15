/** Validate the configured endpoint before displaying its host or attaching credentials. */
export function syncServerUrl(address: string): URL {
  const url = new URL(address);
  if (url.protocol !== "wss:" && url.protocol !== "https:") {
    throw new Error(
      "The sync server must use HTTPS or WSS. Insecure HTTP and WS connections are disabled.",
    );
  }
  if (url.username || url.password)
    throw new Error("Do not include credentials in the sync server URL.");
  return url;
}
