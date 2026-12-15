import { useEffect, useState } from "react";
import { AppState } from "react-native";

import { expectationTimes, replaceExpectationAlerts } from "../../application/expectationReminders";
import { useMorningReviewPreference } from "../../application/morningReviewPreference";
import { useAppStore } from "../../state/atoms";

/** Recheck permissions and device-local time on foreground, even without a journal edit. */
export function ExpectationReminders() {
  const { state } = useAppStore();
  const { value } = useMorningReviewPreference();
  const [resume, setResume] = useState(0);
  const times = value?.expectationAlerts
    ? expectationTimes(state.folded, value.time, Date.now())
    : [];
  const schedule = times.join(",");
  useEffect(() => {
    const subscription = AppState.addEventListener("change", (status) => {
      if (status === "active") setResume((n) => n + 1);
    });
    return () => {
      subscription.remove();
      void replaceExpectationAlerts([]).catch(() => {});
    };
  }, [state.accountId]);
  useEffect(() => {
    if (!value) return;
    // Home still presents due items if native scheduling is unavailable.
    void replaceExpectationAlerts(times).catch(() => {});
  }, [schedule, resume, !!value, state.accountId]);
  return null;
}
