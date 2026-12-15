export function resolveClerkPublishableKey(): string | null {
  const key = process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY?.trim();
  return key && key.length > 0 ? key : null;
}

export function resolveSyncUrl(): string | null {
  const url = process.env.EXPO_PUBLIC_SYNC_URL?.trim();
  return url && url.length > 0 ? url : null;
}
