import HELLOAO_VERSE_LIST from '@/assets/verse-of-the-day/verses.json';

/**
 * The verse of the day (#858): one verse or short passage, the same for every
 * language and every reader on a given day. A new verse starts at 6 AM local
 * time, so someone reading before dawn still sees the previous day's verse.
 *
 * - **Most days:** the verse HelloAO's Verse of the Day Convention picks from
 *   its curated list (assets/verse-of-the-day, MIT License), so the app shows
 *   the same verse as every other app that follows it. On 11 of its 14
 *   Christian holidays, such as Christmas and Resurrection Sunday, that's one
 *   of the holiday's verses; the other three (HOLIDAYS_NOT_KEPT) get an
 *   ordinary day's verse.
 * - **The Sabbath:** one of the church's own picks (SABBATH_VERSES), since
 *   HelloAO's list has no verse on the Sabbath and few on the Second Coming.
 *   A holiday the church keeps that falls on a Saturday keeps its holiday verse.
 * - **Fallback:** the app's own list (VERSES_OF_THE_DAY), as before #858, on
 *   a day whose verse a Bible lacks.
 *
 * Everything ships with the app, so the verse needs no network.
 * test/verse-of-the-day.test.ts checks the lists and the Convention.
 */
export interface VerseReference {
  bookId: string;
  chapter: number;
  verse: number;
  /** The passage's last verse, for a passage of two or three verses. */
  endVerse?: number;
}

/**
 * The app's own list, the verse of the day before #858 and now its fallback.
 *
 * A verse drawn at random from the whole Bible often makes little sense on
 * its own, such as a genealogy or half a sentence, so the list holds verses
 * that read well alone in every translation the home page uses. Keep it in
 * Bible order; the day steps through it with a stride, so consecutive days
 * come from different books, and every verse appears once before any repeats.
 */
