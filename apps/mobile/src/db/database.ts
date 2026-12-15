import {
  encodeEvent,
  foldEvents,
  parseEventLine,
  type Event,
  type FoldedEntities,
} from "@yatma/core";
import * as Crypto from "expo-crypto";
import { Platform } from "react-native";
import { reconcileDocuments, renderDocuments } from "./documents";
import { lastSeenAtFromEvents } from "./entities";
import { readWorkspace, commitWorkspace } from "./journal";
import { editableFiles, mirrorTasks } from "./taskFolder";
import { selectOutboxEvents } from "./outbox";
import { getDatabaseRuntime } from "./runtime";
import { withBrowserLock, notifyDatabaseChanged } from "./webCoordination";
import { agentJournalPath, decodeAgentJournal, stageAgentJournalRecord, type AgentJournalInput } from "./agentJournal";

const runtime = getDatabaseRuntime();
const statePath = ".yatma/state.json";
type Metadata = Record<string, string>;
type History = { events: readonly Event[]; meta: Metadata };

export type HydratedLocalState = {
  readonly folded: FoldedEntities;
  readonly deviceId: string;
  readonly lastSeenAt: string | null;
};

export type LocalCursorUpdate = { readonly key: string; readonly after: number };

export async function withLocalWriteLock<A>(
  task: (databaseName: string) => Promise<A>,
  notify = false,
): Promise<A> {
  const databaseName = runtime.activeDatabaseName;
  const previous = runtime.writeTail;
  let release!: () => void;
  runtime.writeTail = new Promise<void>((resolve) => {
    release = resolve;
  });
  await previous;
  try {
    if (Platform.OS === "web" && !globalThis.navigator?.locks)
      throw Error("Web Locks are unavailable");
    return await withBrowserLock("yatma:database-operation", async () => {
      const result = await task(databaseName);
      if (notify) notifyDatabaseChanged(databaseName);
      return result;
    });
  } finally {
    release();
  }
}

function sameEventContent(left: Event, right: Event): boolean {
  const { seq: _leftSeq, ...leftContent } = left;
  const { seq: _rightSeq, ...rightContent } = right;
  return canonicalJson(leftContent) === canonicalJson(rightContent);
}

function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  if (typeof value === "object" && value !== null) {
    const entries = Object.entries(value).sort(([left], [right]) => left.localeCompare(right));
    return `{${entries.map(([key, item]) => `${JSON.stringify(key)}:${canonicalJson(item)}`).join(",")}}`;
  }
  return JSON.stringify(value);
}

async function accountDatabaseName(accountId: string | null) {
  return accountId
    ? `account-${(
        await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, accountId)
      ).slice(0, 32)}`
    : "personal";
}

async function checkAgentWorkspace(name: string, expectedAccountId?: string | null) {
  const expectedName = expectedAccountId === undefined ? name : await accountDatabaseName(expectedAccountId);
  if (name !== expectedName || name !== runtime.activeDatabaseName)
    throw Error("Account changed before agent journal access.");
}

/** Recover the workspace transaction before reading committed agent records. */
export async function readAgentJournal(expectedAccountId?: string | null) {
  return withLocalWriteLock(async (name) => {
    await checkAgentWorkspace(name, expectedAccountId);
    const files = await readWorkspace(name);
    await checkAgentWorkspace(name, expectedAccountId);
    return decodeAgentJournal(files[agentJournalPath]);
  });
}

/** Persist an agent record before publishing its ordinal or starting dependent work. */
export async function appendAgentJournalRecord(input: AgentJournalInput, expectedAccountId?: string | null) {
  return withLocalWriteLock(async (name) => {
    await checkAgentWorkspace(name, expectedAccountId);
    const files = await readWorkspace(name);
    const staged = stageAgentJournalRecord(files[agentJournalPath], input);
    await checkAgentWorkspace(name, expectedAccountId);
    if (staged.added) await commitWorkspace(name, files, { ...files, [agentJournalPath]: staged.text });
    return staged.record;
  });
}

function createDeviceId(): string {
  const alphabet = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
  let out = "dev_";
  for (let i = 0; i < 16; i += 1) {
    out += alphabet[Math.floor(Math.random() * alphabet.length)]!;
  }
  return out;
}

