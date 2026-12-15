import { Platform } from "react-native";
import { gmailScope } from "./gmailMcp";

const iosClientId = process.env.EXPO_PUBLIC_GMAIL_IOS_CLIENT_ID?.trim();
export const gmailConfigured = Platform.OS === "android" || !!iosClientId;

/** Native sign-in can renew silently until Google asks for consent again. */
export function needsGmailSignIn(_id: string) {
  return false;
}

async function google() {
  if (!gmailConfigured) throw Error("Gmail sign-in needs an iOS OAuth client ID in this build.");
  const { GoogleSignin } = await import("@react-native-google-signin/google-signin");
  GoogleSignin.configure({ iosClientId, scopes: [gmailScope] });
  return GoogleSignin;
}

/** The platform SDK owns token storage and renewal. Never prompt from a scheduled check. */
export async function gmailGrant(interactive: boolean, _id: string, expectedEmail?: string) {
  const sdk = await google();
  if (interactive) await sdk.hasPlayServices({ showPlayServicesUpdateDialog: true });
  const response = interactive ? await sdk.signIn() : await sdk.signInSilently();
  if (response.type !== "success") throw Error("Sign in to Gmail to check project email.");
  const email = response.data.user.email.toLowerCase();
  if (expectedEmail && email !== expectedEmail)
    throw Error("Reconnect the same Gmail account or disconnect it first.");
  if (!response.data.scopes?.includes(gmailScope))
    throw Error("Allow read access to Gmail to check project email.");
  const { accessToken } = await sdk.getTokens();
  if (sdk.getCurrentUser()?.user.email.toLowerCase() !== email)
    throw Error("Google account changed. Reconnect Gmail.");
  return { email, token: accessToken };
}

export async function forgetGmail(email: string, _id: string) {
  const sdk = await google();
  if (sdk.getCurrentUser()?.user.email.toLowerCase() === email) await sdk.signOut();
}
