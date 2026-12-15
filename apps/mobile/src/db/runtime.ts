import { Platform } from "react-native";

type DatabaseRuntime = {
  writeTail: Promise<void>;
  activeDatabaseName: string;
  accountSelectionGeneration: number;
};

const scope = globalThis as typeof globalThis & { __yatmaDatabaseRuntime?: DatabaseRuntime };

/** Preserve the write queue and selected folder across browser Fast Refresh. */
export function getDatabaseRuntime(): DatabaseRuntime {
  if (scope.__yatmaDatabaseRuntime) return scope.__yatmaDatabaseRuntime;
  const runtime = {
    writeTail: Promise.resolve(),
    activeDatabaseName: "personal",
    accountSelectionGeneration: 0,
  };
  scope.__yatmaDatabaseRuntime = runtime;
  return runtime;
}

export function isRetryableStorageError(error: unknown) {
  return Platform.OS === "web" && error instanceof Error && error.name === "AbortError";
}

export function storageErrorMessage(error: unknown) {
  const message = String(error);
  if (
    error instanceof Error &&
    error.message === "Reconnect task folder" &&
    typeof error.cause === "string"
  )
    return `Reconnect task folder. Choose “${error.cause}” to reopen your workspace.`;
  if (/Reconnect task folder/.test(message))
    return "Reconnect task folder. Choose the same folder to reopen your workspace.";
  if (/Web Locks are unavailable|not supported|secure context/i.test(message))
    return "Use a supported browser on localhost or HTTPS, then reload this page.";
  if (/QuotaExceededError|ENOSPC/i.test(message))
    return "Storage is full. Free up space and reopen Yatma to finish saving.";
  if (/conflict|invalid|missing/i.test(message))
    return "A workspace file needs attention. Preserve the folder and check recent edits before retrying.";
  return Platform.OS === "web"
    ? "Local storage was interrupted. Reload this page to retry."
    : "Local storage is unavailable. Try again to open your saved workspace.";
}