export const VERSES_OF_THE_DAY: readonly string[] = [
  // Law and history
  'GEN 1:1', 'GEN 1:27', 'GEN 2:3', 'GEN 28:15', 'GEN 50:20', 'EXO 14:14', 'EXO 15:2',
  'EXO 20:8', 'EXO 20:11', 'NUM 23:19', 'DEU 6:5', 'DEU 7:9', 'DEU 31:6', 'DEU 31:8',
  'DEU 33:27', 'JOS 1:9', 'JOS 24:15', '1SA 16:7', '2SA 22:31', '1CH 16:11', '1CH 16:34',
  '2CH 16:9', 'JOB 19:25', 'JOB 23:10', 'JOB 42:2',
  // Psalms
  'PSA 3:3', 'PSA 4:8', 'PSA 5:3', 'PSA 9:10', 'PSA 16:8', 'PSA 16:11', 'PSA 18:1',
  'PSA 18:2', 'PSA 18:30', 'PSA 19:1', 'PSA 19:14', 'PSA 20:7', 'PSA 23:1', 'PSA 23:4',
  'PSA 23:6', 'PSA 25:4', 'PSA 27:1', 'PSA 27:14', 'PSA 28:7', 'PSA 29:11', 'PSA 30:5',
  'PSA 31:24', 'PSA 32:8', 'PSA 33:4', 'PSA 34:1', 'PSA 34:4', 'PSA 34:8', 'PSA 34:18',
  'PSA 36:5', 'PSA 37:4', 'PSA 37:5', 'PSA 37:7', 'PSA 40:1', 'PSA 42:11', 'PSA 46:1',
  'PSA 46:10', 'PSA 48:14', 'PSA 51:10', 'PSA 55:22', 'PSA 56:3', 'PSA 57:10', 'PSA 59:16',
  'PSA 62:1', 'PSA 62:8', 'PSA 63:1', 'PSA 68:19', 'PSA 71:5', 'PSA 73:26', 'PSA 84:10',
  'PSA 84:11', 'PSA 86:5', 'PSA 86:11', 'PSA 86:15', 'PSA 89:1', 'PSA 90:12', 'PSA 91:1',
  'PSA 91:2', 'PSA 91:11', 'PSA 94:19', 'PSA 95:6', 'PSA 96:1', 'PSA 100:4', 'PSA 100:5',
  'PSA 103:1', 'PSA 103:12', 'PSA 107:1', 'PSA 111:10', 'PSA 113:3', 'PSA 116:1',
  'PSA 118:6', 'PSA 118:24', 'PSA 119:11', 'PSA 119:18', 'PSA 119:50', 'PSA 119:105',
  'PSA 119:114', 'PSA 119:165', 'PSA 121:1', 'PSA 121:2', 'PSA 121:8', 'PSA 124:8',
  'PSA 126:5', 'PSA 130:5', 'PSA 133:1', 'PSA 136:1', 'PSA 138:8', 'PSA 139:14',
  'PSA 143:8', 'PSA 145:3', 'PSA 145:8', 'PSA 145:9', 'PSA 145:18', 'PSA 147:3',
  'PSA 150:6',
  // Wisdom
  'PRO 3:9', 'PRO 4:23', 'PRO 11:25', 'PRO 12:25', 'PRO 14:26', 'PRO 15:1',
  'PRO 16:3', 'PRO 16:9', 'PRO 16:24', 'PRO 17:17', 'PRO 17:22', 'PRO 18:10', 'PRO 19:21',
  'PRO 22:6', 'PRO 27:17', 'PRO 30:5', 'PRO 31:30', 'ECC 3:1', 'ECC 3:11', 'ECC 4:9',
  'ECC 12:13',
  // Prophets
  'ISA 1:18', 'ISA 9:6', 'ISA 12:2', 'ISA 26:3', 'ISA 35:4', 'ISA 40:8', 'ISA 40:11',
  'ISA 40:29', 'ISA 40:31', 'ISA 41:10', 'ISA 41:13', 'ISA 43:2', 'ISA 43:19', 'ISA 46:4',
  'ISA 49:16', 'ISA 53:5', 'ISA 53:6', 'ISA 54:10', 'ISA 55:6', 'ISA 55:8', 'ISA 60:1',
  'ISA 64:8', 'ISA 65:24', 'ISA 66:13', 'JER 17:7', 'JER 29:11', 'JER 29:13', 'JER 31:3',
  'JER 32:17', 'JER 32:27', 'JER 33:3', 'LAM 3:22', 'LAM 3:23', 'LAM 3:25', 'EZK 36:26',
  'MIC 6:8', 'NAM 1:7', 'HAB 3:19', 'ZEP 3:17', 'MAL 3:6', 'MAL 3:10',
  // Gospels
  'MAT 5:3', 'MAT 5:4', 'MAT 5:5', 'MAT 5:6', 'MAT 5:7', 'MAT 5:8', 'MAT 5:9', 'MAT 5:14',
  'MAT 5:16', 'MAT 6:21', 'MAT 6:26', 'MAT 6:33', 'MAT 6:34', 'MAT 7:7', 'MAT 7:12',
  'MAT 11:28', 'MAT 11:29', 'MAT 16:26', 'MAT 18:20', 'MAT 19:26',
  'MAT 24:44', 'MRK 2:27', 'MRK 9:23', 'MRK 10:27', 'MRK 10:45', 'MRK 11:24', 'MRK 12:30',
  'LUK 1:37', 'LUK 2:11', 'LUK 6:31', 'LUK 6:38', 'LUK 11:9', 'LUK 12:32', 'LUK 15:7',
  'LUK 19:10', 'JHN 1:1', 'JHN 1:14', 'JHN 3:16', 'JHN 3:17', 'JHN 4:24', 'JHN 6:35',
  'JHN 8:12', 'JHN 8:32', 'JHN 10:10', 'JHN 10:11', 'JHN 10:27', 'JHN 11:25', 'JHN 13:34',
  'JHN 13:35', 'JHN 14:1', 'JHN 14:2', 'JHN 14:3', 'JHN 14:6', 'JHN 14:15', 'JHN 14:27',
  'JHN 15:5', 'JHN 15:12', 'JHN 15:13', 'JHN 16:33', 'JHN 17:17', 'JHN 20:29',
  // Acts and letters
  'ACT 1:8', 'ACT 2:38', 'ACT 4:12', 'ACT 16:31', 'ACT 17:28', 'ROM 1:16', 'ROM 5:8',
  'ROM 6:23', 'ROM 8:1', 'ROM 8:18', 'ROM 8:28', 'ROM 8:31', 'ROM 10:17', 'ROM 12:1',
  'ROM 12:2', 'ROM 12:10', 'ROM 12:12', 'ROM 12:21', 'ROM 13:8', 'ROM 15:13', '1CO 2:9',
  '1CO 10:13', '1CO 10:31', '1CO 13:7', '1CO 13:8', '1CO 13:13', '1CO 15:57', '1CO 15:58',
  '1CO 16:13', '1CO 16:14', '2CO 4:16', '2CO 5:7', '2CO 5:17', '2CO 9:7', '2CO 12:9',
  'GAL 2:20', 'GAL 5:1', 'GAL 6:2', 'GAL 6:9', 'EPH 2:10', 'EPH 4:32', 'EPH 6:10',
  'PHP 1:21', 'PHP 2:3', 'PHP 3:14', 'PHP 4:4', 'PHP 4:6', 'PHP 4:7', 'PHP 4:8',
  'PHP 4:13', 'PHP 4:19', 'COL 3:2', 'COL 3:12', 'COL 3:13', 'COL 3:15', '1TH 4:16',
  '1TH 5:11', '1TH 5:18', '1TH 5:24', '2TH 3:3', '2TH 3:16', '1TI 4:12', '1TI 6:6',
  '2TI 1:7', '2TI 4:7', 'TIT 3:5', 'HEB 4:9', 'HEB 4:12', 'HEB 4:16',   'HEB 10:23', 'HEB 10:24', 'HEB 11:1', 'HEB 11:6', 'HEB 12:2', 'HEB 13:5', 'HEB 13:8',
  'JAS 1:5', 'JAS 1:12', 'JAS 1:17', 'JAS 1:22', 'JAS 4:7', 'JAS 4:8', 'JAS 5:16',
  '1PE 2:9', '1PE 4:8', '1PE 5:6', '1PE 5:7', '2PE 3:9', '2PE 3:18', '1JN 1:9', '1JN 3:1',
  '1JN 3:18', '1JN 4:7', '1JN 4:8', '1JN 4:18', '1JN 4:19', '1JN 5:14', '3JN 1:2',
  'REV 1:8', 'REV 3:11', 'REV 3:20', 'REV 4:11', 'REV 14:7', 'REV 14:12', 'REV 21:4',
  'REV 21:5', 'REV 22:12', 'REV 22:20',
];

