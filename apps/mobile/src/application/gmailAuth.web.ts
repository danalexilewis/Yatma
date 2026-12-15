import { gmailScope } from "./gmailMcp";

const clientId = process.env.EXPO_PUBLIC_GMAIL_WEB_CLIENT_ID?.trim();
export const gmailConfigured = Boolean(clientId);
type GoogleOAuth = {
  initTokenClient(config: {
    client_id: string;
    scope: string;
    include_granted_scopes: boolean;
    login_hint?: string;
    callback: (response: { access_token?: string; scope?: string; expires_in?: number }) => void;
    error_callback: () => void;
  }): { requestAccessToken(): void };
};

function oauth() {
  return (window as Window & { google?: { accounts?: { oauth2?: GoogleOAuth } } }).google?.accounts
    ?.oauth2;
}

let session: { id: string; email: string; token: string; expires: number } | undefined;

/** Browsers require a fresh user gesture when the in-memory grant expires. */
export function needsGmailSignIn(id: string) {
  return session?.id !== id || session.expires <= Date.now();
}

/** Browser access is short-lived and stays in memory. Only a user action can open consent. */
export async function gmailGrant(interactive: boolean, id: string, expectedEmail?: string) {
  if (!clientId) throw Error("Gmail sign-in needs a web OAuth client ID in this build.");
  if (!interactive) {
    if (session?.id === id && session.email === expectedEmail && session.expires > Date.now())
      return session;
    throw Error("Sign in to Gmail again to refresh project email.");
  }
  if (!oauth())
    await new Promise<void>((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "https://accounts.google.com/gsi/client";
      script.onload = () => resolve();
      script.onerror = () => reject(Error("Could not load Google sign-in."));
      document.head.appendChild(script);
    });
  const google = oauth();
  if (!google) throw Error("Google sign-in is unavailable.");
  const grant = await new Promise<{ token: string; expires: number }>((resolve, reject) => {
    function failed() {
      reject(Error("Gmail sign-in cancelled or read access was not granted."));
    }
    google
      .initTokenClient({
        client_id: clientId,
        scope: gmailScope + " https://www.googleapis.com/auth/userinfo.email",
        include_granted_scopes: false,
        login_hint: expectedEmail,
        error_callback: failed,
        callback(value) {
          if (!value.access_token || !value.scope?.split(" ").includes(gmailScope)) return failed();
          resolve({
            token: value.access_token,
            expires: Date.now() + Number(value.expires_in ?? 3600) * 1000,
          });
        },
      })
      .requestAccessToken();
  });
  const profile = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
    headers: { Authorization: "Bearer " + grant.token },
    redirect: "error",
  });
  const info = profile.ok ? await profile.json() : null;
  if (info?.email_verified !== true || typeof info.email !== "string")
    throw Error("Could not verify your Google account.");
  const email = info.email.toLowerCase();
  if (expectedEmail && email !== expectedEmail)
    throw Error("Reconnect the same Gmail account or disconnect it first.");
  session = { ...grant, email, id };
  return session;
}

export async function forgetGmail(email: string, id: string) {
  if (session?.id === id && session.email === email) session = undefined;
}
