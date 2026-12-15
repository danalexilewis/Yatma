import { railError } from "@eddy-works/never-rest";
import { createDispatcher } from "@eddy-works/never-rest/local";
import { workspaceContract } from "@yatma/contracts/workspace";
import {
  ContactId,
  ProjectId,
  TaskId,
  generateEventId,
  SkillId,
  findSkillByName,
  generateShortId,
  isOpenTask,
  planWorkspaceChanges,
  sortTasksByPosition,
  type BatchCommand,
  type BatchId,
  type Event,
  type FoldedEntities,
  type WorkspaceWriteResult,
} from "@yatma/core";
import * as Mcp from "effect/ai/McpSchema";
import * as Schema from "effect/Schema";
import { err, ok } from "neverthrow";

export type LocalDevWorkspace = Pick<
  FoldedEntities,
  "tasks" | "projects" | "pages" | "chats" | "skills"
> &
  Partial<Pick<FoldedEntities, "contacts">>;
export type LocalDevWrite = {
  readonly batchId: string;
  readonly events: readonly Event[];
  readonly summary: string;
};
type Plan = {
  readonly commands: readonly BatchCommand[];
  readonly created: (typeof WorkspaceWriteResult.Type)["created"];
};
type Session = {
  readonly workspace: LocalDevWorkspace;
  readonly batchId: BatchId;
  readonly execute: (
    plan: (current: LocalDevWorkspace) => readonly BatchCommand[],
  ) => Promise<{ readonly events: readonly Event[]; readonly folded: FoldedEntities } | void>;
  readonly onApplied?: (change: LocalDevWrite) => void;
  readonly signal?: AbortSignal | undefined;
};

const workspaceIds = {
  project: () => ProjectId.make(generateShortId("p_")),
  task: () => TaskId.make(generateShortId("t_")),
  contact: () => ContactId.make(generateShortId("ct_")),
  expectation: generateEventId,
};

/** Match the strict Standard Schema parser, including nested operation objects. */
function closedInputSchema(schema: Record<string, unknown>) {
  return JSON.parse(
    JSON.stringify(schema, (key, value) =>
      key === "additionalProperties" && value === true ? false : value,
    ),
  );
}

const tools = Schema.decodeUnknownSync(Mcp.ListToolsResult)({
  tools: Object.entries(workspaceContract).map(([name, route]) => {
    const schema = "query" in route ? route.query : route.body;
    return {
      name,
      description: route.summary,
      inputSchema: closedInputSchema(
        schema["~standard"].jsonSchema.input({ target: "draft-2020-12" }),
      ),
      annotations: { readOnlyHint: route.method === "GET" },
    };
  }),
});

function toolResult(value: unknown, isError = false) {
  const text = JSON.stringify(value);
  return Schema.decodeUnknownSync(Mcp.CallToolResult)({
    isError,
    structuredContent: JSON.parse(text),
    content: [{ type: "text", text }],
  });
}

