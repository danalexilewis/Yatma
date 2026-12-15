import { usePathname, useRouter } from "expo-router";
import { Platform } from "react-native";

let originFocus: Element | null = null;

/** Called after the workspace route becomes interactive again on web. */
export function restoreTaskFocus() {
  const origin = originFocus;
  originFocus = null;
  if (!(origin instanceof HTMLElement) || origin === document.body) return false;
  const target = origin.isConnected ? origin : document.getElementById("conversation-today");
  target?.focus();
  return document.activeElement === target;
}

/** Keeps route identity and web focus when presenting task details over an existing screen. */
export function useTaskNavigation() {
  const router = useRouter();
  const pathname = usePathname();
  function openTask(taskId: string, returnTo?: Element | null, section?: "updates") {
    if (Platform.OS === "web" && typeof document !== "undefined")
      originFocus = returnTo ?? document.activeElement;
    router.push({
      pathname: "/task/[id]",
      params: { id: taskId, origin: pathname, ...(section ? { section } : {}) },
    });
  }
  function closeTask() {
    if (router.canGoBack()) router.back();
    else router.replace("/tasks");
  }
  function openProject(projectId: string) {
    originFocus = null;
    // Replacing the detail route leaves its original screen directly beneath the project.
    router.replace({ pathname: "/project/[id]/tasks", params: { id: projectId } });
  }
  return { openTask, closeTask, openProject };
}
