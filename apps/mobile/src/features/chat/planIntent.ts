// Only an in-app tap can submit a command. URLs and reloads cannot replay it.
let pending = false;

export function requestPlanToday() {
  pending = true;
}

export function consumePlanToday() {
  const requested = pending;
  pending = false;
  return requested;
}
