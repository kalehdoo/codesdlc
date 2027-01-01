const DAY = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/;

const pad = (value: number, length = 2) => String(value).padStart(length, "0");

/** The local calendar date, as YYYY-MM-DD. */
export function localDate(now: Date): string {
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/**
 * The local time with its offset. Artifacts are ordered by it, and several can
 * be created within a second, so it includes milliseconds.
 */
export function timestamp(now: Date): string {
  const offset = -now.getTimezoneOffset();
  const size = Math.abs(offset);
  return `${localDate(now)}T${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}.${pad(now.getMilliseconds(), 3)}` +
    `${offset < 0 ? "-" : "+"}${pad(Math.floor(size / 60))}:${pad(size % 60)}`;
}

/** Whether a value is a recorded time, or a date alone as artifacts had before 0.7.0. */
export function isRecordedTime(value: unknown): value is string {
  if (typeof value !== "string" || !(DAY.test(value) || TIME.test(value))) return false;
  const day = new Date(`${value.slice(0, 10)}T00:00:00Z`);
  return !Number.isNaN(day.getTime()) && day.toISOString().startsWith(value.slice(0, 10)) && !Number.isNaN(Date.parse(value));
}

/** A number to order recorded times by. A date alone counts as the moment that day first began anywhere. */
export function timeOrder(value: string | undefined): number {
  if (!value) return 0;
  return Date.parse(DAY.test(value) ? `${value}T00:00:00+14:00` : value);
}

/** Whether `later` was recorded before `earlier`. When either is a date alone, only the days count. */
export function isBefore(later: string, earlier: string): boolean {
  return DAY.test(later) || DAY.test(earlier) ? later.slice(0, 10) < earlier.slice(0, 10) : Date.parse(later) < Date.parse(earlier);
}
