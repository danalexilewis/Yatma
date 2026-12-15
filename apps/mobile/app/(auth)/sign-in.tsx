import { useSignIn, useSignUp } from "@clerk/expo";
import { useSignInWithApple } from "@clerk/expo/apple";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Platform, Pressable, StyleSheet, Text, TextInput, View } from "react-native";

import { CloudflareNote, CloudSetupGuide } from "../../src/features/auth/CloudSetupGuide";
import { usePersonalCloud } from "../../src/features/auth/workspaceContext";
import { resolveClerkPublishableKey } from "../../src/features/auth/cloudConfig";
import { useTheme } from "../../src/theme/theme";
import { IconButton, Screen } from "../../src/ui";
import { radius, stroke } from "../../src/ui/geometry";

/** Explain the destination before asking for credentials. */
export default function SignInScreen() {
  const router = useRouter();
  const { colors, type } = useTheme();
  const cloud = usePersonalCloud();
  const hasClerk = Boolean(resolveClerkPublishableKey());

  function close() {
    if (router.canGoBack()) router.back();
    else router.replace("/(tabs)");
  }

  return (
    <Screen scroll edges={["top", "bottom"]} contentStyle={styles.centerPad}>
      <View style={styles.content}>
        <View style={styles.heading}>
          <Text
            role="heading"
            aria-level={1}
            style={[styles.title, { color: colors.ink, fontSize: type.title }]}
          >
            {hasClerk && !cloud ? "Sign in to Yatma" : "Set up cloud storage"}
          </Text>
          <IconButton
            name="close-outline"
            accessibilityLabel="Close cloud setup"
            onPress={close}
            style={{ minHeight: 48, minWidth: 48 }}
          />
        </View>
        {cloud ? (
          <CloudSetupGuide key={cloud.owner} cloud={cloud} />
        ) : (
          <>
            <Text style={[styles.body, { color: colors.ink }]}>
              Clerk handles your Yatma sign-in. Yatma doesn’t host your tasks, conversations or
              files. Tasks created while signed out stay separate on this device.
            </Text>
            <Text style={[styles.body, { color: colors.muted }]}>
              After signing in, connect your own Cloudflare storage and add your OpenRouter key.
              Your agent runs in your account and can keep working when your phone goes offline.
            </Text>
            {hasClerk ? (
              <ClerkSignIn />
            ) : (
              <Text style={{ color: colors.muted }}>
                Sign-in isn’t available in this build. You can still use tasks and focus mode
                locally.
              </Text>
            )}
            <CloudflareNote />
          </>
        )}
        <Pressable accessibilityRole="button" onPress={close} style={styles.offline}>
          <Text
            style={{
              color: colors.pine,
              fontSize: type.row,
              fontWeight: "600",
              textAlign: "center",
            }}
          >
            Back to Yatma
          </Text>
        </Pressable>
      </View>
    </Screen>
  );
}

