import { textField } from "../../ui/inputStyle";
import { DescriptionInput } from "../../ui/DescriptionInput";
import {
  CREATE_SKILL_DESCRIPTION,
  CREATE_SKILL_NAME,
  SKILL_BODY_MAX,
  SKILL_DESCRIPTION_MAX,
  SKILL_NAME_MAX,
  SkillId,
  SkillName,
  generateShortId,
  sortedSkills,
  type Skill,
} from "@yatma/core";
import { Schema } from "effect";
import { useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";

import { focus } from "../../ui/focus";
import { useAppStore } from "../../state/atoms";
import { useTheme } from "../../theme/theme";
import { stroke } from "../../ui/geometry";

type Draft = {
  readonly skillId: string | null;
  readonly name: string;
  readonly description: string;
  readonly body: string;
};

function emptyDraft(): Draft {
  return { skillId: null, name: "", description: "", body: "" };
}

function draftFromSkill(skill: Skill): Draft {
  return {
    skillId: skill.id,
    name: skill.name,
    description: skill.description,
    body: skill.body,
  };
}

/** Saved skills plus the built-in create-skill row. */
export function SkillsSettingsPanel() {
  const theme = useTheme();
  const { state, executeLocalCommands } = useAppStore();
  const skills = sortedSkills(state.folded.skills);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function saveDraft() {
    if (!draft) return;
    const name = draft.name.trim();
    const description = draft.description.trim();
    const body = draft.body.trim();
    if (!name || !description || !body) {
      setError("Name, description, and body are required.");
      return;
    }
    if (!Schema.is(SkillName)(name)) {
      setError(
        "Use lowercase letters, numbers and internal hyphens. The name create-skill is reserved.",
      );
      return;
    }
    if (skills.some((skill) => skill.name === name && skill.id !== draft.skillId)) {
      setError("That skill name is already in use.");
      return;
    }
    setError(null);
    setBusy(true);
    try {
      await executeLocalCommands([
        {
          type: "skill.save",
          skillId: draft.skillId
            ? SkillId.make(draft.skillId)
            : SkillId.make(generateShortId("sk_")),
          input: { name, description, body },
        },
      ]);
      setDraft(null);
    } catch {
      setError("Could not save skill. Check the fields and try again.");
    } finally {
      setBusy(false);
    }
  }

  async function removeSkill(skill: Skill) {
    setError(null);
    setBusy(true);
    try {
      await executeLocalCommands([{ type: "skill.remove", skillId: skill.id }]);
      if (draft?.skillId === skill.id) setDraft(null);
    } catch {
      setError("Could not remove skill. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <View>
      <Text style={{ color: theme.colors.muted, fontSize: theme.type.meta, marginBottom: 10 }}>
        Skills are short instructions Yatma follows. Type /create-skill in chat, or add one here.
      </Text>
      <View style={[styles.row, { borderBottomColor: theme.colors.line }]}>
        <Text style={{ color: theme.colors.ink, fontSize: theme.type.row, fontWeight: "600" }}>
          {CREATE_SKILL_NAME}
        </Text>
        <Text style={{ color: theme.colors.muted, fontSize: theme.type.meta, marginTop: 4 }}>
          {CREATE_SKILL_DESCRIPTION}
        </Text>
      </View>
      {skills.length === 0 && !draft ? (
        <Text style={{ color: theme.colors.muted, fontSize: theme.type.meta, marginTop: 12 }}>
          Type /create-skill in chat to add one.
        </Text>
      ) : null}
      {error && (
        <Text accessibilityRole="alert" style={{ color: theme.colors.danger }}>
          {error}
        </Text>
      )}
      {skills.map((skill) => {
        const open = draft?.skillId === skill.id;
        return (
          <View key={skill.id} style={[styles.row, { borderBottomColor: theme.colors.line }]}>
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                setError(null);
                setDraft(open ? null : draftFromSkill(skill));
              }}
              style={{ minHeight: 36, justifyContent: "center" }}
            >
              <Text
                {...focus.label}
                style={{ color: theme.colors.ink, fontSize: theme.type.row, fontWeight: "600" }}
              >
                {skill.name}
              </Text>
              <Text style={{ color: theme.colors.muted, fontSize: theme.type.meta, marginTop: 4 }}>
                {skill.description}
              </Text>
            </Pressable>
            {open ? (
              <SkillEditor
                draft={draft}
                busy={busy}
                onChange={setDraft}
                onSave={() => void saveDraft()}
                onDelete={() => void removeSkill(skill)}
              />
            ) : null}
          </View>
        );
      })}
      {draft && draft.skillId === null ? (
        <SkillEditor
          draft={draft}
          busy={busy}
          onChange={setDraft}
          onSave={() => void saveDraft()}
          onDelete={() => {
            setError(null);
            setDraft(null);
          }}
          deleteLabel="Cancel"
        />
      ) : (
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            setError(null);
            setDraft(emptyDraft());
          }}
          style={{ minHeight: 36, justifyContent: "center", marginTop: 8 }}
        >
          <Text
            {...focus.label}
            style={{ color: theme.colors.pine, fontSize: theme.type.meta, fontWeight: "600" }}
          >
            New skill
          </Text>
        </Pressable>
      )}
    </View>
  );
}

