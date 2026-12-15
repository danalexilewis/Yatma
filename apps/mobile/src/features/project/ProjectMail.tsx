import { emailRule, projectMail, type Project, type ProjectEmailRule } from "@yatma/core";
import { useState } from "react";
import { Text, TextInput, View } from "react-native";

import { useAppStore } from "../../state/atoms";
import { useTheme } from "../../theme/theme";
import { IconButton, SegmentedControl } from "../../ui";
import { radius, stroke } from "../../ui/geometry";
import { useGmail } from "../gmail/context";
import { MailList } from "../gmail/MailList";
import { GmailControls } from "../gmail/GmailControls";
import { Action } from "../today/TodayControls";

const kinds = [
  { key: "address", label: "Sender", example: "sam@example.com" },
  { key: "domain", label: "Domain", example: "example.com" },
  { key: "subject", label: "Subject", example: "Garden delivery" },
] as const;

/** Edit the project matchers without granting a model control over mailbox scope. */
export function ProjectMail({
  project,
  selectedEmail,
}: {
  project: Project;
  selectedEmail?: string;
}) {
  const { colors, space } = useTheme();
  const store = useAppStore();
  const gmail = useGmail();
  const [kind, setKind] = useState<ProjectEmailRule["kind"]>("address");
  const [input, setInput] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState(!project.emailRules?.length);
  const selected = kinds.find((item) => item.key === kind)!;
  const rules = project.emailRules ?? [];
  const mail = projectMail(project, gmail?.mailbox?.messages);
  const selectedMessage = mail.find((message) => message.id === selectedEmail);
  const orderedMail = selectedMessage
    ? [selectedMessage, ...mail.filter((message) => message.id !== selectedMessage.id)]
    : mail;

  async function change(remove?: ProjectEmailRule) {
    if (saving) return;
    setSaving(true);
    setError("");
    try {
      const rule = remove ?? emailRule(kind, input);
      if (!rule)
        throw Error("Enter a " + selected.label.toLowerCase() + " like " + selected.example + ".");
      await store.executeCurrentLocalCommands((state) => {
        const latest = state.projects.get(project.id);
        if (!latest || (latest.archivedAt && !remove))
          throw Error("This project is no longer active.");
        const current = latest.emailRules ?? [];
        const others = current.filter(
          (item) => item.kind !== rule.kind || item.value !== rule.value,
        );
        if (!remove && others.length !== current.length) throw Error("This rule already exists.");
        if (!remove && current.length >= 50) throw Error("You can add up to 50 rules per project.");
        return [
          {
            type: "project.update",
            input: { projectId: project.id, emailRules: remove ? others : [...current, rule] },
          },
        ];
      });
      if (!remove) setInput("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save email rules.");
    } finally {
      setSaving(false);
    }
  }
  return (
    <View style={{ gap: 12, marginBottom: 24 }}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        <Text role="heading" style={{ color: colors.ink, fontSize: 18, fontWeight: "600" }}>
          Project email
        </Text>
        {!!rules.length && (
          <Action
            label={editing ? "Done" : "Edit rules"}
            onPress={() => {
              setError("");
              setEditing(!editing);
            }}
          />
        )}
      </View>
      {editing || !rules.length ? (
        <>
          <Text style={{ color: colors.muted, lineHeight: 21 }}>
            {project.archivedAt
              ? "Unarchive this project to resume checks."
              : "Match any sender, exact sender domain or subject phrase. Rules are saved in the project file."}
          </Text>
          {!project.archivedAt && (
            <>
              <View style={{ marginHorizontal: -space.screenX }}>
                <SegmentedControl
                  segments={kinds}
                  value={kind}
                  onChange={(value) => {
                    setKind(value as ProjectEmailRule["kind"]);
                    setInput("");
                    setError("");
                  }}
                />
              </View>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <TextInput
                  accessibilityLabel={selected.label + " rule"}
                  placeholder={selected.example}
                  placeholderTextColor={colors.muted}
                  value={input}
                  onChangeText={setInput}
                  editable={!saving}
                  keyboardType={kind === "address" ? "email-address" : "default"}
                  autoCapitalize="none"
                  autoCorrect={false}
                  onSubmitEditing={() => void change()}
                  style={{
                    flex: 1,
                    minWidth: 0,
                    minHeight: 48,
                    borderColor: colors.inputBorder,
                    borderWidth: stroke.outline,
                    borderRadius: radius.control,
                    padding: 12,
                    color: colors.ink,
                  }}
                />
                <Action label="Add rule" selected disabled={saving} onPress={() => void change()} />
              </View>
            </>
          )}
          {rules.map((rule) => (
            <View
              key={rule.kind + ":" + rule.value}
              style={{ flexDirection: "row", gap: 8, alignItems: "center" }}
            >
              <Text style={{ color: colors.muted, fontSize: 13 }}>
                {kinds.find((entry) => entry.key === rule.kind)?.label}
              </Text>
              <Text style={{ color: colors.ink, flex: 1 }}>{rule.value}</Text>
              <IconButton
                name="close-outline"
                accessibilityLabel={"Remove rule " + rule.value}
                disabled={saving}
                onPress={() => void change(rule)}
              />
            </View>
          ))}
        </>
      ) : (
        <Text style={{ color: colors.muted }}>
          {rules.length} {rules.length === 1 ? "rule" : "rules"} ·{" "}
          {project.archivedAt ? "Checks paused" : "The five newest excerpts appear in context."}
        </Text>
      )}
      {!!error && (
        <Text accessibilityRole="alert" style={{ color: colors.danger }}>
          {error}
        </Text>
      )}
      {!project.archivedAt && <GmailControls projectMessages={mail} />}
      {!project.archivedAt &&
      !!rules.length &&
      gmail?.mailbox?.checkedAt &&
      !mail.length &&
      !gmail.busy ? (
        <Text style={{ color: colors.muted }}>No matching email yet.</Text>
      ) : null}
      <MailList messages={orderedMail} projectId={project.id} />
    </View>
  );
}