/**
 * The church's picks for the Sabbath, in Bible order: the app's own verses
 * that HelloAO's list lacks, among them the Sabbath, the Second Coming,
 * creation, the three angels' messages and health, and more on the Sabbath
 * and the Second Coming. None is in HelloAO's list, so no verse shows twice
 * in a year, and there are at least 53, one for every Saturday of a year.
 * Each reads well alone in the BSB, CUV, CUVS and RVR 1909, checked against
 * Bible Hub's texts of all four.
 *
 * Left out on purpose: DEU 33:27, which ends "Destroy him!"; 2CH 16:9, which
 * ends with a prophet's rebuke of King Asa; 1CO 13:8, whose "prophecies will
 * cease" is answered only in verse 10; and 1TH 4:17 alone, whose "After that
 * … with them" needs verse 16, so the two are one passage.
 */
export const SABBATH_VERSES: readonly string[] = [
  'GEN 1:27', 'GEN 2:2', 'GEN 2:3', 'EXO 20:8', 'EXO 20:11', 'LEV 23:3', 'DEU 5:12',
  'PSA 18:1', 'PSA 18:30', 'PSA 33:4', 'PSA 33:6', 'PSA 57:10', 'PSA 86:15', 'PSA 91:11',
  'PSA 92:4', 'PSA 111:10', 'PSA 119:18', 'PSA 124:8', 'PSA 138:8', 'PSA 145:3',
  'PSA 145:8', 'PRO 3:7-8', 'PRO 3:9', 'PRO 14:26', 'ISA 25:9', 'ISA 53:6', 'ISA 66:13',
  'ISA 66:23', 'JER 32:27', 'EZK 20:12', 'MAL 3:6', 'MAT 5:3', 'MAT 5:5', 'MAT 7:12',
  'MAT 16:26', 'MAT 24:44', 'MRK 2:27', 'MRK 2:28', 'MRK 10:27', 'MRK 12:30', 'LUK 11:9',
  'LUK 12:32', 'JHN 17:17', '1CO 15:51-52', '1TH 4:16-17', '2TI 4:8', 'HEB 4:9', 'JAS 5:8',
  '2PE 3:13', '1JN 3:2', '1JN 4:8', '3JN 1:2', 'REV 1:7', 'REV 3:11', 'REV 14:6-7',
  'REV 14:12', 'REV 22:12',
];

/**
 * HelloAO's holidays the church doesn't keep: All Hallows' Eve, All Saints'
 * Day and Ash Wednesday. On these days the app shows the day's ordinary
 * verse, or a Sabbath pick on a Saturday. Their verses still stay out of the
 * ordinary days, as the Convention has it, so every other day keeps the same
 * verse as other apps.
 */