function ClerkSignIn() {
  const theme = useTheme();
  const { startAppleAuthenticationFlow } = useSignInWithApple();
  const { signIn } = useSignIn();
  const { signUp } = useSignUp();
  const [creating, setCreating] = useState(false);
  const [failure, setFailure] = useState("");
  const [busy, setBusy] = useState(false);
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [pendingVerification, setPendingVerification] = useState(false);

  async function run(action: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setFailure("");
    try {
      await action();
    } catch (error) {
      setFailure(error instanceof Error ? error.message : "Sign-in failed. Try again.");
    } finally {
      setBusy(false);
    }
  }

  async function onApple() {
    const { createdSessionId, setActive } = await startAppleAuthenticationFlow();
    if (createdSessionId && setActive) await setActive({ session: createdSessionId });
  }

  async function onEmailStart() {
    const created = creating
      ? await signUp.create({ emailAddress: email.trim() })
      : await signIn.create({ identifier: email.trim() });
    if (created.error) throw new Error(created.error.message);
    const sent = creating
      ? await signUp.verifications.sendEmailCode()
      : await signIn.emailCode.sendCode();
    if (sent.error) throw new Error(sent.error.message);
    setPendingVerification(true);
  }

  async function onEmailVerify() {
    const input = { code: code.trim() };
    const verified = creating
      ? await signUp.verifications.verifyEmailCode(input)
      : await signIn.emailCode.verifyCode(input);
    if (verified.error) throw new Error(verified.error.message);
    const finalized = creating ? await signUp.finalize() : await signIn.finalize();
    if (finalized.error) throw new Error(finalized.error.message);
  }

  return (
    <>
      {failure && (
        <Text accessibilityRole="alert" style={{ color: theme.colors.danger }}>
          {failure}
        </Text>
      )}
      {Platform.OS === "web" && <View nativeID="clerk-captcha" />}
      {Platform.OS === "ios" && !pendingVerification && (
        <Pressable
          accessibilityRole="button"
          disabled={busy}
          onPress={() => void run(onApple)}
          style={[styles.primary, { backgroundColor: "#000" }]}
        >
          <Text style={{ color: "#fff", fontWeight: "600", textAlign: "center" }}>
            Sign in with Apple
          </Text>
        </Pressable>
      )}

      <Text
        style={{
          color: theme.colors.muted,
          fontSize: theme.type.meta,
          fontWeight: "600",
          marginTop: 8,
          marginBottom: 8,
        }}
      >
        Email address
      </Text>
      <TextInput
        accessibilityLabel="Email address"
        editable={!busy && !pendingVerification}
        value={email}
        onChangeText={setEmail}
        autoCapitalize="none"
        keyboardType="email-address"
        placeholder="you@example.com"
        placeholderTextColor={theme.colors.muted}
        style={[
          styles.input,
          {
            color: theme.colors.ink,
            borderColor: theme.colors.line,
            backgroundColor: theme.colors.surface,
          },
        ]}
      />
      {pendingVerification ? (
        <>
          <Text style={{ color: theme.colors.muted, marginBottom: 8 }}>
            Enter the code sent to {email.trim()}.
          </Text>
          <TextInput
            accessibilityLabel="Verification code"
            value={code}
            onChangeText={setCode}
            keyboardType="number-pad"
            placeholder="123456"
            placeholderTextColor={theme.colors.muted}
            style={[
              styles.input,
              {
                color: theme.colors.ink,
                borderColor: theme.colors.line,
                backgroundColor: theme.colors.surface,
              },
            ]}
          />
          <Pressable
            accessibilityRole="button"
            disabled={busy}
            onPress={() => void run(onEmailVerify)}
            style={[styles.primary, { backgroundColor: theme.colors.pine }]}
          >
            <Text style={{ color: theme.colors.onPine, fontWeight: "600", textAlign: "center" }}>
              Verify code
            </Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            style={styles.offline}
            onPress={() => {
              setPendingVerification(false);
              setCode("");
            }}
          >
            <Text style={{ color: theme.colors.pine, textAlign: "center" }}>
              Change email or resend code
            </Text>
          </Pressable>
        </>
      ) : (
        <Pressable
          accessibilityRole="button"
          disabled={busy}
          onPress={() => void run(onEmailStart)}
          style={[styles.primary, { backgroundColor: theme.colors.pine }]}
        >
          <Text style={{ color: theme.colors.onPine, fontWeight: "600", textAlign: "center" }}>
            {creating ? "Create account with email" : "Send code"}
          </Text>
        </Pressable>
      )}
      {!pendingVerification && (
        <Pressable
          accessibilityRole="button"
          disabled={busy}
          style={styles.offline}
          onPress={() => {
            setCreating(!creating);
            setFailure("");
          }}
        >
          <Text style={{ color: theme.colors.pine, textAlign: "center" }}>
            {creating ? "Already have an account? Sign in" : "New to Yatma? Create an account"}
          </Text>
        </Pressable>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  centerPad: { justifyContent: "center", padding: 24 },
  content: { width: "100%", maxWidth: 520, alignSelf: "center", gap: 20 },
  heading: { flexDirection: "row", alignItems: "center", gap: 8 },
  title: { flex: 1, fontWeight: "700", letterSpacing: -0.8 },
  body: { fontSize: 16, lineHeight: 24 },
  primary: {
    borderRadius: radius.control,
    paddingVertical: 14,
    paddingHorizontal: 16,
    minHeight: 48,
    justifyContent: "center",
    marginBottom: 10,
  },
  input: {
    borderWidth: stroke.outline,
    borderRadius: radius.control,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 16,
    marginBottom: 10,
    minHeight: 48,
  },
  offline: {
    minHeight: 48,
    justifyContent: "center",
  },
});
