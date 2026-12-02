import { describe, expect, it } from "@effect/vitest";
import { ChatId, DeviceId, PresentDeliverableTool, assistantMessageId } from "@yatma/core";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import * as Stream from "effect/Stream";

import * as EventStore from "../eventStore.ts";
import { makeCommitHub, makeMutationService } from "../application/mutations.ts";
import * as NodeSqlite from "../testing/nodeSqlite.ts";
import * as ModelGateway from "./modelGateway.ts";
import * as Usage from "./usage.ts";
import { AGENT_SYSTEM_PROMPT, runAgentTurn } from "./turn.ts";

const DEVICE = { kind: "user" as const, deviceId: DeviceId.make("device-deliverable") };
const CHAT = ChatId.make("c_D31V0001");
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

describe("chat deliverables through runAgentTurn", () => {
  it("instructs copy versus file, image refusal, and page boundary", () => {
    expect(AGENT_SYSTEM_PROMPT).toContain("present_deliverable");
    expect(AGENT_SYSTEM_PROMPT).toContain("kind copy");
    expect(AGENT_SYSTEM_PROMPT).toContain("kind file");
    expect(AGENT_SYSTEM_PROMPT).toContain("Do not create or offer images");
    expect(AGENT_SYSTEM_PROMPT).toContain("Do not use write_page for one-off reports or copy");
    expect(AGENT_SYSTEM_PROMPT).toContain("read_deliverable");
    expect(AGENT_SYSTEM_PROMPT).toContain("save_skill");
    expect(AGENT_SYSTEM_PROMPT).toContain("User skills in the workspace context are binding");
  });

  it.effect("attaches a file card to the assistant message without writing a page", () =>
    withStore(
      Effect.gen(function* () {
        const mutations = makeMutationService(yield* makeCommitHub);
        yield* mutations.executeBatch({
          actor: DEVICE,
          now: NOW,
          commands: [{ type: "chat.create", chatId: CHAT, input: { projectId: null, title: null } }],
        });
        const body = "# Weekly report\n\nShipped the chat cards.";
        const gateway = ModelGateway.makeScriptedGateway([
          {
            text: "",
            tokens: 2,
            toolCalls: [
              call("file", "present_deliverable", {
                kind: "file",
                title: "Weekly report",
                filename: "weekly-report.md",
                body,
              }),
            ],
          },
          {
            text: "Here is the weekly report as a file.",
            tokens: 2,
            toolCalls: [],
          },
        ]);
        yield* Stream.runDrain(
          runAgentTurn({
            chatId: CHAT,
            projectId: null,
            text: "Write me a weekly report",
            turnId: "file-report",
            model: "scripted",
            openRouterKey: "scripted",
            signal: new AbortController().signal,
            mutations,
            gateway,
          }),
        );
        const folded = yield* EventStore.loadFolded;
        const reply = folded.chats
          .get(CHAT)
          ?.messages.find((message) => message.id === assistantMessageId("file-report"));
        expect(reply?.text).toBe("Here is the weekly report as a file.");
        expect(reply?.deliverables).toHaveLength(1);
        expect(reply?.deliverables?.[0]).toMatchObject({
          kind: "file",
          title: "Weekly report",
          filename: "weekly-report.md",
          body,
        });
        expect(folded.pages.size).toBe(0);
        expect(Schema.is(PresentDeliverableTool.successSchema)({ deliverable: reply?.deliverables?.[0] })).toBe(
          true,
        );
      }),
    ),
  );

  it.effect("returns the full stored body on read_deliverable and presents a shorter copy", () =>
    withStore(
      Effect.gen(function* () {
        const mutations = makeMutationService(yield* makeCommitHub);
        yield* mutations.executeBatch({
          actor: DEVICE,
          now: NOW,
          commands: [{ type: "chat.create", chatId: CHAT, input: { projectId: null, title: null } }],
        });
        const original = "Hi Alex,\n\nCan we meet tomorrow to review the draft?";
        const shorter = "Hi Alex — can we meet tomorrow?";
        const first = ModelGateway.makeScriptedGateway([
          {
            text: "",
            tokens: 1,
            toolCalls: [
              call("copy", "present_deliverable", {
                kind: "copy",
                title: "Follow-up to Alex",
                body: original,
              }),
            ],
          },
          { text: "Copy this follow-up when you are ready.", tokens: 1, toolCalls: [] },
        ]);
        yield* Stream.runDrain(
          runAgentTurn({
            chatId: CHAT,
            projectId: null,
            text: "Write an email to Alex",
            turnId: "copy-email",
            model: "scripted",
            openRouterKey: "scripted",
            signal: new AbortController().signal,
            mutations,
            gateway: first,
          }),
        );
        const firstReply = (yield* EventStore.loadFolded).chats
          .get(CHAT)
          ?.messages.find((message) => message.id === assistantMessageId("copy-email"));
        const id = firstReply?.deliverables?.[0]?.id;
        expect(id).toBeTruthy();
        const revise = ModelGateway.makeScriptedGateway([
          {
            text: "",
            tokens: 1,
            toolCalls: [call("read", "read_deliverable", { id })],
          },
          {
            text: "",
            tokens: 1,
            toolCalls: [
              call("copy2", "present_deliverable", {
                kind: "copy",
                title: "Shorter follow-up",
                body: shorter,
              }),
            ],
          },
          { text: "Here is a shorter version.", tokens: 1, toolCalls: [] },
        ]);
        yield* Stream.runDrain(
          runAgentTurn({
            chatId: CHAT,
            projectId: null,
            text: "Make that email shorter",
            turnId: "copy-shorter",
            model: "scripted",
            openRouterKey: "scripted",
            signal: new AbortController().signal,
            mutations,
            gateway: revise,
          }),
        );
        const folded = yield* EventStore.loadFolded;
        const revised = folded.chats
          .get(CHAT)
          ?.messages.find((message) => message.id === assistantMessageId("copy-shorter"));
        expect(revised?.deliverables?.[0]?.body).toBe(shorter);
        expect(firstReply?.deliverables?.[0]?.body).toBe(original);
        expect(folded.pages.size).toBe(0);
      }),
    ),
  );
});
