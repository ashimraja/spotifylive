const PACIFIC = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/Los_Angeles',
  hourCycle: 'h23',
  day: 'numeric',
  hour: 'numeric',
});

const pacificDay = (time: number) => PACIFIC.formatToParts(time).find(p => p.type === 'day')!.value;

/** YouTube resets daily quota at midnight Pacific Time, including across DST changes. */
export function nextPacificMidnight(now: Date): Date {
  const hour = 3_600_000;
  const today = pacificDay(now.getTime());
  // Pacific offsets are whole hours, so its midnight always falls on a UTC hour.
  let time = Math.floor(now.getTime() / hour) * hour + hour;
  while (pacificDay(time) === today) time += hour;
  return new Date(time);
}
