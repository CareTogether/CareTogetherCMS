import { describe, expect, it } from 'vitest';
import { timeZoneLabel, timeZoneOptions } from './timeZoneOptions';

describe('timeZoneOptions', () => {
  it('lists United States time zones first, without repeating them', () => {
    const options = timeZoneOptions([
      'Africa/Cairo',
      'America/Chicago',
      'Europe/Lisbon',
    ]);

    expect(options[0]).toEqual({
      id: 'America/New_York',
      group: 'United States',
    });
    expect(options.filter((option) => option.id === 'America/Chicago')).toEqual(
      [{ id: 'America/Chicago', group: 'United States' }]
    );
    expect(options.slice(-2)).toEqual([
      { id: 'Africa/Cairo', group: 'All time zones' },
      { id: 'Europe/Lisbon', group: 'All time zones' },
    ]);
  });

  it('keeps a stored time zone the browser does not list', () => {
    const options = timeZoneOptions(['Europe/Lisbon'], 'Asia/Calcutta');

    expect(options.at(-1)).toEqual({
      id: 'Asia/Calcutta',
      group: 'All time zones',
    });
  });

  it('does not add an empty current value', () => {
    expect(timeZoneOptions([], '')).toHaveLength(7);
  });
});

describe('timeZoneLabel', () => {
  it('shows the readable name and the offset at the given moment', () => {
    const winter = new Date('2026-01-15T12:00:00Z');
    const summer = new Date('2026-07-15T12:00:00Z');

    expect(timeZoneLabel('America/New_York', winter)).toBe(
      'America/New York (GMT-5)'
    );
    expect(timeZoneLabel('America/New_York', summer)).toBe(
      'America/New York (GMT-4)'
    );
  });

  it('falls back to the id for an unknown time zone', () => {
    expect(timeZoneLabel('Not/A_Zone')).toBe('Not/A_Zone');
  });
});
