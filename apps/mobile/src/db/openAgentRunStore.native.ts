import { openDatabaseAsync } from "expo-sqlite";
import { Directory, Paths } from "expo-file-system";

import { createAgentRunStore } from "./agentRunStore";
import { checkWorkspaceName } from "./filesTypes";

/** The native spike uses a private directory. Never open this database inside a linked folder. */
export async function openAgentRunStore(workspace: string) {
  checkWorkspaceName(workspace);
  const directory = new Directory(Paths.document, "agent-runs");
  directory.create({ idempotent: true, intermediates: true });
  // Prevent overlapping opens from sharing a connection that is mid-migration.
  const database = await openDatabaseAsync(workspace + ".sqlite", { useNewConnection: true }, directory.uri);
  try {
    const store = await createAgentRunStore({
      exec: statement => database.execAsync(statement),
      run: (statement, ...params) => database.runAsync(statement, params),
      first: (statement, ...params) => database.getFirstAsync(statement, params),
    });
    return { ...store, close: () => database.closeAsync() };
  } catch (error) {
    await database.closeAsync();
    throw error;
  }
}