export const HOLIDAYS_NOT_KEPT: readonly string[] = ['all-hallows-eve', 'all-saints-day', 'ash-wednesday'];

/**
 * HelloAO's holidays as the app keeps them: one it doesn't keep stays in the
 * list, so its verses stay out of the ordinary days, but with no date, so no
 * day is that holiday.
 */
export function getKeptHolidays(holidays: readonly ConventionHoliday[]): ConventionHoliday[] {
  return holidays.map((holiday) =>
    HOLIDAYS_NOT_KEPT.includes(holiday.id) ? { id: holiday.id, name: holiday.name } : holiday,
  );
}

/** A verse in HelloAO's list (DatasetCategorizedVerse in its docs). */
export interface ConventionVerse {
  /** The USFM book ID, such as `JHN`. */
  book: string;
  chapter: number;
  verse: number;
  endVerse?: number;
  categories: readonly string[];
  /** The first year the verse is in use. */
  addedIn?: number | null;
  /** The first year the verse is no longer in use. */
  removedIn?: number | null;
}

/** A holiday in HelloAO's list: a fixed date, or its dates year by year. */
export interface ConventionHoliday {
  id: string;
  name?: string;
  month?: number;
  day?: number;
  /** `YYYY-MM-DD`, in order, precomputed by HelloAO. */
  dates?: readonly string[];
}

export interface ConventionVerseList {
  dataset: { id: string; sha256?: string; licenseUrl?: string; licenseNotes?: string };
  verses: readonly ConventionVerse[];
  holidays: readonly ConventionHoliday[];
}

/** HelloAO's list as it ships with the app; scripts/update-verse-of-the-day.mjs refreshes it. */
export const HELLOAO_VERSES_OF_THE_DAY = HELLOAO_VERSE_LIST as ConventionVerseList;

/** A calendar date; month 1 is January. */
export interface CalendarDate {
  year: number;
  month: number;
  day: number;
}

const REFERENCE = /^([1-3]?[A-Z]{2,3}) (\d+):(\d+)(?:-(\d+))?$/;

/** `JHN 3:16`, or `PRO 3:5-6` for a passage. */
export function formatVerseReference({ bookId, chapter, verse, endVerse }: VerseReference): string {
  return `${bookId} ${chapter}:${verse}${endVerse ? `-${endVerse}` : ''}`;
}

const isLeapYear = (year: number) => (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
const DAYS_BEFORE_MONTH = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];

/** The Convention's day of the year: 0 for January 1st, in the proleptic Gregorian calendar. */
export function getDayOfYear({ year, month, day }: CalendarDate): number {
  return DAYS_BEFORE_MONTH[month - 1] + (month > 2 && isLeapYear(year) ? 1 : 0) + day - 1;
}

const utf8Bytes = (text: string): number[] => {
  const bytes: number[] = [];
  for (const character of text) {
    const code = character.codePointAt(0) as number;
    if (code < 0x80) bytes.push(code);
    else if (code < 0x800) bytes.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f));
    else if (code < 0x10000) {
      bytes.push(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f));
    } else {
      bytes.push(
        0xf0 | (code >> 18),
        0x80 | ((code >> 12) & 0x3f),
        0x80 | ((code >> 6) & 0x3f),
        0x80 | (code & 0x3f),
      );
    }
  }
  return bytes;
};

/** The Convention's sort key: 32-bit FNV-1a over the key's UTF-8 bytes, mixed with MurmurHash3's fmix32. */
export function hashConventionKey(key: string): number {
  let hash = 0x811c9dc5;
  for (const byte of utf8Bytes(key)) {
    hash ^= byte;
    hash = Math.imul(hash, 0x01000193);
  }
  hash ^= hash >>> 16;
  hash = Math.imul(hash, 0x85ebca6b);
  hash ^= hash >>> 13;
  hash = Math.imul(hash, 0xc2b2ae35);
  hash ^= hash >>> 16;
  return hash >>> 0;
}

