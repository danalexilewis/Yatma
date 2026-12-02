import { describe, expect, it } from "@effect/vitest";
import {
  ChatId,
  DeviceId,
  TaskId,
  parsePrioritisationMessage,
} from "@yatma/core";
import * as Effect from "effect/Effect";
import * as Stream from "effect/Stream";

import * as EventStore from "../eventStore.ts";
import { makeCommitHub, makeMutationService } from "../application/mutations.ts";
import * as NodeSqlite from "../testing/nodeSqlite.ts";
import * as ModelGateway from "./modelGateway.ts";
import * as Usage from "./usage.ts";
import * as Tools from "./tools.ts";
import { AGENT_SYSTEM_PROMPT, runAgentTurn } from "./turn.ts";

const DEVICE = { kind: "user" as const, deviceId: DeviceId.make("device-prio") };
const CHAT = ChatId.make("c_PR000001");
const A = TaskId.make("t_PR000001");
const NOW = "2026-12-02T00:00:00.000Z";

const withStore = <A, E, R>(effect: Effect.Effect<A, E, R>) =>
  EventStore.migrate.pipe(
    Effect.andThen(Usage.migrate),
    Effect.andThen(effect),
    Effect.provide(NodeSqlite.layer({ filename: ":memory:" })),
  );

function call(id: string, name: string, args: object) {
  return { id, type: "function" as const, function: { name, arguments: JSON.stringify(args) } };
}

describe("open_prioritisation", () => {
  it("tells the model to open a method instead of interviewing", () => {
    expect(AGENT_SYSTEM_PROMPT).toContain("open_prioritisation");
    expect(AGENT_SYSTEM_PROMPT).toContain("do not emit followups");
    expect(AGENT_SYSTEM_PROMPT).not.toContain("Do not coach using a matrix or quadrants");
  });

  it.effect("opens an Eisenhower card and refuses an unapproved method", () =>
    withStore(
      Effect.gen(function* () {
        const mutations = makeMutationService(yield* makeCommitHub);
        yield* mutations.executeBatch({
          actor: DEVICE,
          now: NOW,
          commands: [{ type: "task.create", taskId: A, input: { title: "Reply to client" } }],
        });
        const opened = yield* Tools.openPrioritisation(
          { method: "eisenhower" },
          {
            actor: { kind: "agent", chatId: CHAT, model: "scripted" },
            batchId: Tools.newBatchId(),
            nowIso: NOW,
            mutations,
          },
        );
        expect(Tools.isToolFailure(opened)).toBe(false);
        if (Tools.isToolFailure(opened)) return;
        const folded = yield* EventStore.loadFolded;
        const message = folded.chats.get(CHAT)?.messages.find(
          (entry) => entry.id === opened.messageId,
        );
        expect(parsePrioritisationMessage(message?.text ?? "").session).toMatchObject({
          status: "open",
          method: "eisenhower",
        });
        expect(opened.taskCount).toBe(1);

        yield* mutations.executeBatch({
          actor: DEVICE,
          now: "2026-12-02T00:01:00.000Z",
          commands: [
            { type: "preferences.update", set: { approvedPrioritisationMethods: ["rank"] } },
          ],
        });
        const refused = yield* Tools.openPrioritisation(
          { method: "eisenhower" },
          {
            actor: { kind: "agent", chatId: CHAT, model: "scripted" },
            batchId: Tools.newBatchId(),
            nowIso: "2026-12-02T00:01:00.000Z",
            mutations,
          },
        );
        expect(Tools.isToolFailure(refused)).toBe(true);
      }),
    ),
  );

  it.effect("runs a scripted judgement turn without followups or task writes", () =>
    withStore(
      Effect.gen(function* () {
        const mutations = makeMutationService(yield* makeCommitHub);
        yield* mutations.executeBatch({
          actor: DEVICE,
          now: NOW,
          commands: [{ type: "task.create", taskId: A, input: { title: "Reply to client" } }],
        });
        const gateway = ModelGateway.makeScriptedGateway([
          {
            text: "",
            tokens: 2,
            toolCalls: [call("prio", "open_prioritisation", { method: "cards" })],
          },
          {
            text: "Here is a card pick.",
            tokens: 2,
            toolCalls: [],
          },
        ]);
        const items = yield* Stream.runCollect(
          runAgentTurn({
            chatId: CHAT,
            projectId: null,
            text: "Which of these matters more?",
            turnId: "prio-flow",
            model: "scripted",
            openRouterKey: "scripted",
            signal: new AbortController().signal,
            mutations,
            gateway,
          }),
        );
        expect(
          items.filter((item) => item.kind === "tool_started").map((item) => item.tool),
        ).toEqual(["open_prioritisation"]);
        const folded = yield* EventStore.loadFolded;
        const session = folded.chats
          .get(CHAT)
          ?.messages.filter((message) => message.role === "system")
          .map((message) => parsePrioritisationMessage(message.text).session)
          .find((value) => value?.status === "open");
        expect(session).toMatchObject({ method: "cards", status: "open" });
        expect(folded.tasks.get(A)?.quadrant).toBe(null);
        expect(gateway.remaining()).toBe(0);
      }),
    ),
  );
});
