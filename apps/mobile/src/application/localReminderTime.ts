/** Compute the first occurrence on the specified local calendar day. */
export function localReminderTime(now: Date, time: string): number {
  const [hours, minutes] = time.split(":").map(Number) as [number, number];
  const cutoff = new Date(now.getFullYear(), now.getMonth(), now.getDate(), hours, minutes);
  if (cutoff.getHours() === hours && cutoff.getMinutes() === minutes) return +cutoff;
  // The Date constructor advances a skipped time by the size of the gap.
  // Walk to the gap boundary so 02:30 on a 02:00–03:00 jump starts at 03:00.
  const target = hours * 60 + minutes;
  let previous = new Date(+cutoff - 60_000);
  while (
    previous.getDate() === now.getDate() &&
    previous.getHours() * 60 + previous.getMinutes() >= target
  ) {
    cutoff.setTime(+previous);
    previous = new Date(+cutoff - 60_000);
  }
  return +cutoff;
}
