import { useEffect, useState } from "react";
import { AppState } from "react-native";
import { localPlanningDay } from "../../application/dailyStack";

export function dailyPrompt(now = new Date()) {
  const day = localPlanningDay(now, Intl.DateTimeFormat().resolvedOptions().timeZone);
  return ["What matters today?", "Where shall we start?", "What can wait?"][
    Math.floor(Date.parse(day) / 86400000) % 3
  ]!;
}
export function useDailyPrompt() {
  const [prompt, setPrompt] = useState(() => dailyPrompt());
  useEffect(() => {
    function refresh() {
      setPrompt(dailyPrompt());
    }
    const sub = AppState.addEventListener("change", refresh);
    const timer = setInterval(refresh, 30000);
    return () => {
      clearInterval(timer);
      sub.remove();
    };
  }, []);
  return prompt;
}
