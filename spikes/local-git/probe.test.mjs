import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { lstatSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";

const allowedPaths = ["README.md", "projects/home.md", "tasks/one.md"];
const historyRef = "refs/heads/history";
const emptyRef = "0".repeat(40);
const gitEnvironment = Object.fromEntries(
  Object.entries(process.env).filter(([key]) => !key.startsWith("GIT_")),
);

function git(repository, args, { input, index, date, mayFail = false } = {}) {
  const result = spawnSync("git", ["--git-dir", repository, ...args], {
    input,
    encoding: "utf8",
    env: {
      ...gitEnvironment,
      GIT_CONFIG_NOSYSTEM: "1",
      GIT_CONFIG_GLOBAL: "/dev/null",
      GIT_AUTHOR_NAME: "Yatma Fixture",
      GIT_AUTHOR_EMAIL: "fixture@yatma.invalid",
      GIT_COMMITTER_NAME: "Yatma Fixture",
      GIT_COMMITTER_EMAIL: "fixture@yatma.invalid",
      ...(index && { GIT_INDEX_FILE: index }),
      ...(date && { GIT_AUTHOR_DATE: date, GIT_COMMITTER_DATE: date }),
    },
  });
  if (result.error) throw result.error;
  if (mayFail) return result;
  assert.equal(result.status, 0, `git ${args[0]} failed: ${result.stderr}`);
  return result.stdout.trim();
}

function createAccount(root, id) {
  const privateDirectory = join(root, "private", id);
  const repository = join(privateDirectory, "git");
  const workspace = join(root, "workspaces", id);
  mkdirSync(privateDirectory, { recursive: true });
  mkdirSync(workspace, { recursive: true });
  git(repository, ["init", "--bare", "--object-format=sha1", "--initial-branch=history", "--template="]);
  return { id, privateDirectory, repository, workspace };
}

function writeFixture(account, path, content) {
  const destination = join(account.workspace, path);
  mkdirSync(dirname(destination), { recursive: true });
  writeFileSync(destination, content);
}

function closeSession(account, summary, date) {
  const files = {};
  for (const path of allowedPaths) {
    const source = join(account.workspace, path);
    const metadata = lstatSync(source, { throwIfNoEntry: false });
    if (!metadata) continue;
    assert.ok(metadata.isFile(), `Expected a regular fixture file at ${path}`);
    files[path] = readFileSync(source).toString("base64");
  }
  return Object.freeze({ account: account.id, summary, date, files: Object.freeze(files) });
}

function publish(account, snapshot, parent = emptyRef) {
  assert.equal(snapshot.account, account.id, "Snapshot belongs to another account");
  const { repository, privateDirectory } = account;
  const staging = mkdtempSync(join(privateDirectory, "stage-"));
  try {
    const index = join(staging, "index");
    for (const [path, bytes] of Object.entries(snapshot.files)) {
      assert.ok(allowedPaths.includes(path), `Unexpected snapshot path ${path}`);
      const blob = git(repository, ["hash-object", "-w", "--stdin"], {
        input: Buffer.from(bytes, "base64"),
      });
      git(repository, ["update-index", "--add", "--cacheinfo", "100644", blob, path], { index });
    }
    const tree = git(repository, ["write-tree"], { index });
    const parents = parent === emptyRef ? [] : ["-p", parent];
    if (parents.length && git(repository, ["rev-parse", `${parent}^{tree}`]) === tree) return parent;

    const commit = git(repository, ["commit-tree", tree, ...parents, "-m", snapshot.summary], {
      date: snapshot.date,
    });
    const current = git(repository, ["rev-parse", "--verify", historyRef], { mayFail: true });
    if (current.status === 0 && current.stdout.trim() === commit) return commit;
    git(repository, ["update-ref", historyRef, commit, parent]);
    return commit;
  } finally {
    rmSync(staging, { recursive: true, force: true });
  }
}

test("standard Git reads only allowed files across account-scoped closed sessions", (t) => {
  const root = mkdtempSync(join(tmpdir(), "yatma-local-git-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const alice = createAccount(root, "alice");
  const bob = createAccount(root, "bob");

  for (const path of allowedPaths) writeFixture(alice, path, `# Baseline ${path}\n`);
  for (const path of [
    ".env",
    ".yatma/state.json",
    ".yatma/journal/staged.md",
    "attachments/one.png",
    "conversations/one.md",
    "tasks/unlisted.md",
  ]) {
    writeFixture(alice, path, `Private fixture ${path}\n`);
  }
  writeFixture(bob, "tasks/one.md", "# Bob's task\n");

  const baseline = publish(alice, closeSession(alice, "Start local history", "2026-01-01T00:00:00Z"));
  const bobBaseline = publish(bob, closeSession(bob, "Start local history", "2026-01-01T00:00:00Z"));
  assert.equal(git(alice.repository, ["ls-tree", "-r", "--name-only", baseline]), allowedPaths.join("\n"));
  assert.equal(git(alice.repository, ["remote"]), "");

  writeFixture(alice, "tasks/one.md", "# First closed session\n");
  const first = closeSession(alice, "Save first session", "2026-01-01T01:00:00Z");
  writeFixture(alice, "tasks/one.md", "# Second closed session\n");
  rmSync(join(alice.workspace, "projects/home.md"));
  const second = closeSession(alice, "Save second session", "2026-01-01T02:00:00Z");
  writeFixture(alice, "tasks/one.md", "# Open session\n");

  assert.throws(() => publish(bob, first, bobBaseline), /another account/);
  assert.equal(git(bob.repository, ["rev-list", historyRef]), bobBaseline);
  assert.equal(git(bob.repository, ["show", `${historyRef}:tasks/one.md`]), "# Bob's task");

  const refLock = join(alice.repository, historyRef + ".lock");
  writeFileSync(refLock, "", { flag: "wx" });
  assert.throws(() => publish(alice, first, baseline), /cannot lock ref/);
  assert.equal(git(alice.repository, ["rev-list", historyRef]), baseline);
  rmSync(refLock);

  const firstCommit = publish(alice, first, baseline);
  assert.equal(publish(alice, first, baseline), firstCommit);
  assert.equal(git(alice.repository, ["show", `${firstCommit}:tasks/one.md`]), "# First closed session");

  const secondCommit = publish(alice, second, firstCommit);
  assert.equal(publish(alice, second, firstCommit), secondCommit);
  assert.throws(() => publish(alice, first, baseline), /cannot lock ref/);
  assert.equal(git(alice.repository, ["show", `${secondCommit}:tasks/one.md`]), "# Second closed session");
  assert.equal(git(alice.repository, ["ls-tree", "-r", "--name-only", secondCommit]), "README.md\ntasks/one.md");
  assert.equal(readFileSync(join(alice.workspace, "tasks/one.md"), "utf8"), "# Open session\n");

  writeFixture(alice, "tasks/one.md", "# Second closed session\n");
  const unchanged = closeSession(alice, "Save unchanged session", "2026-01-01T03:00:00Z");
  assert.equal(publish(alice, unchanged, secondCommit), secondCommit);
  assert.equal(
    git(alice.repository, ["log", "--format=%s", historyRef]),
    "Save second session\nSave first session\nStart local history",
  );
  git(alice.repository, ["fsck", "--full"]);
  git(bob.repository, ["fsck", "--full"]);
});