function SkillEditor(props: {
  readonly draft: Draft;
  readonly busy: boolean;
  readonly onChange: (draft: Draft) => void;
  readonly onSave: () => void;
  readonly onDelete: () => void;
  readonly deleteLabel?: string;
}) {
  const theme = useTheme();
  const { draft } = props;
  return (
    <View style={{ marginTop: 12, gap: 8 }}>
      <CountedField
        label="Name"
        value={draft.name}
        max={SKILL_NAME_MAX}
        onChangeText={(name) => props.onChange({ ...draft, name })}
        placeholder="evenings"
        autoCapitalize="none"
      />
      <CountedField
        description
        label="Description"
        value={draft.description}
        max={SKILL_DESCRIPTION_MAX}
        onChangeText={(description) => props.onChange({ ...draft, description })}
        placeholder="What it does and when to use it"
      />
      <CountedField
        label="Body"
        value={draft.body}
        max={SKILL_BODY_MAX}
        onChangeText={(body) => props.onChange({ ...draft, body })}
        placeholder="Short instruction"
        multiline
      />
      <View style={styles.actions}>
        <Pressable
          accessibilityRole="button"
          disabled={props.busy}
          onPress={props.onSave}
          style={{ minHeight: 36, justifyContent: "center" }}
        >
          <Text style={{ color: theme.colors.pine, fontWeight: "600" }}>
            {props.busy ? "Saving…" : "Save"}
          </Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          disabled={props.busy}
          onPress={props.onDelete}
          style={{ minHeight: 36, justifyContent: "center" }}
        >
          <Text style={{ color: theme.colors.danger, fontWeight: "600" }}>
            {props.deleteLabel ?? "Delete"}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

function CountedField(props: {
  readonly label: string;
  readonly value: string;
  readonly max: number;
  readonly onChangeText: (value: string) => void;
  readonly placeholder: string;
  readonly description?: boolean;
  readonly multiline?: boolean;
  readonly autoCapitalize?: "none" | "sentences";
}) {
  const theme = useTheme();
  const Input = props.description ? DescriptionInput : TextInput;
  return (
    <View>
      <View style={styles.counterRow}>
        <Text style={{ color: theme.colors.muted, fontSize: theme.type.meta }}>{props.label}</Text>
        <Text
          testID={`${props.label}-count`}
          style={{ color: theme.colors.muted, fontSize: theme.type.meta }}
        >
          {props.value.length}/{props.max}
        </Text>
      </View>
      <Input
        accessibilityLabel={props.label}
        value={props.value}
        onChangeText={props.onChangeText}
        maxLength={props.max}
        placeholder={props.placeholder}
        placeholderTextColor={theme.colors.muted}
        multiline={props.multiline}
        autoCapitalize={props.autoCapitalize ?? "sentences"}
        autoCorrect={false}
        style={{
          ...textField(theme.colors),
          fontSize: theme.type.row,
          minHeight: props.multiline ? 88 : 44,
          textAlignVertical: props.multiline ? "top" : "center",
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    paddingVertical: 10,
    borderBottomWidth: stroke.divider,
  },
  counterRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 4,
  },
  actions: {
    flexDirection: "row",
    gap: 16,
  },
});
