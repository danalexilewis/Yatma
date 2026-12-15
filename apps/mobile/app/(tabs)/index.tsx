import { Redirect, useLocalSearchParams } from "expo-router";

import { HomeScreen } from "../../src/features/home/HomeScreen";

export default function HomeTab() {
  const { taskId, pageId, projectId } = useLocalSearchParams<{
    taskId?: string;
    pageId?: string;
    projectId?: string;
  }>();

  if (taskId || pageId || projectId) {
    return <Redirect href={{ pathname: "/chat", params: { taskId, pageId, projectId } }} />;
  }
  return <HomeScreen />;
}