function readHistory(text: string | undefined): History {
  if (text === undefined) return { events: [], meta: Object.create(null) };
  const stored = JSON.parse(text);
  if (
    stored?.version !== 1 ||
    !Array.isArray(stored.events) ||
    !stored.meta ||
    typeof stored.meta !== "object" ||
    Array.isArray(stored.meta) ||
    Object.values(stored.meta).some((value) => typeof value !== "string")
  )
    throw Error("Invalid workspace history");
  const seen = new Set<string>();
  const events = stored.events.map((value: unknown) => {
    const parsed = parseEventLine(JSON.stringify(value));
    if (!parsed.ok || seen.has(parsed.event.id)) throw Error("Unsupported or invalid stored event");
    seen.add(parsed.event.id);
    return parsed.event;
  });
  return { events, meta: Object.assign(Object.create(null), stored.meta) };
}

function merge(history: readonly Event[], changes: readonly Event[]) {
  const events = new Map<string, Event>(history.map((event) => [event.id, event]));
  for (const event of changes) {
    const parsed = parseEventLine(JSON.stringify(event));
    if (!parsed.ok) throw Error("Unsupported or invalid incoming event: " + event.id);
    const prior = events.get(event.id);
    if (prior && !sameEventContent(prior, event)) throw Error("event conflict: " + event.id);
    if (event.seq !== undefined) {
      if (!Number.isSafeInteger(event.seq) || event.seq <= 0)
        throw Error("invalid sequence for event " + event.id);
      if (prior?.seq !== undefined && prior.seq !== event.seq)
        throw Error("sequence conflict for event " + event.id);
    }
    if (!prior || event.seq !== undefined) events.set(event.id, parsed.event);
  }
  return foldEvents([...events.values()]);
}

// Every caller enters through the same account-scoped snapshot and recovery boundary.
async function workspace(
  change?: (history: History, name: string) => void | Promise<void>,
  agent?: { readonly input: AgentJournalInput; readonly accountId: string | null },
) {
  return withLocalWriteLock(async (name) => {
    if (agent) await checkAgentWorkspace(name, agent.accountId);
    const files = await readWorkspace(name);
    const history = readHistory(files[statePath]);
    const stagedAgent = agent && stageAgentJournalRecord(files[agentJournalPath], agent.input);
    if (stagedAgent && !stagedAgent.added) throw Error("Agent journal record already committed.");
    const baseline = foldEvents(history.events);
    const deviceId = (history.meta.deviceId ??= createDeviceId());
    await change?.(history, name);
    const incoming = change ? foldEvents(history.events) : baseline;
    const input = editableFiles(files);
    const edits = reconcileDocuments(input, baseline, incoming, deviceId);
    const folded = edits.length ? merge(incoming.events, edits) : incoming;
    const next = renderDocuments(input, folded, baseline);
    mirrorTasks(next);
    next[statePath] = JSON.stringify({ version: 1, events: folded.events, meta: history.meta });
    if (stagedAgent) next[agentJournalPath] = stagedAgent.text;
    if (
      Object.keys(next).length !== Object.keys(files).length ||
      Object.keys(next).some((path) => files[path] !== next[path])
    ) {
      if (agent) await checkAgentWorkspace(name, agent.accountId);
      await commitWorkspace(name, files, next);
      notifyDatabaseChanged(name);
    }
    return {
      folded,
      deviceId,
      meta: history.meta,
      lastSeenAt: lastSeenAtFromEvents(folded.events),
    };
  });
}

export async function openDatabase(): Promise<void> {
  await workspace();
}

export async function selectLocalAccount(accountId: string | null) {
  const generation = ++runtime.accountSelectionGeneration;
  const name = await accountDatabaseName(accountId);
  if (generation !== runtime.accountSelectionGeneration) return;
  runtime.activeDatabaseName = name;
  await openDatabase();
}

export async function hydrateLocalState(): Promise<HydratedLocalState> {
  const { folded, deviceId, lastSeenAt } = await workspace();
  return { folded, deviceId, lastSeenAt };
}

export async function getOrCreateDeviceId() {
  return (await workspace()).deviceId;
}
export async function loadAllEvents() {
  return [...(await workspace()).folded.events];
}
export async function loadOutboxEvents() {
  return selectOutboxEvents(await loadAllEvents());
}
export async function exportEventsJsonl() {
  return (await loadAllEvents()).map(encodeEvent).join("");
}

export async function commitLocalBatch(events: readonly Event[]) {
  return mergeRemoteBatch(events);
}

/** Commit the agent receipt and its local batch under one recovery decision. */
export async function commitLocalAgentBatch(
  events: readonly Event[],
  input: AgentJournalInput,
  accountId: string | null,
) {
  return (await workspace((history) => {
    history.events = merge(history.events, events).events;
  }, { input, accountId })).folded;
}
export async function appendEvent(event: Event) {
  await commitLocalBatch([event]);
}
export async function upsertRemoteEvents(events: readonly Event[]) {
  return mergeRemoteBatch(events);
}

