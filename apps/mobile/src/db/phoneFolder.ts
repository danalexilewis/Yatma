import { Directory, File, Paths } from "expo-file-system";
import { withLocalWriteLock, hydrateLocalState } from "./database";
import { selectedFolder } from "./files";
import { commitWorkspace, readWorkspace } from "./journal";
import { getDatabaseRuntime } from "./runtime";
import { folderSetting, readFolderSetting, seedFolder, verifyFolderMirrors } from "./taskFolder";

export async function currentFolder() {
  const file = new File(
    Paths.document,
    "workspaces",
    getDatabaseRuntime().activeDatabaseName,
    folderSetting,
  );
  if (!file.exists) return null;
  return readFolderSetting(await file.text());
}

/** iOS can require a new security-scoped grant after the process exits. */
export async function reconnectFolder() {
  const runtime = getDatabaseRuntime();
  const generation = runtime.accountSelectionGeneration;
  const saved = await currentFolder();
  if (!saved) return;
  const directory = await Directory.pickDirectoryAsync();
  if (generation !== runtime.accountSelectionGeneration) throw Error("Account changed");
  if (directory.uri !== saved.uri) throw Error("Select the same task folder");
  directory.list();
  await hydrateLocalState();
  if (generation !== runtime.accountSelectionGeneration) throw Error("Account changed");
}

export async function changeFolder(connect: boolean) {
  const runtime = getDatabaseRuntime();
  const expected = runtime.activeDatabaseName;
  const generation = runtime.accountSelectionGeneration;
  const chosen = connect ? await Directory.pickDirectoryAsync() : null;
  function checkAccount() {
    if (
      expected !== runtime.activeDatabaseName ||
      generation !== runtime.accountSelectionGeneration
    )
      throw Error("Account changed");
  }
  checkAccount();
  await hydrateLocalState();
  checkAccount();
  await withLocalWriteLock(async (name) => {
    checkAccount();
    const files = await readWorkspace(name);
    const next = { ...files };
    if (chosen) {
      if (files[folderSetting]) throw Error("Already connected");
      const folder = selectedFolder(chosen);
      await seedFolder(folder, files, checkAccount);
      checkAccount();
      next[folderSetting] = JSON.stringify({
        uri: chosen.uri,
        name: chosen.name,
        layout: "workspace",
      });
    } else {
      if (!files[folderSetting]) return;
      verifyFolderMirrors(files);
      delete next[folderSetting];
    }
    checkAccount();
    await commitWorkspace(name, files, next);
  });
}
