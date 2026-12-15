import { hydrateLocalState, withLocalWriteLock } from "./database";
import { openPrivateFiles, selectedFolder } from "./files.web";
import { pickFolder, readFolderHandle, saveFolderHandle } from "./folderHandle.web";
import { commitWorkspace, readWorkspace } from "./journal";
import { getDatabaseRuntime } from "./runtime";
import { folderSetting, readFolderSetting, seedFolder, verifyFolderMirrors } from "./taskFolder";

function selectedAccount() {
  const runtime = getDatabaseRuntime();
  const name = runtime.activeDatabaseName;
  const generation = runtime.accountSelectionGeneration;
  return {
    name,
    check() {
      if (name !== runtime.activeDatabaseName || generation !== runtime.accountSelectionGeneration)
        throw Error("Account changed");
    },
  };
}

export async function currentFolder() {
  const local = await openPrivateFiles(getDatabaseRuntime().activeDatabaseName);
  const setting = await local.read(folderSetting);
  return setting === null ? null : readFolderSetting(setting);
}

/** Browsers can ask for a fresh grant after a restart. Match the original directory. */
export async function reconnectFolder() {
  const account = selectedAccount();
  const chosen = await pickFolder();
  await withLocalWriteLock(async () => {
    account.check();
    const saved = await currentFolder();
    if (!saved) throw Error("No workspace folder is connected");
    const previous = await readFolderHandle(saved.uri);
    if (!previous || !(await chosen.isSameEntry(previous))) throw Error("Select the same workspace folder");
    account.check();
    await saveFolderHandle(saved.uri, chosen);
  });
  account.check();
}

export async function changeFolder(connect: boolean) {
  const account = selectedAccount();
  const chosen = connect ? await pickFolder() : null;
  account.check();
  await hydrateLocalState();
  account.check();
  await withLocalWriteLock(async (name) => {
    account.check();
    const files = await readWorkspace(name);
    const next = { ...files };
    if (chosen) {
      if (files[folderSetting]) throw Error("A workspace folder is already connected");
      await seedFolder(selectedFolder(chosen), files, account.check);
      account.check();
      await saveFolderHandle(account.name, chosen);
      next[folderSetting] = JSON.stringify({ uri: account.name, name: chosen.name, layout: "workspace" });
    } else {
      if (!files[folderSetting]) return;
      verifyFolderMirrors(files);
      delete next[folderSetting];
    }
    account.check();
    await commitWorkspace(name, files, next);
  }, true);
}