/** Keep the receipt cursor, history and Markdown files in one recoverable operation. */
export async function mergeRemoteBatch(events: readonly Event[], cursor?: LocalCursorUpdate) {
  return (
    await workspace((history) => {
      history.events = merge(history.events, events).events;
      if (cursor) {
        if (!Number.isSafeInteger(cursor.after) || cursor.after < 0)
          throw Error("invalid remote cursor");
        history.meta[cursor.key] = String(
          Math.max(Number(history.meta[cursor.key] ?? 0), cursor.after),
        );
      }
    })
  ).folded;
}

export async function acknowledgeEvents(
  assignments: readonly { readonly id: string; readonly seq: number }[],
) {
  await workspace((history) => {
    const byId = new Map<string, Event>(history.events.map((event) => [event.id, event]));
    for (const { id, seq } of assignments) {
      if (!Number.isSafeInteger(seq) || seq <= 0)
        throw Error("invalid sequence assignment for event " + id);
      const prior = byId.get(id);
      if (!prior) continue;
      if (prior.seq !== undefined && prior.seq !== seq)
        throw Error("sequence conflict for event " + id);
      byId.set(id, { ...prior, seq });
    }
    history.events = [...byId.values()];
  });
}
export async function assignEventSeq(id: string, seq: number) {
  await acknowledgeEvents([{ id, seq }]);
}

export async function getSyncMeta(key: string) {
  return (await workspace()).meta[key] ?? null;
}
export async function setSyncMeta(key: string, value: string) {
  await workspace(({ meta }) => {
    meta[key] = value;
  });
}

/** Read or update local presentation metadata without reconciling tasks or emitting events. */
export async function workspacePreference(
  accountId: string | null,
  key: string,
  update?: (current: string | null) => string,
) {
  return updatePrivateMetadata(accountId, key, update, false);
}

/** A scheduled Gmail check can reopen its bound workspace without changing the selected account.
 * Both reads and commits inspect the current rules under the same storage lock. */
export function gmailMetadata(
  accountId: string | null,
  background: boolean,
  update: (raw: string | null, folded: FoldedEntities, review: string | null) => string | null,
) {
  return updatePrivateMetadata(
    accountId,
    "gmail.projectMail",
    (raw, history) =>
      update(raw, foldEvents(history.events), history.meta["preference.morningReview"] ?? null),
    background,
  );
}

async function updatePrivateMetadata(
  accountId: string | null,
  key: string,
  update: ((current: string | null, history: History) => string | null) | undefined,
  background: boolean,
) {
  const generation = runtime.accountSelectionGeneration;
  const expected = await accountDatabaseName(accountId);
  return withLocalWriteLock(async (selected) => {
    const name = background ? expected : selected;
    function checkAccount() {
      if (
        generation !== runtime.accountSelectionGeneration ||
        (!background && (name !== expected || name !== runtime.activeDatabaseName))
      )
        throw Error("Account changed");
    }
    checkAccount();
    const files = await readWorkspace(name);
    checkAccount();
    const history = readHistory(files[statePath]);
    const value = history.meta[key] ?? null;
    const next = update ? update(value, history) : value;
    if (next !== value && next !== null) {
      history.meta[key] = next;
      await commitWorkspace(name, files, {
        ...files,
        [statePath]: JSON.stringify({ version: 1, ...history }),
      });
      notifyDatabaseChanged(name);
    }
    checkAccount();
    return next;
  });
}

export async function bindWorkspaceOrigin(owner: string, origin: string) {
  await workspace(async ({ meta }, name) => {
    if (name !== (await accountDatabaseName(owner))) throw Error("Account changed");
    if (meta["personal.origin"] === origin) return;
    if (meta["personal.origin"] || Number(meta.after) > 0)
      throw Error("This account is already linked to another workspace.");
    meta["personal.origin"] = origin;
  });
}

export async function wipeLocalData(expectedAccountId?: string) {
  await withLocalWriteLock(async (name) => {
    if (expectedAccountId !== undefined && name !== (await accountDatabaseName(expectedAccountId)))
      throw Error("Account changed before local cleanup.");
    const files = await readWorkspace(name);
    const { meta } = readHistory(files[statePath]);
    const kept = {
      deviceId: meta.deviceId,
      "preference.autoSendDictation": meta["preference.autoSendDictation"],
    };
    await commitWorkspace(name, files, {
      ...Object.fromEntries(Object.entries(files).filter(([path]) => path.startsWith("linked/"))),
      [statePath]: JSON.stringify({ version: 1, events: [], meta: kept }),
    });
  }, true);
}
