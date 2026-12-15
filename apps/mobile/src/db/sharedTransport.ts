const STORAGE_RETRY_KEY = "yatma.storageRetry";

/** Reload once after an interrupted file operation. A second failure stays on screen. */
export function reloadOnceForStorage(): boolean {
  if (typeof sessionStorage === "undefined") return false;
  if (sessionStorage.getItem(STORAGE_RETRY_KEY) === "1") return false;
  sessionStorage.setItem(STORAGE_RETRY_KEY, "1");
  window.location.reload();
  return true;
}

/** A recovered workspace can try this recovery again after a later interruption. */
export function clearStorageRetry(): void {
  if (typeof sessionStorage === "undefined") return;
  sessionStorage.removeItem(STORAGE_RETRY_KEY);
}
