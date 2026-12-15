/**
 * Unsigned Metro (`__DEV__`) may use the Worker `test-token` stub.
 * Release builds never send it; STAGE=dev with an empty Clerk secret is the only
 * Worker that accepts it.
 */
export const LOCAL_DEV_TEST_TOKEN = "test-token";

export type SyncAuth =
  | { readonly tokenMode: "personal"; readonly url: string }
  | { readonly tokenMode: "test-token"; readonly url: string };

/** Decide whether this session may open the Worker, and with which credential. */
export function resolveSyncAuth(input: {
  readonly isDev: boolean;
  readonly isSignedIn: boolean;
  readonly userId: string | null;
  readonly syncUrl: string | null;
}): SyncAuth | null {
  if (!input.syncUrl) return null;
  if (input.isSignedIn || input.userId) return null;
  if (input.isDev) return { tokenMode: "test-token", url: input.syncUrl };
  return null;
}

/** Only the personal workspace can issue a production sync credential. */
export async function tokenForSyncAuth(
  auth: SyncAuth,
  getWorkspaceToken: () => Promise<string | null>,
): Promise<string | null> {
  if (auth.tokenMode === "test-token") return LOCAL_DEV_TEST_TOKEN;
  return getWorkspaceToken();
}

/** Chat composer copy when the Worker client is not running. */
export function disconnectedChatMessage(
  isDev = typeof __DEV__ !== "undefined" && __DEV__,
  syncUrl = process.env.EXPO_PUBLIC_SYNC_URL?.trim() ?? "",
): string {
  if (isDev) {
    if (!syncUrl) {
      return "Message saved. Set EXPO_PUBLIC_SYNC_URL in apps/mobile/.env to your STAGE=dev Worker (wss://…/rpc). Local development does not require sign-in.";
    }
    return "Message saved. Waiting to connect to the local-dev Worker.";
  }
  return "Message saved. Connect to chat with Yatma. Open Settings → Account to set up cloud storage or sign in.";
}
