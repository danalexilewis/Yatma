import { contactsByEmail, projectMail, type ProjectMessage } from "@yatma/core";
import { Link } from "expo-router";
import { Platform, Text, View } from "react-native";
import { useAppStore } from "../../state/atoms";
import { useTheme } from "../../theme/theme";
import { contactHref } from "../contacts/shared";
import { Action } from "../today/TodayControls";
import { useGmail } from "./context";

export function GmailControls({
  settings = false,
  morning = false,
  projectMessages,
}: {
  settings?: boolean;
  morning?: boolean;
  projectMessages?: readonly ProjectMessage[];
}) {
  const gmail = useGmail();
  const { colors } = useTheme();
  const { state } = useAppStore();
  if (!gmail || (!gmail.mailbox && (morning || !gmail.configured))) return null;
  const { mailbox, busy, error, warning, run, rules, configured, time } = gmail;
  const checked = mailbox?.checkedAt
    ? new Date(mailbox.checkedAt).toLocaleString(undefined, {
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit",
      })
    : null;
  const saved = projectMessages ?? mailbox?.messages ?? [];
  const recent = mailbox ? saved.filter((message) => mailbox.added.includes(message.id)) : [];
  const updates =
    morning && recent.length
      ? [...state.folded.projects.values()].flatMap((project) => {
          const messages = projectMail(project, recent);
          return messages.length ? [{ project, messages }] : [];
        })
      : [];
  const byEmail = contactsByEmail(state.folded.contacts.values());
  const fromPeople = morning
    ? recent.filter(
        (message) =>
          byEmail.get(message.sender) &&
          !updates.some((update) => update.messages.includes(message)),
      )
    : [];
  return (
    <View style={{ gap: 6 }}>
      {morning ? (
        <Text role="heading" style={{ fontSize: 16, fontWeight: "600", color: colors.ink }}>
          Gmail
        </Text>
      ) : null}
      {mailbox ? (
        <>
          {!morning ? <Text style={{ color: colors.ink }}>{mailbox.email}</Text> : null}
          <Text accessibilityLiveRegion="polite" style={{ color: colors.muted, lineHeight: 21 }}>
            {busy
              ? "Checking Gmail…"
              : !rules
                ? "Add a contact email or a rule under Projects → Context to start checking mail."
                : checked
                  ? "Checked " +
                    checked +
                    " · " +
                    recent.length +
                    " new · " +
                    saved.length +
                    " saved"
                  : "No completed check yet."}
            {mailbox.omitted ? " Some results were omitted." : ""}
          </Text>
        </>
      ) : null}
      {projectMessages && recent.length > 0 ? (
        <Text role="status" accessibilityLiveRegion="polite" style={{ color: colors.ink }}>
          ✉️ {recent.length} new {recent.length === 1 ? "email update" : "email updates"}
        </Text>
      ) : null}
      {updates.slice(0, 3).map(({ project, messages }) => (
        <Link
          key={project.id}
          href={{
            pathname: "/project/[id]/context",
            params: { id: project.id, email: messages[0]!.id },
          }}
          numberOfLines={2}
          style={{ color: colors.pine, lineHeight: 22, paddingVertical: 6 }}
        >
          ✉️ {messages.length} new {messages.length === 1 ? "update" : "updates"} on{" "}
          {project.title} · {messages[0]!.title}
        </Link>
      ))}
      {fromPeople.slice(0, 3).map((message) => {
        const person = byEmail.get(message.sender)!;
        return (
          <Link
            key={message.id}
            href={contactHref(person.id)}
            numberOfLines={2}
            style={{ color: colors.pine, lineHeight: 22, paddingVertical: 6 }}
          >
            {person.name} · {message.title}
          </Link>
        );
      })}
      {!morning && (settings || !mailbox) && (
        <Text style={{ color: colors.muted, lineHeight: 21 }}>
          {configured
            ? "Gmail grants read access to your mailbox. Yatma checks contact addresses and active project rules each morning from " +
              time +
              ". Up to 200 matching excerpts stay on this device. Disconnect to clear them." +
              (Platform.OS === "web"
                ? " Keep this tab open or return to check. Google may ask you to sign in again."
                : " If your phone delays a check, Yatma catches up when opened.")
            : "You can disconnect this saved mailbox. Checking for new mail is unavailable."}
        </Text>
      )}
      {!!error && (
        <Text accessibilityRole="alert" style={{ color: colors.danger }}>
          {error}
        </Text>
      )}
      {!!warning && <Text style={{ color: colors.muted }}>{warning}</Text>}
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center" }}>
        {configured && (gmail.needsSignIn || !!error) ? (
          <Action
            label="Sign in with Google"
            selected
            disabled={busy}
            onPress={() => void run("connect")}
          />
        ) : null}
        {configured && mailbox && !!rules && !gmail.needsSignIn ? (
          <Action label="Check Gmail now" disabled={busy} onPress={() => void run("refresh")} />
        ) : null}
        {mailbox && settings ? (
          <Action label="Disconnect Gmail" disabled={busy} onPress={() => void run("disconnect")} />
        ) : null}
        {!settings && !morning && mailbox ? (
          <Link href="/settings?section=gmail" style={{ color: colors.pine, padding: 12 }}>
            Manage Gmail
          </Link>
        ) : null}
        {morning ? (
          <Link href="/projects" style={{ color: colors.pine, padding: 12 }}>
            View projects
          </Link>
        ) : null}
      </View>
    </View>
  );
}
