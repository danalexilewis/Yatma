import { useEffect, useState, type ReactNode } from "react";
import { ScrollView } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { currentFolder } from "../../db/phoneFolder";
import { useTheme } from "../../theme/theme";
import { EmptyState } from "../../ui/EmptyState";
import { TaskFolderSettings } from "./TaskFolderSettings";

/** Require a user-chosen workspace before opening phone screens. */
export function WorkspaceFolderGate({ children }: { readonly children: ReactNode }) {
  const { space } = useTheme();
  const [status, setStatus] = useState<"checking" | "choose" | "ready" | "error">("checking");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    void currentFolder().then(
      (folder) => {
        if (active) setStatus(folder?.layout === "workspace" ? "ready" : "choose");
      },
      () => {
        if (active) setStatus("error");
      },
    );
    return () => {
      active = false;
    };
  }, [attempt]);

  if (status === "ready") return children;
  return (
    <SafeAreaView style={{ flex: 1 }}>
      <ScrollView
        contentContainerStyle={{
          flexGrow: 1,
          justifyContent: "center",
          paddingHorizontal: space.screenX,
          paddingVertical: 28,
        }}
      >
        {status === "choose" ? (
          <TaskFolderSettings onConnected={() => setStatus("ready")} />
        ) : (
          <EmptyState
            message={
              status === "checking"
                ? "Checking your workspace folder…"
                : "Could not open your workspace folder setting."
            }
            actionLabel={status === "error" ? "Retry" : undefined}
            onAction={() => {
              setStatus("checking");
              setAttempt((value) => value + 1);
            }}
          />
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
