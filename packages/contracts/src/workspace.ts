import type { ContractDef } from "@eddy-works/never-rest/contract";
import {
  ListWorkspaceContacts,
  ListWorkspaceExpectations,
  ListWorkspaceProjects,
  ListWorkspaceTasks,
  RemoveSkillTool,
  SaveSkillTool,
  WorkspaceChanges,
  WorkspaceContactList,
  WorkspaceExpectationList,
  WorkspaceProjectList,
  WorkspaceTaskList,
  WorkspaceWriteResult,
} from "@yatma/core";
import * as Schema from "effect/Schema";

function parameters<S extends Schema.ConstraintDecoder<unknown>>(schema: S) {
  return Schema.toStandardSchemaV1(Schema.toStandardJSONSchemaV1(schema), {
    parseOptions: { onExcessProperty: "error" },
  });
}

const write = {
  errors: { workspace_conflict: 409 },
  output: Schema.toStandardSchemaV1(WorkspaceWriteResult),
} as const;

/** Device-local agent capabilities. These operations have no HTTP mount. */
export const workspaceContract = {
  list_projects: {
    method: "GET",
    path: "/workspace/projects",
    query: parameters(ListWorkspaceProjects),
    errors: {},
    output: Schema.toStandardSchemaV1(WorkspaceProjectList),
    summary: "Find project IDs and target dates. Active projects by default.",
  },
  list_tasks: {
    method: "GET",
    path: "/workspace/tasks",
    query: parameters(ListWorkspaceTasks),
    errors: {},
    output: Schema.toStandardSchemaV1(WorkspaceTaskList),
    summary:
      "List tasks in priority order. Defaults to open tasks. Use projectId null for unassigned tasks.",
  },
  list_contacts: {
    method: "GET",
    path: "/workspace/contacts",
    query: parameters(ListWorkspaceContacts),
    errors: {},
    output: Schema.toStandardSchemaV1(WorkspaceContactList),
    summary:
      "Look up people by name or project before creating a contact or expectation. Returns IDs and names.",
  },
  list_expectations: {
    method: "GET",
    path: "/workspace/expectations",
    query: parameters(ListWorkspaceExpectations),
    errors: {},
    output: Schema.toStandardSchemaV1(WorkspaceExpectationList),
    summary:
      "Find contact reminders by contact, project or inclusive dueThrough date. Open by default.",
  },
  apply_changes: {
    method: "POST",
    path: "/workspace/changes",
    body: parameters(WorkspaceChanges),
    ...write,
    summary:
      "Apply one atomic set of requested changes. Give a new project or contact a ref like $garden or $sam and use that ref as projectId or contactId in later operations in the same call. update_task moves with projectId, placement or scheduledDate. Null clears a project or date. An expectation is a dated reminder about a contact. A project on it also links that person to the project. Dates are YYYY-MM-DD. Optional reminderTime is local 24-hour HH:MM, null restores the morning default on update.",
  },
  save_skill: {
    method: "POST",
    path: "/workspace/skills",
    body: parameters(SaveSkillTool.parametersSchema),
    ...write,
    summary: SaveSkillTool.description!,
  },
  remove_skill: {
    method: "POST",
    path: "/workspace/skills/remove",
    body: parameters(RemoveSkillTool.parametersSchema),
    ...write,
    summary: RemoveSkillTool.description!,
  },
} as const satisfies ContractDef;
