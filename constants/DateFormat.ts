import type { SupportedLanguage } from './LanguageContext';

const CHINESE_WEEKDAYS = ['日', '一', '二', '三', '四', '五', '六'];

/**
 * A date in the app's language, such as "November 7, 2026" or "Saturday,
 * November 7" in English, and 2026年11月7日 or 11月7日星期六 in either Chinese
 * script.
 *
 * Chinese is written out by hand. On Android, Hermes, the app's JavaScript
 * engine, formats Intl dates for zh-TW, zh-CN, and zh-cn in English; only a
 * bare zh comes out in Chinese. Node, which runs the tests, formats them all in
 * Chinese, so no test would notice. Format app dates here rather than with
 * Intl.DateTimeFormat directly; test/date-format.test.ts checks.
 */
export const formatAppDate = (
  date: Date,
  language: SupportedLanguage,
  {
    year = false,
    weekday = false,
    shortMonth = false,
  }: {
    year?: boolean;
    weekday?: boolean;
    /** "Nov 28" rather than "November 28", where room is short; Chinese is the same. */
    shortMonth?: boolean;
  } = {},
) => {
  if (language === 'zh' || language === 'zh-cn') {
    return `${year ? `${date.getFullYear()}年` : ''}${date.getMonth() + 1}月${date.getDate()}日${weekday ? `星期${CHINESE_WEEKDAYS[date.getDay()]}` : ''}`;
  }
  return new Intl.DateTimeFormat(language, {
    weekday: weekday ? 'long' : undefined,
    year: year ? 'numeric' : undefined,
    month: shortMonth ? 'short' : 'long',
    day: 'numeric',
  }).format(date);
};

/**
 * A time of day in the app's language: "3:16 PM" in English, 下午3:16 in
 * either Chinese script, and "15:16" in Spanish. Written out by hand in
 * every language, for the same reason as formatAppDate, and because Intl
 * puts a narrow no-break space before "PM" in some engines and not others.
 */
export const formatAppTime = (date: Date, language: SupportedLanguage) => {
  const hours = date.getHours();
  const minutes = String(date.getMinutes()).padStart(2, '0');
  const twelveHour = hours % 12 || 12;
  if (language === 'zh' || language === 'zh-cn') {
    return `${hours < 12 ? '上午' : '下午'}${twelveHour}:${minutes}`;
  }
  if (language === 'es') return `${String(hours).padStart(2, '0')}:${minutes}`;
  return `${twelveHour}:${minutes} ${hours < 12 ? 'AM' : 'PM'}`;
};
