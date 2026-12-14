export function formatUtcDateOnly(input: Date) {
  // format date only to en-US date format, without time zone offsetting
  // 2025-11-22T00:00:00.000Z will output 11/22/2025, independently of browser's time zone
  return new Intl.DateTimeFormat('en-US', {
    timeZone: 'UTC',
    day: '2-digit',
    month: '2-digit',
    year: '2-digit',
  }).format(input);
}

export function formatUtcDateOnlyLong(input: Date) {
  // format date only as "Dec 8, 2026", without time zone offsetting
  return new Intl.DateTimeFormat('en-US', {
    timeZone: 'UTC',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(input);
}

export function convertUtcDateToLocalDate(input: Date) {
  return new Date(
    input.getUTCFullYear(),
    input.getUTCMonth(),
    input.getUTCDate(),
    input.getUTCHours(),
    input.getUTCMinutes(),
    input.getUTCSeconds()
  );
}

// DateOnly values arrive as midnight UTC, so "today" is compared as the local
// calendar day at midnight UTC.
export function todayAsDateOnly(now = new Date()) {
  return new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
}

export function isDateOnlyRangeCurrent(
  range: { start?: Date; end?: Date },
  now = new Date()
) {
  const today = todayAsDateOnly(now);

  if (!range.start || range.start > today) return false;

  return !range.end || range.end >= today;
}
