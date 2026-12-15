import * as Background from "expo-background-task";
import * as SecureStore from "expo-secure-store";
import * as TaskManager from "expo-task-manager";
import { Platform } from "react-native";
import { checkGmail, type MailTarget } from "./gmailCheck";

const task = "yatma.project.gmail";
const binding = "yatma.gmail.background";

TaskManager.defineTask(task, async () => {
  const controller = new AbortController();
  const subscription =
    Platform.OS === "ios" ? Background.addExpirationListener(() => controller.abort()) : null;
  try {
    const raw = await SecureStore.getItemAsync(binding);
    if (raw) await checkGmail(JSON.parse(raw), { background: true, signal: controller.signal });
    return Background.BackgroundTaskResult.Success;
  } catch {
    return Background.BackgroundTaskResult.Failed;
  } finally {
    subscription?.remove();
  }
});

let pending = Promise.resolve();
/** Only the active workspace's explicit Gmail connection may refresh in the background. */
export function scheduleGmail(target: MailTarget | null) {
  pending = pending
    .catch(() => {})
    .then(async () => {
      if (!target) {
        await SecureStore.deleteItemAsync(binding);
        if (await TaskManager.isTaskRegisteredAsync(task))
          await Background.unregisterTaskAsync(task);
        return;
      }
      await SecureStore.setItemAsync(binding, JSON.stringify(target), {
        keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
      });
      if ((await Background.getStatusAsync()) !== Background.BackgroundTaskStatus.Available)
        throw Error("Background checks are unavailable.");
      if (!(await TaskManager.isTaskRegisteredAsync(task)))
        await Background.registerTaskAsync(task, { minimumInterval: 60 });
    });
  return pending;
}
