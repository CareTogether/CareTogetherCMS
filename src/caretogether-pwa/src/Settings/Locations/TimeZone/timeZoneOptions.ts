const unitedStatesTimeZones = [
  'America/New_York',
  'America/Chicago',
  'America/Denver',
  'America/Phoenix',
  'America/Los_Angeles',
  'America/Anchorage',
  'Pacific/Honolulu',
];

export type TimeZoneOption = { id: string; group: string };

export function timeZoneOptions(
  supportedTimeZones: readonly string[],
  currentTimeZone?: string
): TimeZoneOption[] {
  const unitedStates = unitedStatesTimeZones.map((id) => ({
    id,
    group: 'United States',
  }));
  const others = supportedTimeZones
    .filter((id) => !unitedStatesTimeZones.includes(id))
    .map((id) => ({ id, group: 'All time zones' }));
  const known = [...unitedStates, ...others];
  const currentIsMissing =
    !!currentTimeZone && !known.some((option) => option.id === currentTimeZone);
  return currentIsMissing
    ? [...known, { id: currentTimeZone, group: 'All time zones' }]
    : known;
}

export function timeZoneLabel(id: string, now: Date = new Date()) {
  try {
    const offset = new Intl.DateTimeFormat('en-US', {
      timeZone: id,
      timeZoneName: 'shortOffset',
    })
      .formatToParts(now)
      .find((part) => part.type === 'timeZoneName')?.value;
    return offset ? `${id.replaceAll('_', ' ')} (${offset})` : id;
  } catch (error) {
    if (error instanceof RangeError) return id;
    throw error;
  }
}

export function browserTimeZones(): readonly string[] {
  return Intl.supportedValuesOf('timeZone');
}
