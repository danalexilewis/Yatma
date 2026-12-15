import {
  ContactId,
  generateShortId,
  senderAddress,
  type Contact,
  type ContactChange,
  type ProjectId,
} from "@yatma/core";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Text, View } from "react-native";
import { useFoldedState } from "../../state/atoms";
import { useTheme } from "../../theme/theme";
import { Action } from "../today/TodayControls";
import { ContactField, contactHref, styles, useContactWriter } from "./shared";

export function ContactEditor(props: {
  contact?: Contact;
  projectId?: ProjectId;
  sender?: string;
  close: () => void;
}) {
  const { colors } = useTheme();
  const router = useRouter();
  const { projects } = useFoldedState();
  const { busy, error, setError, save } = useContactWriter();
  const [original] = useState(props.contact);
  const [name, setName] = useState(original?.name ?? "");
  const [addresses, setAddresses] = useState(original?.emails.join(", ") ?? props.sender ?? "");
  const [selected, setSelected] = useState<readonly ProjectId[]>(
    original?.projectIds ?? (props.projectId ? [props.projectId] : []),
  );
  const [removing, setRemoving] = useState(false);
  const options = [...projects.values()].filter(
    (project) => !project.archivedAt || original?.projectIds.includes(project.id),
  );

  async function submit() {
    if (!name.trim()) return setError("Enter a name.");
    const emails: string[] = [];
    for (const part of addresses.split(",")) {
      if (!part.trim()) continue;
      const email = senderAddress(part);
      if (!email) return setError("Use an email address like sam@example.com.");
      if (!emails.includes(email)) emails.push(email);
    }
    if (emails.length > 10) return setError("Use up to 10 email addresses.");
    const id = original?.id ?? ContactId.make(generateShortId("ct_"));
    const changes: ContactChange[] = [
      { kind: original ? "edit" : "create", name: name.trim(), emails },
    ];
    for (const project of options) {
      const linked = selected.includes(project.id);
      if (linked !== !!original?.projectIds.includes(project.id))
        changes.push({ kind: "project", projectId: project.id, linked });
    }
    if (!(await save(id, changes, original))) return;
    if (original) props.close();
    else
      router.replace(
        contactHref(
          id,
          props.projectId && selected.includes(props.projectId) ? props.projectId : undefined,
        ),
      );
  }

  return (
    <View style={{ gap: 16 }}>
      <Text role="heading" style={{ color: colors.ink, fontSize: 24, fontWeight: "600" }}>
        {original ? "Edit contact" : "New contact"}
      </Text>
      <ContactField
        label="Name"
        value={name}
        onChangeText={setName}
        maxLength={200}
        editable={!busy}
        autoCapitalize="words"
      />
      <View style={{ gap: 8 }}>
        <ContactField
          label="Email addresses (optional)"
          value={addresses}
          onChangeText={setAddresses}
          editable={!busy}
          autoCorrect={false}
          keyboardType="email-address"
          autoCapitalize="none"
          placeholder="sam@example.com"
        />
        <Text style={{ color: colors.muted, lineHeight: 20 }}>
          Separate addresses with commas. When Gmail is connected, Yatma checks incoming mail from
          these exact addresses.
        </Text>
      </View>
      {!!options.length && (
        <View style={{ gap: 8 }}>
          <Text style={{ color: colors.ink, fontWeight: "500" }}>Projects (optional)</Text>
          <View style={styles.actions}>
            {options.map(({ id, title }) => {
              const linked = selected.includes(id);
              return (
                <Action
                  key={id}
                  label={title}
                  accessibilityLabel={"Project: " + title}
                  disabled={busy}
                  selected={linked}
                  onPress={() =>
                    setSelected(linked ? selected.filter((item) => item !== id) : [...selected, id])
                  }
                />
              );
            })}
          </View>
        </View>
      )}
      {!!error && (
        <Text role="alert" style={{ color: colors.danger }}>
          {error}
        </Text>
      )}
      {original && removing ? (
        <>
          <Text style={{ color: colors.danger }}>
            Remove {original.name} and all their notes and expectations across projects? Past
            changes stay in workspace history.
          </Text>
          <View style={styles.actions}>
            <Action label="Keep contact" disabled={busy} onPress={() => setRemoving(false)} />
            <Action
              label="Confirm removal"
              disabled={busy}
              onPress={async () => {
                if (await save(original.id, [{ kind: "remove" }], original))
                  router.dismissTo("/contacts");
              }}
            />
          </View>
        </>
      ) : (
        <View style={styles.actions}>
          <Action selected label="Save contact" disabled={busy} onPress={() => void submit()} />
          <Action label="Cancel" disabled={busy} onPress={props.close} />
          {original && (
            <Action label="Remove contact" disabled={busy} onPress={() => setRemoving(true)} />
          )}
        </View>
      )}
    </View>
  );
}
