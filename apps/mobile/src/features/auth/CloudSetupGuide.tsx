import { Ionicons } from "@expo/vector-icons";
import { Link } from "expo-router";
import { useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";

import { useTheme } from "../../theme/theme";
import { writeClipboard } from "../../ui/clipboard";
import { radius, stroke } from "../../ui/geometry";
import { generateSetupCode } from "./personalWorkspace";
import { ModelSettingsPanel } from "../settings/ModelSettingsPanel";
import type { PersonalCloud } from "./workspaceContext";

/** Sign-in is hosted. The separate Worker and its storage belong to the user. */
export function CloudflareNote() {
  const { colors } = useTheme();
  return (
    <View style={[styles.note, { backgroundColor: colors.wash }]}>
      <Ionicons name="shield-checkmark-outline" color={colors.pine} size={24} />
      <Text style={{ flex: 1, color: colors.muted, lineHeight: 21 }}>
        Cloudflare encrypts synced tasks and conversations in transit and at rest.{" "}
        <Text style={{ color: colors.ink, fontWeight: "600" }}>
          Thank you, Cloudflare, for the generous free tier.
        </Text>{" "}
        Storage beyond the allowance and AI usage may incur charges.
      </Text>
    </View>
  );
}

/** The publisher supplies a public, standalone template, never an account or API token. */
export function CloudSetupGuide({ cloud }: { cloud: PersonalCloud }) {
  const { colors } = useTheme();
  const [existing, setExisting] = useState(false);
  const [code, setCode] = useState("");
  const [address, setAddress] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const template = process.env.EXPO_PUBLIC_WORKER_TEMPLATE_URL?.trim();

  async function copySetup() {
    setBusy(true);
    setError("");
    try {
      const secret = code || (await generateSetupCode(cloud.owner));
      setCode(secret);
      await writeClipboard(secret);
      setCopied(true);
    } catch {
      setError("Couldn’t copy the setup code. Allow clipboard access and try again.");
    } finally {
      setBusy(false);
    }
  }

  async function connect() {
    setBusy(true);
    setError("");
    try {
      await cloud.connect(address, code);
      setCode("");
    } catch {
      setError(
        "Couldn’t verify your workspace. Check the workers.dev address and original setup code, then retry with the same Yatma account.",
      );
    } finally {
      setBusy(false);
    }
  }

  if (cloud.loading) return <Text style={{ color: colors.muted }}>Checking this device…</Text>;
  if (cloud.origin)
    return (
      <View style={{ gap: 12 }}>
        <Text style={[styles.heading, { color: colors.ink }]}>Your storage is linked</Text>
        <Text selectable style={{ color: colors.muted }}>
          {cloud.origin}
        </Text>
        <Text style={[styles.body, { color: colors.ink }]}>
          Add your OpenRouter key to start using your agent. You can change it later in Settings →
          AI chat.
        </Text>
        <Link
          href="https://openrouter.ai/settings/keys"
          target="_blank"
          rel="noopener noreferrer"
          style={[styles.link, { color: colors.pine }]}
        >
          Get an OpenRouter key ↗
        </Link>
        <ModelSettingsPanel />
      </View>
    );
  const field = [styles.field, { color: colors.ink, borderColor: colors.muted }];
  return (
    <View style={{ gap: 16 }}>
      <Text style={[styles.body, { color: colors.ink }]}>
        Your Cloudflare account stores your tasks, chats and files and runs your agent.
        {!existing && template
          ? " You’ll need a GitHub or GitLab account to deploy it and an OpenRouter key for AI."
          : ""}
      </Text>
      <CloudflareNote />
      {cloud.loadFailed && (
        <Text accessibilityRole="alert" style={{ color: colors.danger }}>
          Couldn’t open the saved connection. Use your original setup code to reconnect.
        </Text>
      )}
      <Pressable
        accessibilityRole="button"
        disabled={busy}
        style={styles.action}
        onPress={() => {
          setExisting(!existing);
          setCode("");
          setCopied(false);
          setError("");
        }}
      >
        <Text style={{ color: colors.pine, fontWeight: "600" }}>
          {existing ? "Set up a new workspace" : "Already set up? Connect another device"}
        </Text>
      </Pressable>
      {!existing && (
        <>
          {template ? (
            <>
              <Text accessibilityRole="header" style={[styles.heading, { color: colors.ink }]}>
                1. Prepare your Cloudflare account
              </Text>
              <Text style={[styles.body, { color: colors.muted }]}>
                Sign in or create an account and enable R2 for private uploads. Cloudflare may ask
                for billing details.
              </Text>
              <Link
                href="https://dash.cloudflare.com/?to=/:account/r2/overview"
                target="_blank"
                rel="noopener noreferrer"
                style={[styles.link, { color: colors.pine }]}
              >
                Open Cloudflare R2 ↗
              </Link>
              <Text accessibilityRole="header" style={[styles.heading, { color: colors.ink }]}>
                2. Create your private workspace
              </Text>
              <Text style={[styles.body, { color: colors.muted }]}>
                Copy the setup code and save it in a password manager. Anyone with this code can
                access your workspace. You’ll also need it for other devices.
              </Text>
              <Pressable
                accessibilityRole="button"
                disabled={busy}
                style={[styles.button, { backgroundColor: colors.pine }]}
                onPress={copySetup}
              >
                <Text style={{ color: colors.onPine, fontWeight: "600" }}>
                  {copied ? "Copy the same code again" : "Copy private setup code"}
                </Text>
              </Pressable>
              {copied && (
                <>
                  <Text style={[styles.body, { color: colors.muted }]}>
                    In Cloudflare, connect GitHub or GitLab. Paste the code into the YATMA_SETUP
                    secret, choose Deploy, then return here with the Worker URL.
                  </Text>
                  <Link
                    href={`https://deploy.workers.cloudflare.com/?url=${encodeURIComponent(template)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={[styles.link, { color: colors.pine }]}
                  >
                    Deploy to Cloudflare ↗
                  </Link>
                </>
              )}
            </>
          ) : (
            <Text style={[styles.body, { color: colors.muted }]}>
              New deployments aren’t available in this build. You can still link an existing
              workspace or keep working locally.
            </Text>
          )}
        </>
      )}
      {(existing || copied) && (
        <>
          <Text accessibilityRole="header" style={[styles.heading, { color: colors.ink }]}>
            {existing ? "Connect this device" : "3. Connect your Worker"}
          </Text>
          {existing && (
            <>
              <Text style={{ color: colors.ink }}>Private setup code</Text>
              <TextInput
                accessibilityLabel="Private setup code"
                value={code}
                onChangeText={setCode}
                autoCapitalize="none"
                autoCorrect={false}
                secureTextEntry
                autoComplete="off"
                editable={!busy}
                style={field}
              />
            </>
          )}
          <Text style={{ color: colors.ink }}>Worker URL</Text>
          <TextInput
            accessibilityLabel="Worker URL"
            value={address}
            onChangeText={setAddress}
            placeholder="https://yatma.your-name.workers.dev"
            placeholderTextColor={colors.muted}
            keyboardType="url"
            autoCapitalize="none"
            autoCorrect={false}
            editable={!busy}
            style={field}
          />
          <Text style={[styles.body, { color: colors.muted }]}>
            Connecting starts sync for this signed-in workspace. Enter only the URL from your own
            Cloudflare dashboard.
          </Text>
          <Pressable
            accessibilityRole="button"
            disabled={busy}
            onPress={connect}
            style={[styles.button, { backgroundColor: colors.pine }]}
          >
            <Text style={{ color: colors.onPine, fontWeight: "600" }}>
              {busy ? "Checking workspace…" : "Verify and connect"}
            </Text>
          </Pressable>
        </>
      )}
      {error && (
        <Text accessibilityRole="alert" style={{ color: colors.danger }}>
          {error}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  note: { flexDirection: "row", gap: 12, padding: 16, borderRadius: radius.card },
  body: { fontSize: 16, lineHeight: 23 },
  heading: { fontWeight: "600", fontSize: 18 },
  action: { minHeight: 48, justifyContent: "center" },
  button: {
    minHeight: 48,
    alignItems: "center",
    justifyContent: "center",
    padding: 12,
    borderRadius: radius.control,
  },
  link: { fontWeight: "600", paddingVertical: 14, lineHeight: 20 },
  field: {
    borderWidth: stroke.outline,
    borderRadius: radius.control,
    padding: 12,
    fontSize: 16,
    minHeight: 48,
  },
});
