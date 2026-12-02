import { ClerkProvider, useAuth } from "@clerk/expo";
import { tokenCache } from "@clerk/expo/token-cache";
import { type ReactNode, useEffect, useRef } from "react";

import { useAppStore } from "../../state/atoms";
import { useSetSyncStatus } from "../../state/syncStatusAtom";
import { startSyncEngine, type SyncEngine } from "../../sync/engine";
import { resolveSyncAuth, tokenForSyncAuth, type SyncAuth } from "../../sync/localDevAuth";

function resolveClerkPublishableKey(): string | null {
  const key = process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY?.trim();
  return key && key.length > 0 ? key : null;
}

function resolveSyncUrl(): string | null {
  const url = process.env.EXPO_PUBLIC_SYNC_URL?.trim();
  return url && url.length > 0 ? url : null;
}

function isMetroDev(): boolean {
  return typeof __DEV__ !== "undefined" && __DEV__;
}

function useSyncEngineConnection(options: {
  readonly sessionKey: string;
  readonly enabled: boolean;
  readonly auth: SyncAuth | null;
  readonly getClerkToken: () => Promise<string | null>;
}) {
  const { mergeRemoteEvents, state } = useAppStore();
  const setSyncStatus = useSetSyncStatus();
  const engineRef = useRef<SyncEngine | null>(null);
  const sessionGenerationRef = useRef({ key: options.sessionKey, generation: 0 });
  if (sessionGenerationRef.current.key !== options.sessionKey) {
    sessionGenerationRef.current = {
      key: options.sessionKey,
      generation: sessionGenerationRef.current.generation + 1,
    };
  }
  const getClerkTokenRef = useRef(options.getClerkToken);
  const mergeRemoteEventsRef = useRef(mergeRemoteEvents);
  const authRef = useRef(options.auth);
  getClerkTokenRef.current = options.getClerkToken;
  mergeRemoteEventsRef.current = mergeRemoteEvents;
  authRef.current = options.auth;
  const tokenMode = options.auth?.tokenMode ?? null;
  const url = options.auth?.url ?? null;
  const enabled = options.enabled;
  const sessionKey = options.sessionKey;
  const deviceId = state.deviceId;

  useEffect(() => {
    const auth = authRef.current;
    if (!enabled || !auth) {
      engineRef.current?.stop();
      engineRef.current = null;
      setSyncStatus("idle");
      return;
    }

    const sessionGeneration = sessionGenerationRef.current.generation;
    const isCurrentSession = () => sessionGenerationRef.current.generation === sessionGeneration;

    let engine: SyncEngine;
    try {
      engine = startSyncEngine({
        url: auth.url,
        getToken: () => {
          const current = authRef.current;
          if (!isCurrentSession() || !current) return Promise.resolve(null);
          return tokenForSyncAuth(current, () => getClerkTokenRef.current());
        },
        deviceId,
        onStatus: (status) => {
          if (isCurrentSession()) setSyncStatus(status);
        },
        mergeRemoteEvents: (events, cursor) => {
          if (!isCurrentSession()) throw new Error("sync session changed");
          return mergeRemoteEventsRef.current(events, cursor);
        },
      });
    } catch {
      setSyncStatus("error");
      return;
    }
    engineRef.current = engine;

    return () => {
      engine.stop();
      engineRef.current = null;
    };
  }, [deviceId, enabled, sessionKey, setSyncStatus, tokenMode, url]);
}

/** Unsigned Metro: connect with test-token. No Clerk hooks. */
function DevSyncBridge(props: { readonly children: ReactNode }) {
  const { state } = useAppStore();
  const auth = resolveSyncAuth({
    isDev: isMetroDev(),
    isSignedIn: false,
    userId: null,
    syncUrl: resolveSyncUrl(),
  });
  useSyncEngineConnection({
    sessionKey: `local-dev\u0000${state.deviceId}\u0000${state.ready ? "ready" : "boot"}`,
    enabled: state.ready && auth !== null,
    auth,
    getClerkToken: async () => null,
  });
  return props.children;
}

function ClerkSyncBridge(props: { readonly children: ReactNode }) {
  const { getToken, isLoaded, isSignedIn, sessionId, userId } = useAuth({
    treatPendingAsSignedOut: false,
  });
  const { state, switchLocalAccount } = useAppStore();
  const accountRequestRef = useRef<string | null>(null);
  const signedIn = Boolean(isSignedIn && userId);
  const sessionKey = signedIn
    ? `${userId ?? ""}\u0000${sessionId ?? ""}\u0000${state.deviceId}\u0000${state.ready}`
    : `unsigned-dev\u0000${sessionId ?? ""}\u0000${state.deviceId}\u0000${state.ready}`;
  const getTokenRef = useRef(getToken);
  getTokenRef.current = getToken;

  const accountId = signedIn ? (userId ?? null) : null;
  useEffect(() => {
    if (!isLoaded || (isSignedIn && !userId)) return;
    if (state.accountId === accountId && state.ready) return;
    const requestKey = accountId ?? "anonymous";
    if (accountRequestRef.current === requestKey) return;
    accountRequestRef.current = requestKey;
    void switchLocalAccount(accountId).catch((error) => {
      console.error("Local account switch failed", error);
    });
  }, [accountId, isLoaded, isSignedIn, state.accountId, state.ready, switchLocalAccount, userId]);

  const auth = resolveSyncAuth({
    isDev: isMetroDev(),
    isSignedIn: signedIn,
    userId: userId ?? null,
    syncUrl: resolveSyncUrl(),
  });
  const enabled =
    isLoaded &&
    state.ready &&
    auth !== null &&
    (auth.tokenMode === "test-token" || state.accountId === userId);

  useSyncEngineConnection({
    sessionKey,
    enabled,
    auth,
    getClerkToken: () => getTokenRef.current(),
  });

  return props.children;
}

/** Clerk when configured; Metro still opens the Worker without a session. */
export function AuthProvider(props: { readonly children: ReactNode }) {
  const publishableKey = resolveClerkPublishableKey();

  if (!publishableKey) {
    return <DevSyncBridge>{props.children}</DevSyncBridge>;
  }

  return (
    <ClerkProvider publishableKey={publishableKey} tokenCache={tokenCache}>
      <ClerkSyncBridge>{props.children}</ClerkSyncBridge>
    </ClerkProvider>
  );
}