/** The Convention's pick: the candidates sorted by the hash of `{prefix}|{book} {chapter}:{verse}`, at the position. */
function pickByKey<T extends { book: string; chapter: number; verse: number }>(
  candidates: readonly T[],
  prefix: string,
  position: number,
): T | null {
  if (candidates.length === 0) return null;
  const keyed = candidates
    .map((verse) => {
      const key = `${prefix}|${verse.book} ${verse.chapter}:${verse.verse}`;
      return { hash: hashConventionKey(key), key, verse };
    })
    .sort((a, b) => a.hash - b.hash || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
  const n = keyed.length;
  return keyed[((position % n) + n) % n].verse;
}

const isInUse = (verse: ConventionVerse, year: number) =>
  (verse.addedIn == null || verse.addedIn <= year) && (verse.removedIn == null || year < verse.removedIn);

const formatCalendarDate = ({ year, month, day }: CalendarDate) =>
  `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;

/** The Convention's pick, and the holiday it was for, if any. */
function chooseByConvention(
  verses: readonly ConventionVerse[],
  holidays: readonly ConventionHoliday[],
  date: CalendarDate,
  seed: string,
  category: string | null,
): { verse: ConventionVerse | null; holiday: string | null } {
  const { year } = date;
  const day = getDayOfYear(date);
  const inUse = verses.filter((verse) => isInUse(verse, year));

  if (category !== null) {
    return {
      verse: pickByKey(inUse.filter((v) => v.categories.includes(category)), `${seed}|${year}`, day),
      holiday: null,
    };
  }

  const dateText = formatCalendarDate(date);
  const holiday = holidays.find(
    (h) => (h.month === date.month && h.day === date.day) || h.dates?.includes(dateText),
  );
  if (holiday) {
    const holidayVerses = inUse.filter((v) => v.categories.includes(holiday.id));
    if (holidayVerses.length > 0) {
      let position = year;
      if (holiday.dates) {
        const datesInYear = holiday.dates.filter((d) => d.startsWith(`${dateText.slice(0, 4)}-`));
        position = year * datesInYear.length + datesInYear.filter((d) => d < dateText).length;
      }
      return { verse: pickByKey(holidayVerses, `${seed}|${holiday.id}`, position), holiday: holiday.id };
    }
  }

  const holidayIds = new Set(holidays.map((h) => h.id));
  return {
    verse: pickByKey(
      inUse.filter((v) => !v.categories.some((c) => holidayIds.has(c))),
      `${seed}|${year}`,
      day,
    ),
    holiday: null,
  };
}

/**
 * HelloAO's Verse of the Day Convention
 * (https://bible.helloao.org/docs/reference/datasets/verse-of-the-day-convention.html):
 * the same date (and seed) gives the same verse in every app that follows it,
 * with no repeats within a year, and a holiday's verse on its holiday.
 */
export function pickConventionVerse(
  verses: readonly ConventionVerse[],
  holidays: readonly ConventionHoliday[],
  date: CalendarDate,
  { seed = '', category = null }: { seed?: string; category?: string | null } = {},
): ConventionVerse | null {
  return chooseByConvention(verses, holidays, date, seed, category).verse;
}

const toVerseReference = ({ book, chapter, verse, endVerse }: ConventionVerse): VerseReference =>
  endVerse ? { bookId: book, chapter, verse, endVerse } : { bookId: book, chapter, verse };

const SABBATH_CANDIDATES = SABBATH_VERSES.map((reference) => {
  const { bookId, chapter, verse, endVerse } = parseVerseReference(reference);
  return { book: bookId, chapter, verse, endVerse, categories: ['sabbath'] } as ConventionVerse;
});

// Double quotation marks only: a single closing mark is also an apostrophe.
const QUOTE_PAIRS: ReadonlyArray<readonly [string, string]> = [
  ['“', '”'],
  ['「', '」'],
  ['『', '』'],
];

/**
 * A quotation can span several verses, so a verse shown alone can close a
 * quote it never opened, or open one it never closes. A quote that began in
 * an earlier verse loses its closing mark when the verse ends on it, or else
 * gets an opening mark at the start; a quote that continues into a later
 * verse loses its opening mark when the verse starts with it, or else gets a
 * closing mark at the end. The words are unchanged.
 */
export function balanceQuotationMarks(text: string): string {
  let result = text.trim();
  for (const [open, close] of QUOTE_PAIRS) {
    const count = (mark: string) => result.split(mark).length - 1;
    if (count(close) > count(open)) {
      result = result.endsWith(close) ? result.slice(0, -close.length).trimEnd() : open + result;
    }
    if (count(open) > count(close)) {
      result = result.startsWith(open) ? result.slice(open.length).trimStart() : result + close;
    }
  }
  return result;
}

/** Reads `JHN 3:16`, or `PRO 3:5-6` for a passage. */
export function parseVerseReference(reference: string): VerseReference {
  const match = REFERENCE.exec(reference);
  if (!match) throw new Error(`Not a verse reference: ${reference}`);
  const parsed: VerseReference = { bookId: match[1], chapter: Number(match[2]), verse: Number(match[3]) };
  if (match[4]) parsed.endVerse = Number(match[4]);
  return parsed;
}

/** The local day a verse belongs to: before 6 AM, it's still the previous day. */
export function getVerseOfTheDayDate(now: Date): Date {
  const day = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (now.getHours() < 6) day.setDate(day.getDate() - 1);
  return day;
}

/** Identifies the verse's day, such as `2026-9-29`, for caching its text. */
export function getVerseOfTheDayDateKey(now: Date): string {
  const day = getVerseOfTheDayDate(now);
  return `${day.getFullYear()}-${day.getMonth() + 1}-${day.getDate()}`;
}

const greatestCommonDivisor = (a: number, b: number): number =>
  b === 0 ? a : greatestCommonDivisor(b, a % b);

/**
 * How far the day moves through the list. It shares no factor with the
 * list's length, so a full cycle visits every verse once.
 */
export function getVerseOfTheDayStride(length: number): number {
  let stride = 97;
  while (greatestCommonDivisor(stride, length) !== 1) stride += 1;
  return stride;
}

/** The app's own list's verse for the day, as before #858: its fallback. */
export function getCuratedVerseOfTheDay(
  now: Date = new Date(),
  references: readonly string[] = VERSES_OF_THE_DAY,
): VerseReference {
  const day = getVerseOfTheDayDate(now);
  // Whole days since 1970-01-01 for the local date, unaffected by time zones
  // and daylight saving time.
  const dayNumber = Math.round(
    Date.UTC(day.getFullYear(), day.getMonth(), day.getDate()) / 86_400_000,
  );
  const index = (dayNumber * getVerseOfTheDayStride(references.length)) % references.length;
  return parseVerseReference(references[index]);
}

/**
 * The verse of the day: on the Sabbath, one of the church's picks; on other
 * days, and on a holiday the church keeps that falls on the Sabbath, HelloAO's
 * Convention's. On a holiday it doesn't keep, it's the Convention's verse for
 * an ordinary day, which no other day of the year shows.
 *
 * The Sabbath's pick follows the Convention's method with its own seed,
 * `sabbath`: each year shuffles SABBATH_VERSES, and the year's Saturdays walk
 * through them in order, so none repeats within a year.
 */
export function getVerseOfTheDay(
  now: Date = new Date(),
  list: ConventionVerseList = HELLOAO_VERSES_OF_THE_DAY,
): VerseReference {
  const day = getVerseOfTheDayDate(now);
  const date = { year: day.getFullYear(), month: day.getMonth() + 1, day: day.getDate() };
  const choice = chooseByConvention(list.verses, getKeptHolidays(list.holidays), date, '', null);
  if (day.getDay() === 6 && !choice.holiday) {
    const sabbath = pickByKey(
      SABBATH_CANDIDATES,
      `sabbath|${date.year}`,
      Math.floor(getDayOfYear(date) / 7),
    );
    if (sabbath) return toVerseReference(sabbath);
  }
  return choice.verse ? toVerseReference(choice.verse) : getCuratedVerseOfTheDay(now);
}

/**
 * The day's verse, then the app's own list's for the same day, for a Bible
 * that lacks the first. HelloAO numbers verses as the BSB does, and every
 * verse in its list was in all four of the app's Bibles when it shipped.
 */
export function getVerseOfTheDayChoices(now: Date = new Date()): VerseReference[] {
  const choices = [getVerseOfTheDay(now), getCuratedVerseOfTheDay(now)];
  const [first, second] = choices.map(formatVerseReference);
  return first === second ? choices.slice(0, 1) : choices;
}

/**
 * Identifies the lists the verses come from, so a copy of a day's verse saved
 * by an earlier version of the app, or before a refresh of HelloAO's list,
 * isn't shown for the same day.
 */
export const VERSE_OF_THE_DAY_EDITION = hashConventionKey(
  [
    HELLOAO_VERSES_OF_THE_DAY.dataset.sha256 ?? JSON.stringify(HELLOAO_VERSES_OF_THE_DAY.verses),
    SABBATH_VERSES.join(','),
    HOLIDAYS_NOT_KEPT.join(','),
    VERSES_OF_THE_DAY.join(','),
  ].join('\n'),
).toString(16);
