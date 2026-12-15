import { ActivityIndicator } from "react-native";

import { useStackPlayer } from "../../src/features/player/PlayerProvider";
import { TodayScreen } from "../../src/features/today/TodayScreen";

export default function TodayTab() {
  const { date, state } = useStackPlayer();
  if (!state.ready) return <ActivityIndicator />;
  return <TodayScreen key={JSON.stringify([state.accountId, date])} />;
}
