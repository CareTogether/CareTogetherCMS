import { format } from 'date-fns';

// The API sends DateOnly values as "yyyy-MM-dd", which the generated client
// parses as midnight UTC. Formatting that instant in the browser's time zone
// shows the previous day west of UTC, so date-only values must be read from
// their UTC parts.

export function dateOnlyAsLocalDate(dateOnly: Date) {
  return new Date(
    dateOnly.getUTCFullYear(),
    dateOnly.getUTCMonth(),
    dateOnly.getUTCDate()
  );
}

export function formatDateOnly(dateOnly: Date, pattern: string) {
  return format(dateOnlyAsLocalDate(dateOnly), pattern);
}

export function todayAsDateOnly(now = new Date()) {
  return new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
}

type DateOnlyRange = { start?: Date; end?: Date };

export function isDateOnlyRangeCurrent(range: DateOnlyRange, now = new Date()) {
  const today = todayAsDateOnly(now);

  if (!range.start || range.start > today) return false;

  return !range.end || range.end >= today;
}
