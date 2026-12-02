import { execFileSync } from 'node:child_process';
import { formatAppDate, formatAppTime } from '@/constants/DateFormat';

// Sabbath, November 7, 2026.
const sabbath = new Date(2026, 10, 7, 12);

describe('dates in the app language', () => {
  it('writes Chinese dates out by hand, the same in both scripts', () => {
    for (const language of ['zh', 'zh-cn'] as const) {
      expect(formatAppDate(sabbath, language, { year: true })).toBe('2026年11月7日');
      expect(formatAppDate(sabbath, language, { weekday: true })).toBe('11月7日星期六');
      expect(formatAppDate(sabbath, language)).toBe('11月7日');
      expect(formatAppDate(new Date(2026, 10, 1), language, { weekday: true })).toBe('11月1日星期日');
    }
  });

  it('formats English and Spanish dates with Intl', () => {
    expect(formatAppDate(sabbath, 'en', { year: true })).toBe('November 7, 2026');
    expect(formatAppDate(sabbath, 'en', { weekday: true })).toBe('Saturday, November 7');
    expect(formatAppDate(sabbath, 'es', { year: true })).toBe('7 de noviembre de 2026');
    expect(formatAppDate(sabbath, 'es', { weekday: true })).toBe('sábado, 7 de noviembre');
  });

  it('shortens the month on request, except in Chinese, which has none to shorten', () => {
    expect(formatAppDate(sabbath, 'en', { shortMonth: true })).toBe('Nov 7');
    expect(formatAppDate(sabbath, 'es', { shortMonth: true })).toBe('7 nov');
    expect(formatAppDate(sabbath, 'zh', { shortMonth: true })).toBe('11月7日');
  });

  it('writes times out by hand: 12-hour in English and Chinese, 24-hour in Spanish', () => {
    const afternoon = new Date(2026, 10, 7, 15, 6);
    const morning = new Date(2026, 10, 7, 9, 30);
    const midnight = new Date(2026, 10, 7, 0, 5);
    const noon = new Date(2026, 10, 7, 12, 0);
    expect([afternoon, morning, midnight, noon].map((time) => formatAppTime(time, 'en'))).toEqual([
      '3:06 PM',
      '9:30 AM',
      '12:05 AM',
      '12:00 PM',
    ]);
    for (const language of ['zh', 'zh-cn'] as const) {
      expect([afternoon, morning, midnight].map((time) => formatAppTime(time, language))).toEqual([
        '下午3:06',
        '上午9:30',
        '上午12:05',
      ]);
    }
    expect([afternoon, morning].map((time) => formatAppTime(time, 'es'))).toEqual(['15:06', '09:30']);
  });

  // On Android, Hermes formats Intl dates for zh-TW, zh-CN, and zh-cn in
  // English, which Node, running these tests, doesn't. So app code formats
  // dates through formatAppDate; only an English-only Intl call may stay.
  it('combines year and weekday, and leaves both out by default', () => {
    expect(formatAppDate(sabbath, 'zh', { year: true, weekday: true })).toBe('2026年11月7日星期六');
    expect(formatAppDate(sabbath, 'zh-cn', { year: true, weekday: true })).toBe('2026年11月7日星期六');
    expect(formatAppDate(sabbath, 'en', { year: true, weekday: true })).toBe('Saturday, November 7, 2026');
    expect(formatAppDate(sabbath, 'en')).toBe('November 7');
    expect(formatAppDate(sabbath, 'es')).toBe('7 de noviembre');
    expect(formatAppDate(sabbath, 'es', { year: true, weekday: true })).toBe('sábado, 7 de noviembre de 2026');
  });

  it('never asks Intl for Chinese, which Hermes on Android writes in English', () => {
    const intl = jest.spyOn(Intl, 'DateTimeFormat');
    for (const language of ['zh', 'zh-cn'] as const) {
      formatAppDate(sabbath, language, { year: true, weekday: true });
    }
    expect(intl).not.toHaveBeenCalled();
    formatAppDate(sabbath, 'en');
    expect(intl).toHaveBeenCalledTimes(1);
  });

  it('counts months from 1 and names every Chinese weekday', () => {
    expect(formatAppDate(new Date(2027, 0, 1, 12), 'zh', { year: true })).toBe('2027年1月1日');
    expect(formatAppDate(new Date(2026, 11, 31, 12), 'zh-cn', { year: true })).toBe('2026年12月31日');
    const names = [1, 2, 3, 4, 5, 6, 7].map((day) =>
      formatAppDate(new Date(2026, 10, day, 12), 'zh', { weekday: true }),
    );
    expect(names).toEqual([
      '11月1日星期日',
      '11月2日星期一',
      '11月3日星期二',
      '11月4日星期三',
      '11月5日星期四',
      '11月6日星期五',
      '11月7日星期六',
    ]);
  });

  it('keeps Intl.DateTimeFormat out of app code, except for fixed English', () => {
    let found = '';
    try {
      found = execFileSync(
        'git',
        ['grep', '-n', 'Intl.DateTimeFormat(', '--', 'app', 'components', 'constants', 'features', 'hooks', 'services'],
        { encoding: 'utf8' },
      );
    } catch (error) {
      // git grep exits with 1 when nothing matches.
      if ((error as { status?: number }).status !== 1) throw error;
    }
    const calls = found
      .split('\n')
      .filter(Boolean)
      .filter((line) => !line.startsWith('constants/DateFormat.ts:'))
      .filter((line) => !/Intl\.DateTimeFormat\('en-US'/.test(line));
    expect(calls).toEqual([]);
  });
});
