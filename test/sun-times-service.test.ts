import { CHURCH_LATITUDE, CHURCH_LONGITUDE } from '@/constants/ExternalLinks';
import { getSunTimes } from '@/services/SunTimesService';

// U.S. Naval Observatory sunsets for the church, in UTC, to the minute.
const USNO_SUNSETS: [Date, string][] = [
  [new Date(2026, 0, 2), '2026-01-02T21:40:00Z'],
  [new Date(2026, 5, 19), '2026-06-20T00:30:00Z'],
  [new Date(2026, 9, 2), '2026-10-02T22:36:00Z'],
];

describe('sun times service', () => {
  it.each(USNO_SUNSETS)('matches the USNO sunset for %s within a minute', (date, usno) => {
    const times = getSunTimes(CHURCH_LATITUDE, CHURCH_LONGITUDE, date);

    expect(times).not.toBeNull();
    expect(Math.abs(times!.sunset.getTime() - Date.parse(usno))).toBeLessThanOrEqual(60_000);
  });

  it('uses the calendar date, not the time of day', () => {
    const morning = getSunTimes(CHURCH_LATITUDE, CHURCH_LONGITUDE, new Date(2026, 9, 2, 0, 5));
    const night = getSunTimes(CHURCH_LATITUDE, CHURCH_LONGITUDE, new Date(2026, 9, 2, 23, 55));

    expect(night?.sunset.getTime()).toBe(morning?.sunset.getTime());
    expect(morning!.sunrise.getTime()).toBeLessThan(morning!.sunset.getTime());
  });

  it('returns null when the sun does not set', () => {
    expect(getSunTimes(80, 0, new Date(2026, 5, 21))).toBeNull();
  });

  it('returns a sunrise before the sunset, with a daylight length that fits the season', () => {
    const hours = (date: Date) => {
      const times = getSunTimes(CHURCH_LATITUDE, CHURCH_LONGITUDE, date)!;
      return (times.sunset.getTime() - times.sunrise.getTime()) / 3_600_000;
    };
    expect(hours(new Date(2026, 5, 19))).toBeGreaterThan(14.8);
    expect(hours(new Date(2026, 5, 19))).toBeLessThan(15.4);
    expect(hours(new Date(2026, 11, 20))).toBeGreaterThan(9);
    expect(hours(new Date(2026, 11, 20))).toBeLessThan(9.5);
  });

  it('returns null in polar night as well as polar day', () => {
    expect(getSunTimes(80, 0, new Date(2026, 11, 21))).toBeNull();
  });

  it('anchors the date to the location, east and west of Greenwich', () => {
    // Tokyo, October 2: sunset about 17:30 local, 08:30 UTC.
    const tokyo = getSunTimes(35.68, 139.69, new Date(2026, 9, 2))!;
    expect(Math.abs(tokyo.sunset.getTime() - Date.parse('2026-10-02T08:30:00Z'))).toBeLessThan(10 * 60_000);
    // Los Angeles, October 2: sunset about 18:35 local PDT, 01:35 UTC the next day.
    const la = getSunTimes(34.05, -118.24, new Date(2026, 9, 2))!;
    expect(Math.abs(la.sunset.getTime() - Date.parse('2026-10-03T01:35:00Z'))).toBeLessThan(10 * 60_000);
  });
});
