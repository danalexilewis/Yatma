import {
  contactsByEmail,
  projectMail,
  type Contact,
  type ContactId,
  type ProjectId,
} from "@yatma/core";
import { Link, useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { Text, View } from "react-native";
import { useFoldedState } from "../../state/atoms";
import { useTheme } from "../../theme/theme";
import { EmptyState, Screen, ScreenHeader } from "../../ui";
import { useGmail } from "../gmail/context";
import { MailList } from "../gmail/MailList";
import { Action } from "../today/TodayControls";
import { ContactEditor } from "./ContactEditor";
import { ContactEntries, EntryEditor, type EntryDraft } from "./ContactEntries";
import { styles, useContactWriter } from "./shared";

export function ContactScreen() {
  const { id, projectId, messageId } = useLocalSearchParams<{
    id: string;
    projectId?: ProjectId;
    messageId?: string;
  }>();
  const { contacts, projects } = useFoldedState();
  const { space } = useTheme();
  const router = useRouter();
  const gmail = useGmail();
  const contact = contacts.get(id as ContactId);
  const project = projectId ? projects.get(projectId) : undefined;
  const sender = gmail?.mailbox?.messages.find((message) => message.id === messageId)?.sender;
  function back() {
    if (router.canGoBack()) router.back();
    else router.replace("/contacts");
  }
  return (
    <Screen
      edges={["bottom"]}
      scroll
      contentStyle={[styles.body, { paddingHorizontal: space.screenX }]}
    >
      {id === "new" ? (
        <ContactEditor
          projectId={project?.archivedAt ? undefined : project?.id}
          sender={sender}
          close={back}
        />
      ) : contact ? (
        <Profile key={contact.id} contact={contact} initialProject={project?.id} />
      ) : (
        <EmptyState
          message="Contact not found."
          actionLabel="View contacts"
          onAction={() => router.replace("/contacts")}
        />
      )}
    </Screen>
  );
}

function Profile({ contact, initialProject }: { contact: Contact; initialProject?: ProjectId }) {
  const { contacts, projects } = useFoldedState();
  const { colors, space } = useTheme();
  const gmail = useGmail();
  const [editing, setEditing] = useState<"profile" | EntryDraft | null>(null);
  const [selected, setSelected] = useState(initialProject);
  const { busy, save, error } = useContactWriter();
  if (editing === "profile")
    return <ContactEditor contact={contact} close={() => setEditing(null)} />;
  if (editing)
    return (
      <>
        <Text role="heading" style={{ color: colors.ink, fontSize: 24, fontWeight: "600" }}>
          {contact.name}
        </Text>
        <EntryEditor
          {...editing}
          contact={contact}
          projectId={selected}
          close={(savedProject) => {
            if (selected && savedProject !== undefined) setSelected(savedProject ?? undefined);
            setEditing(null);
          }}
        />
      </>
    );
  const project = selected ? projects.get(selected) : undefined;
  const unlinked = project && !contact.projectIds.includes(project.id);
  const scopes = unlinked ? [project.id, ...contact.projectIds] : contact.projectIds;
  const byEmail = contactsByEmail(contacts.values());
  const messages = gmail?.mailbox?.messages ?? [];
  const mail = (project ? projectMail(project, messages) : messages).filter(
    (message) => byEmail.get(message.sender)?.id === contact.id,
  );

  return (
    <>
      <View style={{ marginHorizontal: -space.screenX }}>
        <ScreenHeader
          title={contact.name}
          subtitle={contact.emails.join("\n")}
          trailing={<Action label="Edit contact" onPress={() => setEditing("profile")} />}
        />
      </View>
      {!!scopes.length && (
        <View style={styles.actions}>
          <Action label="All" selected={!project} onPress={() => setSelected(undefined)} />
          {scopes.map((id) => (
            <Action
              key={id}
              label={projects.get(id)?.title ?? "Unknown project"}
              selected={id === project?.id}
              onPress={() => setSelected(id)}
            />
          ))}
        </View>
      )}
      {unlinked ? (
        <View style={{ gap: 8 }}>
          <Text style={{ color: colors.muted }}>
            This sender isn't linked to {project.title}. Choose All to see their full profile.
          </Text>
          {!project.archivedAt && (
            <Action
              selected
              label={"Link to " + project.title}
              disabled={busy}
              onPress={() =>
                void save(contact.id, [{ kind: "project", projectId: project.id, linked: true }])
              }
            />
          )}
          {!!error && (
            <Text role="alert" style={{ color: colors.danger }}>
              {error}
            </Text>
          )}
        </View>
      ) : (
        <ContactEntries contact={contact} projectId={project?.id} edit={setEditing} />
      )}
      {!!contact.emails.length && (
        <View style={{ gap: 8 }}>
          <Text role="heading" style={{ fontSize: 19, fontWeight: "600", color: colors.ink }}>
            Email
          </Text>
          {contact.emails.some((email) => byEmail.get(email) === null) && (
            <Text role="alert" style={{ color: colors.danger }}>
              An address belongs to multiple contacts. Remove the duplicate to match its mail.
            </Text>
          )}
          {mail.length ? (
            <MailList messages={mail} />
          ) : !gmail?.mailbox ? (
            <Link
              href="/settings?section=gmail"
              style={{ color: colors.pine, paddingVertical: 12 }}
            >
              Connect Gmail to see incoming mail
            </Link>
          ) : (
            <Text style={{ color: colors.muted }}>
              {project
                ? "No mail matches this project’s rules. Choose All to see all mail from this contact."
                : "No matching email yet."}
            </Text>
          )}
        </View>
      )}
    </>
  );
}
