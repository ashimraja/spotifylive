/**
 * Outline of the lit part of a moon. `phase` runs 0 to 1 over a whole cycle:
 * 0 is new, 0.5 full, and the light moves in from the right.
 */
export function moonPath(phase: number, radius: number): string {
  const p = Math.min(1, Math.max(0, phase));
  const waxing = p <= 0.5;
  const lit = waxing ? p * 2 : (1 - p) * 2;
  const inner = (Math.abs(1 - 2 * lit) * radius).toFixed(3);
  const top = `${radius} 0`;
  const bottom = `${radius} ${radius * 2}`;
  // The outer edge follows the lit limb; the inner edge is the day-night line.
  const outerSweep = waxing ? 1 : 0;
  const innerSweep = lit > 0.5 === waxing ? 1 : 0;
  return `M ${top} A ${radius} ${radius} 0 0 ${outerSweep} ${bottom} A ${inner} ${radius} 0 0 ${innerSweep} ${top} Z`;
}

const SYNODIC_MONTH = 29.530588853;
/** New moon of 6 January 2000, 18:14 UTC. */
const REFERENCE_NEW_MOON = Date.UTC(2000, 0, 6, 18, 14) / 86_400_000;

/** Mean phase, accurate to within a day or so, which is enough to draw it. */
export function moonPhase(date: Date): number {
  const cycles = (date.getTime() / 86_400_000 - REFERENCE_NEW_MOON) / SYNODIC_MONTH;
  return cycles - Math.floor(cycles);
}

export function moonName(phase: number): string {
  const names = [
    'New moon',
    'Waxing crescent',
    'First quarter',
    'Waxing gibbous',
    'Full moon',
    'Waning gibbous',
    'Last quarter',
    'Waning crescent',
  ];
  return names[Math.round(phase * 8) % 8]!;
}
