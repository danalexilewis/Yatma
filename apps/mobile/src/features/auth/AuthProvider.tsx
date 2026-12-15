import { ClerkProvider, useAuth } from "@clerk/expo";
import { tokenCache } from "@clerk/expo/token-cache";
import { useRouter } from "expo-router";
import { type ReactNode, useEffect, useRef } from "react";

import { useAppStore } from "../../state/atoms";
import { resolveClerkPublishableKey } from "./cloudConfig";

function ClerkLocalAccount(props: { readonly children: ReactNode }) {
  const router = useRouter();
  const { isLoaded, isSignedIn, userId } = useAuth({
    treatPendingAsSignedOut: false,
  });
  const { state, switchLocalAccount } = useAppStore();
  const accountRequestRef = useRef<string | null>(null);
  const signedOut = useRef(false);
  const signedIn = Boolean(isSignedIn && userId);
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

  return props.children;
}

/** Clerk selects an isolated local account. */
export function AuthProvider(props: { readonly children: ReactNode }) {
  const publishableKey = resolveClerkPublishableKey();

  if (!publishableKey) return props.children;

  return (
    <ClerkProvider publishableKey={publishableKey} tokenCache={tokenCache}>
      <ClerkLocalAccount>{props.children}</ClerkLocalAccount>
    </ClerkProvider>
  );
}
