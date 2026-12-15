import {
  activeMailRules,
  matchesEmail,
  generateEventId,
  maxProjectMessages,
  ProjectMessage,
  ProjectEmailRule,
} from "@yatma/core";
import { Schema } from "effect";
import { gmailMetadata } from "../db/database";
import { withBrowserLock } from "../db/webCoordination";
import { gmailGrant, forgetGmail } from "./gmailAuth";
import { fetchProjectMail } from "./gmailMcp";

const Mailbox = Schema.Struct({
  id: Schema.String,
  email: Schema.String,
  checkedAt: Schema.NullOr(Schema.Number),
  rules: Schema.Array(ProjectEmailRule),
  messages: Schema.Array(ProjectMessage).check(Schema.isMaxLength(maxProjectMessages)),
  added: Schema.Array(Schema.String),
  omitted: Schema.Boolean,
});
export type Mailbox = typeof Mailbox.Type;
export type MailTarget = { readonly accountId: string | null; readonly id: string };

export function readMailbox(raw: string | null): Mailbox | null {
  return raw ? Schema.decodeUnknownSync(Mailbox)(JSON.parse(raw)) : null;
}

export async function connectGmail(
  accountId: string | null,
  expected: Mailbox | null,
  signal: AbortSignal,
) {
  const id = expected?.id ?? generateEventId();
  const { email } = await gmailGrant(true, id, expected?.email);
  if (signal.aborted) throw Error("Workspace changed.");
  const value = await gmailMetadata(accountId, false, (raw) => {
    const current = readMailbox(raw);
    if (signal.aborted || current?.id !== expected?.id) throw Error("Gmail connection changed.");
    return JSON.stringify(
      current ?? { email, id, checkedAt: null, rules: [], messages: [], added: [], omitted: false },
    );
  });
  return readMailbox(value)!;
}

export async function disconnectGmail(target: MailTarget) {
  let email = "";
  await gmailMetadata(target.accountId, false, (raw) => {
    const current = readMailbox(raw);
    if (current?.id !== target.id) throw Error("Gmail connection changed.");
    email = current.email;
    return "";
  });
  await forgetGmail(email, target.id);
}

export function morningDue(time: string, checkedAt: number | null, now: Date) {
  const [hours, minutes] = time.split(":").map(Number);
  const cutoff = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
    hours!,
    minutes!,
  ).getTime();
  return +now >= cutoff && (checkedAt === null || checkedAt < cutoff);
}

type CheckOptions = { manual?: boolean; background?: boolean; signal?: AbortSignal };
const pending = new Map<string, Promise<Mailbox>>();

/** Fetch outside the writer. Publish excerpts and their checkpoint together only
 * while the same workspace, Gmail connection and project rules are current. */
export function checkGmail(target: MailTarget, options: CheckOptions = {}) {
  const key = JSON.stringify([target.accountId, target.id]);
  const existing = pending.get(key);
  if (existing) return existing;
  const promise = withBrowserLock("yatma:gmail:" + target.id, () =>
    performCheck(target, options),
  ).finally(() => pending.delete(key));
  pending.set(key, promise);
  return promise;
}

async function performCheck(target: MailTarget, options: CheckOptions) {
  const now = new Date();
  let rules: ProjectEmailRule[] = [];
  let time = "08:00";
  function verify(raw: string | null) {
    const box = readMailbox(raw);
    if (options.signal?.aborted || box?.id !== target.id) throw Error("Gmail connection changed.");
    return box;
  }
  const raw = await gmailMetadata(
    target.accountId,
    !!options.background,
    (value, state, review) => {
      const current = verify(value);
      rules = activeMailRules(state.projects.values(), state.contacts.values());
      if (review) time = JSON.parse(review).time;
      if (JSON.stringify(current.rules) === JSON.stringify(rules)) return value;
      // Prune removed rules even offline. New rules are marked checked only after a successful search.
      const retained = current.rules.filter((old) =>
        rules.some((rule) => old.kind === rule.kind && old.value === rule.value),
      );
      const messages = current.messages.filter((item) =>
        matchesEmail(rules, item.sender, item.title),
      );
      const added = current.added.filter((id) => messages.some((item) => item.id === id));
      return JSON.stringify({
        ...current,
        messages,
        added,
        rules: retained,
        ...(!rules.length ? { checkedAt: null, omitted: false } : {}),
      });
    },
  );
  const box = verify(raw);
  const signature = JSON.stringify(rules);
  const changed = signature !== JSON.stringify(box.rules);
  if (!rules.length || (!options.manual && !morningDue(time, box.checkedAt, now) && !changed))
    return box;
  const grant = await gmailGrant(false, box.id, box.email);
  if (grant.email !== box.email || options.signal?.aborted) throw Error("Gmail account changed.");
  const dayAgo = +now - 86400000;
  const since =
    box.checkedAt == null ? dayAgo : Math.min(box.checkedAt - 300000, changed ? dayAgo : +now);
  const known = new Set(box.messages.map((item) => item.id));
  const result = await fetchProjectMail({
    ...grant,
    rules,
    since,
    known,
    signal: options.signal,
  });
  const saved = await gmailMetadata(target.accountId, !!options.background, (value, state) => {
    const current = verify(value);
    if (
      value !== raw ||
      signature !==
        JSON.stringify(activeMailRules(state.projects.values(), state.contacts.values()))
    )
      throw Error("Email rules or results changed. Check again.");
    const messages = [...result.messages, ...current.messages]
      .sort((a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id))
      .slice(0, maxProjectMessages);
    const added = messages.filter((message) => !known.has(message.id)).map((message) => message.id);
    return JSON.stringify({
      ...current,
      messages,
      checkedAt: +now,
      rules,
      added,
      omitted: result.omitted,
    });
  });
  return verify(saved);
}
