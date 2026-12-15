/** SQLite primitives shared by the native adapter and the real SQLite recovery fixture. */
export type AgentSql = {
  exec(sql: string): Promise<void>;
  run(sql: string, ...params: string[]): Promise<{ changes: number }>;
  first<T>(sql: string, ...params: string[]): Promise<T | null>;
};

export type AgentEdit = {
  readonly id: string;
  readonly runId: string;
  readonly digest: string;
  readonly targetRevision: string;
};

export type AgentAttempt = { readonly runId: string; readonly attempt: number };

export type AgentRun = {
  readonly id: string;
  readonly state: "running" | "completed" | "interrupted";
  readonly attempt: number;
};

export type AgentEditRow = AgentEdit & { readonly receipt: string | null };

const schema = `
CREATE TABLE agent_run (
  id TEXT PRIMARY KEY NOT NULL,
  state TEXT NOT NULL CHECK (state IN ('running', 'completed', 'interrupted')),
  started_at INTEGER NOT NULL,
  attempt INTEGER NOT NULL DEFAULT 1 CHECK (attempt >= 1)
) STRICT;
CREATE TABLE agent_edit (
  id TEXT PRIMARY KEY NOT NULL,
  run_id TEXT NOT NULL REFERENCES agent_run(id),
  digest TEXT NOT NULL,
  target_revision TEXT NOT NULL,
  receipt TEXT
) STRICT;
CREATE INDEX agent_edit_pending ON agent_edit(run_id, id) WHERE receipt IS NULL;
PRAGMA user_version = 2;
`;

/** Open one private connection per workspace and serialize writes through SQLite. */
export async function createAgentRunStore(sql: AgentSql) {
  await sql.exec("PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 3000; PRAGMA synchronous = FULL;");
  if ((await sql.first<{ foreign_keys: number }>("PRAGMA foreign_keys"))?.foreign_keys !== 1)
    throw Error("Agent database requires foreign key enforcement");
  const journal = await sql.first<{ journal_mode: string }>("PRAGMA journal_mode = DELETE");
  if (journal?.journal_mode !== "delete") throw Error("Agent database must use rollback journaling");
  await sql.exec("BEGIN IMMEDIATE");
  try {
    const version = (await sql.first<{ user_version: number }>("PRAGMA user_version"))?.user_version;
    if (version === 0) await sql.exec(schema);
    else if (version === 1) await sql.exec(`
      ALTER TABLE agent_run ADD COLUMN attempt INTEGER NOT NULL DEFAULT 1 CHECK (attempt >= 1);
      UPDATE agent_run SET state = 'interrupted' WHERE state = 'running';
      PRAGMA user_version = 2;
    `);
    else if (version !== 2) throw Error("Unsupported agent database version");
    await sql.exec("COMMIT");
  } catch (error) {
    // Some SQLite failures already roll back the transaction.
    try {
      await sql.exec("ROLLBACK");
    } catch {}
    throw error;
  }

  async function getEdit(id: string) {
    return sql.first<AgentEditRow>(
      "SELECT id, run_id AS runId, digest, target_revision AS targetRevision, receipt FROM agent_edit WHERE id = ?", id,
    );
  }

  let pending: Promise<unknown> = Promise.resolve();
  function serialize<Args extends unknown[], Value>(operation: (...args: Args) => Promise<Value>) {
    return (...args: Args) => {
      const next = pending.then(() => operation(...args));
      pending = next.catch(() => undefined);
      return next;
    };
  }

  // The connection queue prevents statements running inside another caller's transaction.
  // BEGIN IMMEDIATE also fences updates from other connections to this workspace database.
  const withActiveAttempt = serialize(async <Value>(
    identity: AgentAttempt, operation: (readEdit: typeof getEdit) => Promise<Value>,
  ) => {
    await sql.exec("BEGIN IMMEDIATE");
    try {
      const current = await sql.first<{ id: string }>(
        "SELECT id FROM agent_run WHERE id = ? AND attempt = ? AND state = 'running'",
        identity.runId, String(identity.attempt),
      );
      if (!current) throw Error("Agent attempt is no longer running");
      const value = await operation(getEdit);
      await sql.exec("COMMIT");
      return value;
    } catch (error) {
      try { await sql.exec("ROLLBACK"); } catch {}
      throw error;
    }
  });

  return {
    withActiveAttempt,
    start: serialize(async function start(id: string) {
      await sql.run(
        "INSERT INTO agent_run(id, state, started_at) VALUES (?, 'running', unixepoch()) ON CONFLICT(id) DO NOTHING", id,
      );
    }),
    getRun: serialize(async function getRun(id: string) {
      return sql.first<AgentRun>("SELECT id, state, attempt FROM agent_run WHERE id = ?", id);
    }),
    interrupt: serialize(async function interrupt(id: string, attempt: number) {
      const result = await sql.run(
        "UPDATE agent_run SET state = 'interrupted' WHERE id = ? AND attempt = ? AND state = 'running'",
        id, String(attempt),
      );
      return result.changes === 1;
    }),
    resume: serialize(async function resume(id: string, interruptedAttempt: number) {
      return sql.first<AgentRun>(
        `UPDATE agent_run SET state = 'running', attempt = attempt + 1
         WHERE id = ? AND attempt = ? AND state = 'interrupted'
         RETURNING id, state, attempt`,
        id, String(interruptedAttempt),
      );
    }),
    complete: serialize(async function complete(id: string, attempt: number) {
      const result = await sql.run(
        `UPDATE agent_run SET state = 'completed'
         WHERE id = ? AND attempt = ? AND state = 'running'
         AND NOT EXISTS (SELECT 1 FROM agent_edit WHERE run_id = agent_run.id AND receipt IS NULL)`,
        id, String(attempt),
      );
      return result.changes === 1;
    }),
    getEdit: serialize(getEdit),
    stageEdit: serialize(async function stageEdit(edit: AgentEdit, attempt: number) {
      await sql.run(
        `INSERT INTO agent_edit(id, run_id, digest, target_revision)
         SELECT ?, id, ?, ? FROM agent_run WHERE id = ? AND attempt = ? AND state = 'running'
         AND NOT EXISTS (SELECT 1 FROM agent_edit WHERE run_id = agent_run.id AND receipt IS NULL)
         ON CONFLICT(id) DO NOTHING`,
        edit.id, edit.digest, edit.targetRevision, edit.runId, String(attempt),
      );
      const current = await sql.first<{ id: string }>(
        "SELECT id FROM agent_run WHERE id = ? AND attempt = ? AND state = 'running'",
        edit.runId, String(attempt),
      );
      if (!current) throw Error("Agent attempt is no longer running");
      const stored = await getEdit(edit.id);
      if (!stored || stored.runId !== edit.runId || stored.digest !== edit.digest ||
          stored.targetRevision !== edit.targetRevision) throw Error("Agent edit intent conflict");
      return stored;
    }),
    recordReceipt: serialize(async function recordReceipt(id: string, digest: string, receipt: string) {
      const result = await sql.run(
        "UPDATE agent_edit SET receipt = ? WHERE id = ? AND digest = ? AND (receipt IS NULL OR receipt = ?)",
        receipt, id, digest, receipt,
      );
      if (result.changes !== 1) throw Error("Agent edit receipt conflict");
    }),
  };
}
