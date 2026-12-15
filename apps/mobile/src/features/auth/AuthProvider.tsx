import { ClerkProvider, useAuth } from "@clerk/expo";
import { tokenCache } from "@clerk/expo/token-cache";
import { useRouter } from "expo-router";
import { type ReactNode, useEffect, useRef, useState } from "react";

import { bindWorkspaceOrigin } from "../../db/database";
import { useAppStore } from "../../state/atoms";
import { useSetSyncStatus } from "../../state/syncStatusAtom";
import { startSyncEngine, type SyncEngine } from "../../sync/engine";
import { resolveSyncAuth, tokenForSyncAuth, type SyncAuth } from "../../sync/localDevAuth";
import { loadWorkspaceKey, storeWorkspaceKey } from "./workspaceKey";
import { prepareWorkspace, verifyWorkspace, workspaceSession } from "./personalWorkspace";
import { WorkspaceContext } from "./workspaceContext";
import { resolveClerkPublishableKey, resolveSyncUrl } from "./cloudConfig";

function isMetroDev(): boolean {
  return typeof __DEV__ !== "undefined" && __DEV__;
}

function useSyncEngineConnection(options: {
  readonly sessionKey: string;
  readonly enabled: boolean;
  readonly auth: SyncAuth | null;
  readonly getSessionToken: () => Promise<string | null>;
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
  const getSessionTokenRef = useRef(options.getSessionToken);
  const mergeRemoteEventsRef = useRef(mergeRemoteEvents);
  const authRef = useRef(options.auth);
  getSessionTokenRef.current = options.getSessionToken;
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
          return tokenForSyncAuth(current, () => getSessionTokenRef.current()).then((token) =>
            isCurrentSession() && engineRef.current === engine ? token : null,
          );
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
    getSessionToken: async () => null,
  });
  return props.children;
}

function ClerkSyncBridge(props: { readonly children: ReactNode }) {
  const router = useRouter();
  const { isLoaded, isSignedIn, sessionId, userId } = useAuth({
    treatPendingAsSignedOut: false,
  });
  const { state, switchLocalAccount } = useAppStore();
  const accountRequestRef = useRef<string | null>(null);
  const signedOut = useRef(false);
  const signedIn = Boolean(isSignedIn && userId);
  const sessionKey = signedIn
    ? `${userId ?? ""}\u0000${sessionId ?? ""}\u0000${state.deviceId}\u0000${state.ready}`
    : `unsigned-dev\u0000${sessionId ?? ""}\u0000${state.deviceId}\u0000${state.ready}`;
  const accountId = signedIn ? (userId ?? null) : null;
  // Switching local databases remounts the navigation stack. Resume the guide
  // after an interactive sign-in, without interrupting a restored session.
  useEffect(() => {
    if (!isLoaded) return;
    if (!isSignedIn) {
      signedOut.current = true;
      return;
    }
    if (!signedOut.current || !accountId || !state.ready || state.accountId !== accountId) return;
    signedOut.current = false;
    router.navigate("/(auth)/sign-in");
  }, [accountId, isLoaded, isSignedIn, router, state.accountId, state.ready]);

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

  if (!isLoaded || !accountId || !state.ready || state.accountId !== accountId)
    return props.children;
  return (
    <PersonalSyncBridge key={sessionKey} owner={accountId} sessionKey={sessionKey}>
      {props.children}
    </PersonalSyncBridge>
  );
}

/** Clerk selects the local account. Only its paired Worker can receive workspace data. */
function PersonalSyncBridge(props: { owner: string; sessionKey: string; children: ReactNode }) {
  const [session, setSession] = useState<ReturnType<typeof workspaceSession> | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const active = useRef(true);
  const owner = props.owner;

  useEffect(() => {
    let current = true;
    active.current = true;
    async function restore() {
      try {
        const key = await loadWorkspaceKey(owner);
        if (!current || !key) return;
        const restored = workspaceSession(key);
        await bindWorkspaceOrigin(owner, restored.origin);
        if (current) setSession(restored);
      } catch {
        if (current) setLoadFailed(true);
      } finally {
        if (current) setLoading(false);
      }
    }
    void restore();
    return () => {
      active.current = false;
      current = false;
    };
  }, [owner]);

  async function connect(address: string, setupCode: string) {
    if (session || loading || !active.current) throw new Error("Workspace unavailable");
    const key = await prepareWorkspace(owner, address, setupCode);
    await verifyWorkspace(key);
    if (!active.current) throw new Error("Account changed");
    await bindWorkspaceOrigin(owner, key.origin);
    if (!active.current) throw new Error("Account changed");
    await storeWorkspaceKey(owner, key);
    if (active.current) {
      setLoadFailed(false);
      setSession(workspaceSession(key));
    }
  }

  useSyncEngineConnection({
    sessionKey: props.sessionKey + (session?.origin ?? ""),
    enabled: !!session,
    auth: session ? { tokenMode: "personal", url: session.origin + "/rpc" } : null,
    getSessionToken: () => session?.getToken() ?? Promise.resolve(null),
  });
  return (
    <WorkspaceContext.Provider
      value={{ owner, origin: session?.origin ?? null, loading, loadFailed, connect }}
    >
      {props.children}
    </WorkspaceContext.Provider>
  );
}

/** Only unsigned local development uses a build-time testing Worker. */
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