/** Bind the in-process MCP methods to one chat turn. No listener, credentials or client-supplied actor. */
export function createWorkspaceMcp(session: Session) {
  let workspace = session.workspace;

  async function write(summary: string, plan: (current: LocalDevWorkspace) => Plan) {
    try {
      let created: Plan["created"] = [];
      const result = await session.execute((current) => {
        if (session.signal?.aborted) throw new Error("Turn stopped.");
        const next = plan(current);
        created = next.created;
        return next.commands;
      });
      const events = result?.events ?? [];
      if (result) workspace = result.folded;
      if (events.length) session.onApplied?.({ batchId: session.batchId, events, summary });
      return ok({
        ok: true as const,
        eventCount: events.length,
        created: events.length ? created : [],
        summary,
      });
    } catch (cause) {
      return err(
        railError(
          "workspace_conflict",
          cause instanceof Error ? cause.message : "Could not save the changes.",
        ),
      );
    }
  }

  const dispatcher = createDispatcher(
    workspaceContract,
    {
      list_projects: ({ query }) =>
        ok({
          projects: [...workspace.projects.values()]
            .filter((project) => query.includeArchived || !project.archivedAt)
            .map(({ id, title, targetDate, archivedAt }) => ({
              id,
              title,
              targetDate,
              archivedAt,
            })),
        }),
      list_tasks: ({ query }) => {
        const tasks = sortTasksByPosition(
          [...workspace.tasks.values()].filter(
            (task) =>
              !task.deletedAt &&
              (query.projectId === undefined || task.projectId === query.projectId) &&
              (query.status
                ? task.status === query.status
                : query.includeRecentDone || isOpenTask(task)),
          ),
        ).map(
          ({
            id,
            title,
            status,
            projectId,
            priority,
            scheduledDate,
            dueDate,
            estimateMinutes,
            actualMinutes,
          }) => ({
            id,
            title,
            status,
            projectId,
            priority,
            scheduledDate,
            dueDate,
            estimateMinutes,
            actualMinutes,
          }),
        );
        return ok({ tasks, total: tasks.length });
      },
      list_contacts: ({ query }) => {
        const search = query.name?.trim().toLowerCase();
        const contacts = Array.from(workspace.contacts?.values() ?? [])
          .filter(
            (contact) =>
              (!search || contact.name.toLowerCase().includes(search)) &&
              (!query.projectId || contact.projectIds.includes(query.projectId)),
          )
          .map(({ id, name, projectIds }) => ({ id, name, projectIds }));
        return ok({ contacts });
      },
      list_expectations: ({ query }) => {
        const expectations = Array.from(workspace.contacts?.values() ?? [])
          .flatMap((contact) => {
            if (query.contactId && contact.id !== query.contactId) return [];
            return contact.entries.flatMap((entry) => {
              if (
                entry.kind !== "expectation" ||
                (!query.includeFulfilled && entry.fulfilledAt) ||
                (query.projectId && entry.projectId !== query.projectId) ||
                (query.dueThrough && (!entry.dueDate || entry.dueDate > query.dueThrough))
              )
                return [];
              const { id, text, projectId, dueDate, fulfilledAt } = entry;
              return [
                {
                  id,
                  contactId: contact.id,
                  name: contact.name,
                  text,
                  projectId,
                  dueDate,
                  reminderTime: entry.reminderTime ?? null,
                  fulfilledAt,
                },
              ];
            });
          })
          .sort((a, b) => (a.dueDate ?? "9999-99-99").localeCompare(b.dueDate ?? "9999-99-99"));
        return ok({ expectations });
      },
      apply_changes: ({ body }) =>
        write(body.reason, (current) => planWorkspaceChanges(current, body, workspaceIds)),
      save_skill: ({ body }) =>
        write("save_skill", (current) => {
          const skillId =
            findSkillByName(current.skills, body.name)?.id ?? SkillId.make(generateShortId("sk_"));
          return { commands: [{ type: "skill.save", skillId, input: body }], created: [] };
        }),
      remove_skill: ({ body }) =>
        write("remove_skill", (current) => {
          const skill = findSkillByName(current.skills, body.name);
          if (!skill) throw new Error("Skill not found.");
          return {
            commands: [{ type: "skill.remove", skillId: skill.id, reason: body.reason }],
            created: [],
          };
        }),
    },
    { disclosure: "internal" },
  );

  return {
    [Mcp.ListTools._tag]: () => tools,
    [Mcp.CallTool._tag]: async (params: { name: string; arguments?: unknown }) => {
      const { name } = params;
      if (!Object.hasOwn(workspaceContract, name))
        return toolResult({ error: "Unknown workspace tool." }, true);
      const route = workspaceContract[name as keyof typeof workspaceContract];
      const source = "query" in route ? "query" : "body";
      const result = await dispatcher.dispatch(
        name,
        { [source]: params.arguments === undefined ? {} : params.arguments },
        session.signal ? { signal: session.signal } : {},
      );
      if (result.isOk()) return toolResult(result.value);
      const { message, issues } = result.error;
      const detail = issues?.map((issue) => [...issue.path, issue.message].join(" ")).join(". ");
      return toolResult({ error: (detail || message).slice(0, 600) }, true);
    },
  };
}
