import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { BIBLE_BOOK_NAMES, parseScriptureReference } from '@/services/BibleService';
import * as BibleService from '@/services/BibleService';
import {
  type CalendarDate,
  type ConventionHoliday,
  type ConventionVerse,
  formatVerseReference,
  getCuratedVerseOfTheDay,
  getDayOfYear,
  getKeptHolidays,
  getVerseOfTheDay,
  getVerseOfTheDayChoices,
  getVerseOfTheDayDateKey,
  getVerseOfTheDayStride,
  HELLOAO_VERSES_OF_THE_DAY,
  hashConventionKey,
  HOLIDAYS_NOT_KEPT,
  pickConventionVerse,
  parseVerseReference,
  SABBATH_VERSES,
  VERSES_OF_THE_DAY,
  balanceQuotationMarks,
  type VerseReference,
} from '@/services/VerseOfTheDay';
import {
  loadTodaysVerse,
  loadVerseOfTheDayText,
  VERSE_OF_THE_DAY_NUMBERING,
} from '@/services/VerseOfTheDayText';

const bookOrder = Object.keys(BIBLE_BOOK_NAMES);
const TRANSLATIONS = BibleService.SUPPORTED_TRANSLATIONS.map((t) => t.id);
const { verses: HELLOAO_VERSES, holidays: HELLOAO_HOLIDAYS } = HELLOAO_VERSES_OF_THE_DAY;
const HOLIDAY_IDS = new Set(HELLOAO_HOLIDAYS.map((h) => h.id));

const date = (text: string): CalendarDate => {
  const [year, month, day] = text.split('-').map(Number);
  return { year, month, day };
};
const shown = (verse: ConventionVerse | null) =>
  verse ? `${verse.book} ${verse.chapter}:${verse.verse}${verse.endVerse ? `-${verse.endVerse}` : ''}` : null;
const isSaturday = (day: Date) => day.getDay() === 6;
const inBibleOrder = (references: VerseReference[]) => {
  const position = (ref: VerseReference) => [bookOrder.indexOf(ref.bookId), ref.chapter, ref.verse];
  return [...references].sort((a, b) => {
    const [x, y] = [position(a), position(b)];
    return x[0] - y[0] || x[1] - y[1] || x[2] - y[2];
  });
};
const versesOf = ({ bookId, chapter, verse, endVerse }: VerseReference) =>
  Array.from({ length: (endVerse ?? verse) - verse + 1 }, (_, i) => `${bookId} ${chapter}:${verse + i}`);

// HelloAO's own test values, from the Verse of the Day Convention
// (https://bible.helloao.org/docs/reference/datasets/verse-of-the-day-convention.html#test-vectors).
describe('HelloAO’s Verse of the Day Convention', () => {
  it.each([
    ['', 2872998923],
    ['a', 444641715],
    ['|2026|JHN 3:16', 1930190452],
    ['my-app|2026|PSA 23:1', 2020168843],
    ['é|1|GEN 1:1', 3677064616],
  ])('hashes %j to %d', (key, hash) => {
    expect(hashConventionKey(key)).toBe(hash);
  });

  it.each([
    ['2026-01-01', 0],
    ['2026-12-31', 364],
    ['2028-02-29', 59],
    ['2028-12-31', 365],
    ['1900-12-31', 364],
    ['2000-12-31', 365],
    ['0001-03-01', 59],
    ['9999-12-31', 364],
  ])('counts %s as day %d of its year', (text, day) => {
    expect(getDayOfYear(date(text))).toBe(day);
  });

  const SMALL_LIST: ConventionVerse[] = [
    { book: 'GEN', chapter: 1, verse: 1, categories: ['praise'] },
    { book: 'PSA', chapter: 23, verse: 1, categories: ['comfort', 'provision'] },
    { book: 'PRO', chapter: 3, verse: 5, endVerse: 6, categories: ['faith', 'guidance'] },
    { book: 'ISA', chapter: 40, verse: 31, categories: ['strength', 'hope'] },
    { book: 'JHN', chapter: 3, verse: 16, categories: ['love', 'salvation'] },
    { book: 'ROM', chapter: 8, verse: 28, categories: ['hope'], removedIn: 2027 },
    { book: 'PHP', chapter: 4, verse: 13, categories: ['strength'] },
    { book: '1JN', chapter: 4, verse: 19, categories: ['love'], addedIn: 2027 },
    { book: 'LUK', chapter: 2, verse: 7, categories: ['christmas'] },
    { book: 'LUK', chapter: 2, verse: 10, endVerse: 11, categories: ['christmas'] },
    { book: 'MAT', chapter: 1, verse: 23, categories: ['christmas'], addedIn: 2027 },
    { book: 'MAT', chapter: 28, verse: 6, categories: ['resurrection-sunday'] },
    { book: 'ACT', chapter: 2, verse: 24, categories: ['post-resurrection-sunday'] },
    { book: 'ROM', chapter: 6, verse: 9, categories: ['post-resurrection-sunday'] },
    { book: '1CO', chapter: 15, verse: 20, categories: ['post-resurrection-sunday'] },
    { book: '1TH', chapter: 4, verse: 14, categories: ['post-resurrection-sunday'] },
  ];
  const SMALL_HOLIDAYS: ConventionHoliday[] = [
    { id: 'christmas-eve', month: 12, day: 24 },
    { id: 'christmas', month: 12, day: 25 },
    { id: 'resurrection-sunday', dates: ['2026-04-05', '2027-03-28'] },
    {
      id: 'post-resurrection-sunday',
      dates: ['2026-04-06', '2026-04-07', '2026-04-08', '2027-03-29', '2027-03-30', '2027-03-31'],
    },
  ];

  it.each([
    ['2026-01-01', '', null, 'PSA 23:1'],
    ['2026-01-02', '', null, 'ROM 8:28'],
    ['2026-03-15', '', null, 'JHN 3:16'],
    ['2026-12-31', '', null, 'PSA 23:1'],
    ['2027-01-01', '', null, 'JHN 3:16'],
    ['2027-06-30', '', null, 'PRO 3:5-6'],
    ['2028-02-29', '', null, 'PRO 3:5-6'],
    ['2028-12-31', '', null, 'PSA 23:1'],
    ['1969-12-31', '', null, 'PRO 3:5-6'],
    ['0001-01-01', '', null, 'ISA 40:31'],
    ['2026-01-01', 'my-app', null, 'ISA 40:31'],
    ['2027-01-01', 'my-app', null, 'PHP 4:13'],
    ['2026-01-01', '', 'hope', 'ROM 8:28'],
    ['2027-01-01', '', 'hope', 'ISA 40:31'],
    ['2027-01-01', '', 'joy', null],
    ['2026-12-25', '', null, 'LUK 2:10-11'],
    ['2027-12-25', '', null, 'LUK 2:7'],
    ['2028-12-25', '', null, 'LUK 2:10-11'],
    ['2029-12-25', '', null, 'MAT 1:23'],
    ['2026-12-25', 'my-app', null, 'LUK 2:10-11'],
    ['2026-04-05', '', null, 'MAT 28:6'],
    ['2027-03-28', '', null, 'MAT 28:6'],
    ['2028-04-16', '', null, 'PSA 23:1'],
    ['2026-12-24', '', null, 'PSA 23:1'],
    ['2026-07-01', '', 'christmas', 'LUK 2:7'],
    ['2026-04-06', '', null, '1CO 15:20'],
    ['2026-04-07', '', null, 'ACT 2:24'],
    ['2026-04-08', '', null, '1TH 4:14'],
    ['2026-04-09', '', null, 'PSA 23:1'],
    ['2027-03-29', '', null, 'ROM 6:9'],
    ['2027-03-30', '', null, '1CO 15:20'],
    ['2027-03-31', '', null, 'ACT 2:24'],
  ])('picks from its small list on %s (seed %j, category %j): %s', (text, seed, category, expected) => {
    expect(shown(pickConventionVerse(SMALL_LIST, SMALL_HOLIDAYS, date(text), { seed, category }))).toBe(expected);
  });

  it.each([
    ['2026-01-01', 'PSA 32:1'],
    ['2026-04-03', 'LUK 23:33'],
    ['2026-04-05', 'MAT 28:9'],
    ['2026-04-06', 'REV 1:17-18'],
    ['2026-06-15', 'EST 4:14'],
    ['2026-10-28', 'PSA 136:1'],
    ['2026-10-31', 'EPH 5:8'],
    ['2026-11-29', 'MAL 3:1'],
    ['2026-12-24', 'MAT 1:21'],
    ['2026-12-25', 'ISA 9:6'],
    ['2026-12-31', 'EZK 36:26'],
  ])('picks from the list the app ships on %s: %s', (text, expected) => {
    expect(shown(pickConventionVerse(HELLOAO_VERSES, HELLOAO_HOLIDAYS, date(text)))).toBe(expected);
  });
});

describe('HelloAO’s list as the app ships it', () => {
  it('is HelloAO’s MIT-licensed list, one verse to a line, as scripts/update-verse-of-the-day.mjs writes it', () => {
    const bundled = readFileSync(join(process.cwd(), 'assets/verse-of-the-day/verses.json'), 'utf8');
    const result = spawnSync(
      process.execPath,
      [
        '--input-type=module',
        '-e',
        `import { checkVerseOfTheDayList, formatVerseOfTheDayList } from './scripts/update-verse-of-the-day.mjs';
         import { readFileSync } from 'node:fs';
         const text = readFileSync('assets/verse-of-the-day/verses.json', 'utf8');
         process.stdout.write(formatVerseOfTheDayList(checkVerseOfTheDayList(JSON.parse(text))));`,
      ],
      { cwd: process.cwd(), encoding: 'utf8' },
    );
    expect(result.stderr).toBe('');
    expect(result.stdout).toBe(bundled);
    expect(HELLOAO_VERSES_OF_THE_DAY.dataset.licenseNotes).toMatch(/\bMIT License\b/);
    expect(readFileSync(join(process.cwd(), 'assets/verse-of-the-day/LICENSE'), 'utf8')).toMatch(
      /^MIT License\n\nCopyright \(c\) 2022 AO Lab\n/,
    );
  });

  it('names books the app knows, with passages of at most three verses', () => {
    for (const verse of HELLOAO_VERSES) {
      expect(bookOrder).toContain(verse.book);
      expect((verse.endVerse ?? verse.verse) - verse.verse).toBeLessThanOrEqual(2);
    }
  });

  it('has more ordinary verses than days in a year, for this year and the next', () => {
    const year = new Date().getFullYear();
    for (const y of [year, year + 1]) {
      const ordinary = HELLOAO_VERSES.filter(
        (v) =>
          (v.addedIn == null || v.addedIn <= y) &&
          (v.removedIn == null || y < v.removedIn) &&
          !v.categories.some((c) => HOLIDAY_IDS.has(c)),
      );
      expect(ordinary.length).toBeGreaterThanOrEqual(366);
    }
  });
});

describe('the church’s Sabbath picks', () => {
  const references = SABBATH_VERSES.map(parseVerseReference);

  it('are references to books the app knows, in Bible order, with no repeats', () => {
    for (const reference of references) expect(bookOrder).toContain(reference.bookId);
    expect(references).toEqual(inBibleOrder(references));
    expect(new Set(SABBATH_VERSES).size).toBe(SABBATH_VERSES.length);
  });

  it('are enough for every Saturday of a year', () => {
    expect(SABBATH_VERSES.length).toBeGreaterThanOrEqual(53);
  });

  it('share no verse with HelloAO’s list, so none shows twice in a year', () => {
    const helloao = new Set(
      HELLOAO_VERSES.flatMap((v) => versesOf({ bookId: v.book, chapter: v.chapter, verse: v.verse, endVerse: v.endVerse })),
    );
    expect(references.flatMap(versesOf).filter((verse) => helloao.has(verse))).toEqual([]);
  });

  it('keep the Sabbath’s own verses, which HelloAO’s list lacks', () => {
    for (const verse of ['GEN 2:3', 'EXO 20:8', 'EXO 20:11', 'MRK 2:27', 'HEB 4:9']) {
      expect(SABBATH_VERSES).toContain(verse);
    }
  });

  it('leave out the app’s old verses that read badly alone, and keep 1 Thessalonians 4:16-17 whole', () => {
    // DEU 33:27 ends "Destroy him!", 2CH 16:9 rebukes King Asa, 1CO 13:8's
    // "prophecies will cease" is answered only in verse 10, and 1TH 4:17
    // begins "After that … with them".
    const shownAlone = new Set(references.filter((r) => !r.endVerse).map(formatVerseReference));
    for (const verse of ['DEU 33:27', '2CH 16:9', '1CO 13:8', '1TH 4:16', '1TH 4:17']) {
      expect(shownAlone).not.toContain(verse);
    }
    expect(SABBATH_VERSES).toContain('1TH 4:16-17');
  });
});

describe('the verse of the day', () => {
  const daysOf = (year: number) => {
    const days: Date[] = [];
    for (let day = new Date(year, 0, 1, 12); day.getFullYear() === year; day = new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1, 12)) {
      days.push(day);
    }
    return days;
  };
  const calendarDate = (day: Date) => ({ year: day.getFullYear(), month: day.getMonth() + 1, day: day.getDate() });
  // The Convention's own pick, as every app that follows it shows it.
  const conventionPick = (day: Date) => pickConventionVerse(HELLOAO_VERSES, HELLOAO_HOLIDAYS, calendarDate(day));
  // The Convention's pick with the holidays the church keeps.
  const keptPick = (day: Date) =>
    pickConventionVerse(HELLOAO_VERSES, getKeptHolidays(HELLOAO_HOLIDAYS), calendarDate(day));
  const holidayOf = (day: Date) => {
    const { year, month, day: dayOfMonth } = calendarDate(day);
    const text = `${year}-${String(month).padStart(2, '0')}-${String(dayOfMonth).padStart(2, '0')}`;
    return HELLOAO_HOLIDAYS.find((h) => (h.month === month && h.day === dayOfMonth) || h.dates?.includes(text))?.id ?? null;
  };
  const isKeptHoliday = (day: Date) => {
    const holiday = holidayOf(day);
    return holiday !== null && !HOLIDAYS_NOT_KEPT.includes(holiday);
  };

  it('is HelloAO’s Convention’s verse on every day but the Sabbath and the holidays the church doesn’t keep', () => {
    for (const year of [2026, 2027]) {
      for (const day of daysOf(year).filter((d) => !isSaturday(d))) {
        const holiday = holidayOf(day);
        if (holiday && HOLIDAYS_NOT_KEPT.includes(holiday)) continue;
        expect(formatVerseReference(getVerseOfTheDay(day))).toBe(shown(conventionPick(day)));
      }
    }
  });

  it('is an ordinary day’s verse on All Hallows’ Eve, All Saints’ Day and Ash Wednesday', () => {
    expect([...HOLIDAYS_NOT_KEPT].sort()).toEqual(['all-hallows-eve', 'all-saints-day', 'ash-wednesday']);
    const notKept = new Set(HOLIDAYS_NOT_KEPT);
    let days = 0;
    for (const year of [2026, 2027, 2028]) {
      for (const day of daysOf(year)) {
        const holiday = holidayOf(day);
        if (!holiday || !notKept.has(holiday)) continue;
        days += 1;
        const verse = getVerseOfTheDay(day);
        const pick = keptPick(day);
        // Not one of any holiday's verses: the Convention's verse for an ordinary day.
        expect(pick?.categories.some((c) => HOLIDAY_IDS.has(c))).toBe(false);
        if (isSaturday(day)) expect(SABBATH_VERSES).toContain(formatVerseReference(verse));
        else expect(formatVerseReference(verse)).toBe(shown(pick));
      }
    }
    expect(days).toBe(9);
    // All Saints' Day and Ash Wednesday 2026: HelloAO's holiday verses there,
    // the Convention's ordinary verses for those days of the year here.
    expect(shown(conventionPick(new Date(2026, 10, 1, 12)))).toBe('EPH 2:19');
    expect(formatVerseReference(getVerseOfTheDay(new Date(2026, 10, 1, 12)))).toBe('JER 31:3');
    expect(shown(conventionPick(new Date(2026, 1, 18, 12)))).toBe('2CO 5:20');
    expect(formatVerseReference(getVerseOfTheDay(new Date(2026, 1, 18, 12)))).toBe('MAT 25:40');
  });

  it('is one of the church’s Sabbath picks on a Saturday, unless it’s a holiday the church keeps', () => {
    for (const year of [2026, 2027, 2028]) {
      for (const day of daysOf(year).filter(isSaturday)) {
        const verse = formatVerseReference(getVerseOfTheDay(day));
        if (isKeptHoliday(day)) expect(verse).toBe(shown(conventionPick(day)));
        else expect(SABBATH_VERSES).toContain(verse);
      }
    }
    // All Hallows' Eve 2026 was a Saturday: the church doesn't keep it, so it
    // had a Sabbath pick, not HelloAO's EPH 5:8.
    expect(SABBATH_VERSES).toContain(formatVerseReference(getVerseOfTheDay(new Date(2026, 9, 31, 12))));
    // Christmas 2027 is a Saturday: it keeps its holiday's verse.
    const christmas = new Date(2027, 11, 25, 12);
    expect(conventionPick(christmas)?.categories).toContain('christmas');
    expect(formatVerseReference(getVerseOfTheDay(christmas))).toBe(shown(conventionPick(christmas)));
  });

  it('never repeats within a year', () => {
    for (const year of [2026, 2027, 2028, 2032]) {
      const verses = daysOf(year).map((day) => formatVerseReference(getVerseOfTheDay(day)));
      expect(new Set(verses).size).toBe(verses.length);
    }
  });

  it('is the same all day, for everyone, and changes at 6 AM', () => {
    const morning = getVerseOfTheDay(new Date(2026, 8, 29, 6, 0));
    expect(getVerseOfTheDay(new Date(2026, 8, 29, 23, 59))).toEqual(morning);
    expect(getVerseOfTheDay(new Date(2026, 8, 30, 5, 59))).toEqual(morning);
    expect(getVerseOfTheDay(new Date(2026, 8, 30, 6, 0))).not.toEqual(morning);
  });

  it('belongs to the previous day before 6 AM', () => {
    expect(getVerseOfTheDayDateKey(new Date(2026, 8, 29, 5, 59))).toBe('2026-9-28');
    expect(getVerseOfTheDayDateKey(new Date(2026, 8, 29, 6, 0))).toBe('2026-9-29');
    expect(getVerseOfTheDayDateKey(new Date(2026, 0, 1, 1, 0))).toBe('2025-12-31');
  });

  it('can be a passage', () => {
    // HelloAO's verse for 2026-04-06, After Resurrection Sunday.
    expect(getVerseOfTheDay(new Date(2026, 3, 6, 12))).toEqual({ bookId: 'REV', chapter: 1, verse: 17, endVerse: 18 });
    expect(parseVerseReference('PRO 3:5-6')).toEqual({ bookId: 'PRO', chapter: 3, verse: 5, endVerse: 6 });
    expect(formatVerseReference({ bookId: 'PRO', chapter: 3, verse: 5, endVerse: 6 })).toBe('PRO 3:5-6');
  });

  it('falls back to the app’s own list’s verse for the day', () => {
    const now = new Date(2026, 5, 15, 12);
    expect(getVerseOfTheDayChoices(now)).toEqual([getVerseOfTheDay(now), getCuratedVerseOfTheDay(now)]);
  });
});

describe('the verse text in every Bible the app ships', () => {
  const allVerses = [
    ...HELLOAO_VERSES.map((v) => ({ bookId: v.book, chapter: v.chapter, verse: v.verse, endVerse: v.endVerse })),
    ...SABBATH_VERSES.map(parseVerseReference),
  ];

  it('reads every verse of HelloAO’s list and the Sabbath’s in the BSB, CUV, CUVS and RVR 1909', async () => {
    const missing: string[] = [];
    for (const translationId of TRANSLATIONS) {
      for (const selection of allVerses) {
        const verse = await loadVerseOfTheDayText(translationId, selection);
        if (!verse?.text.trim()) missing.push(`${translationId} ${formatVerseReference(selection)}`);
      }
    }
    expect(missing).toEqual([]);
  });

  // A Bible that leaves a verse of a chapter empty has moved its words to a
  // neighbouring verse, so the chapter's numbers may not be HelloAO's English
  // ones (Hosea 14 in the Reina-Valera 1909). A verse of the day in such a
  // chapter must be checked by hand and listed in VERSE_OF_THE_DAY_NUMBERING.
  it('lists each verse in a chapter whose numbers shift, so it shows the right verse', async () => {
    const unchecked: string[] = [];
    const listed = new Set<string>();
    for (const translationId of TRANSLATIONS) {
      for (const selection of allVerses) {
        const chapter = await BibleService.fetchChapter(translationId, selection.bookId, selection.chapter);
        const verses = chapter.chapter.content.filter((c) => c.type === 'verse') as BibleService.ChapterVerse[];
        const shifts = verses.some((v) => !BibleService.renderVerseToPlainText(translationId, v).trim());
        const key = formatVerseReference(selection);
        if (VERSE_OF_THE_DAY_NUMBERING[translationId]?.[key]) listed.add(`${translationId} ${key}`);
        else if (shifts) unchecked.push(`${translationId} ${key}`);
      }
    }
    expect(unchecked).toEqual([]);
    const all = Object.entries(VERSE_OF_THE_DAY_NUMBERING).flatMap(([t, refs]) => Object.keys(refs).map((r) => `${t} ${r}`));
    expect([...listed].sort()).toEqual(all.sort());
  });

  it('shows the Reina-Valera 1909’s own verse where it numbers Hosea 14 differently', async () => {
    const verse = await loadVerseOfTheDayText('spa_r09', { bookId: 'HOS', chapter: 14, verse: 4 });
    expect(verse).toEqual(
      expect.objectContaining({ chapter: 14, verse: 3, reference: expect.stringMatching(/ 14:3$/) }),
    );
    expect(verse?.text).toMatch(/^Yo medicinaré su rebelión/);
    const english = await loadVerseOfTheDayText('BSB', { bookId: 'HOS', chapter: 14, verse: 4 });
    expect(english?.text).toMatch(/^I will heal their apostasy/);
  });

  it('runs a passage’s verses together, numbering the later ones for the widget', async () => {
    const english = await loadVerseOfTheDayText('BSB', { bookId: 'PRO', chapter: 3, verse: 5, endVerse: 6 });
    expect(english).toEqual(
      expect.objectContaining({ bookId: 'PRO', chapter: 3, verse: 5, endVerse: 6, reference: 'Proverbs 3:5-6' }),
    );
    // Proverbs is poetry, so each verse keeps its lines.
    expect(english?.text).toMatch(/^Trust in the LORD with all your heart,\n.*\nin all your ways acknowledge Him,/s);
    expect(english?.numberedText).toMatch(/\n\[6\] in all your ways acknowledge Him,/);

    const chinese = await loadVerseOfTheDayText('cmn_cuv', { bookId: 'ROM', chapter: 8, verse: 38, endVerse: 39 });
    expect(chinese?.text).toMatch(/^因為我深信.*將來的事、是高處的/);
    expect(chinese?.numberedText).toMatch(/將來的事、 \[39\] 是高處的/);

    const spanish = await loadVerseOfTheDayText('spa_r09', { bookId: 'ROM', chapter: 8, verse: 38, endVerse: 39 });
    expect(spanish?.text).toMatch(/^Por lo cual estoy cierto .* Ni lo alto/);
    expect(spanish?.reference).toBe('Romanos 8:38-39');
  });

  it('falls back to the app’s own list when a Bible lacks the day’s verse', async () => {
    const now = new Date(2026, 5, 15, 12);
    const [first, fallback] = getVerseOfTheDayChoices(now);
    const books = await BibleService.fetchBooks('BSB');
    jest.spyOn(BibleService, 'fetchBooks').mockResolvedValue(books.filter((b) => b.id !== first.bookId));
    const verse = await loadTodaysVerse('BSB', now);
    expect(verse).toEqual(expect.objectContaining({ bookId: fallback.bookId, chapter: fallback.chapter, verse: fallback.verse }));
  });
});

// Each verse was checked against the live BSB, CUV, CUVS, and RVR 1909 text
// when it was added: it exists in all four and reads well on its own, not
// ending partway through a sentence. Check any verse added later the same way.
describe('the app’s own list, the fallback', () => {
  const references = VERSES_OF_THE_DAY.map(parseVerseReference);

  it('are references to books the app knows', () => {
    for (const reference of references) {
      expect(bookOrder).toContain(reference.bookId);
      expect(reference.chapter).toBeGreaterThan(0);
      expect(reference.verse).toBeGreaterThan(0);
    }
  });

  it('are in Bible order with no repeats, so the list stays easy to review', () => {
    expect(references).toEqual(inBibleOrder(references));
    expect(new Set(VERSES_OF_THE_DAY).size).toBe(VERSES_OF_THE_DAY.length);
  });

  it('cover close to a year before any repeats', () => {
    expect(VERSES_OF_THE_DAY.length).toBeGreaterThanOrEqual(300);
  });

  it('shows every verse once before any repeats', () => {
    const seen = new Set<string>();
    for (let day = 0; day < VERSES_OF_THE_DAY.length; day += 1) {
      seen.add(formatVerseReference(getCuratedVerseOfTheDay(new Date(2026, 0, 1 + day, 12))));
    }
    expect(seen.size).toBe(VERSES_OF_THE_DAY.length);
  });

  it('comes from a different book than the day before, almost always', () => {
    let sameBook = 0;
    for (let day = 0; day < 365; day += 1) {
      const today = getCuratedVerseOfTheDay(new Date(2026, 0, 1 + day, 12));
      const tomorrow = getCuratedVerseOfTheDay(new Date(2026, 0, 2 + day, 12));
      if (today.bookId === tomorrow.bookId) sameBook += 1;
    }
    // The Psalms alone are about a third of the list.
    expect(sameBook).toBeLessThan(365 * 0.2);
  });

  it('steps through the list with a stride that shares no factor with its length', () => {
    for (const length of [300, 350, 351, 97 * 4]) {
      const stride = getVerseOfTheDayStride(length);
      const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));
      expect(gcd(stride, length)).toBe(1);
    }
  });
});

describe('quotation marks in a verse shown alone', () => {
  it('drops a closing mark whose quote opened in an earlier verse', () => {
    expect(balanceQuotationMarks('The LORD will fight for you; you need only to be still.”')).toBe(
      'The LORD will fight for you; you need only to be still.',
    );
  });

  it('drops an opening mark whose quote closes in a later verse', () => {
    expect(balanceQuotationMarks('“I know that You can do all things')).toBe(
      'I know that You can do all things',
    );
  });

  it('closes a quote the verse opens partway through', () => {
    expect(balanceQuotationMarks('Jesus answered, “I am the way and the truth and the life.')).toBe(
      'Jesus answered, “I am the way and the truth and the life.”',
    );
    expect(balanceQuotationMarks('耶穌說：「我就是道路、真理、生命。')).toBe(
      '耶穌說：「我就是道路、真理、生命。」',
    );
  });

  it('opens a quote the verse closes partway through', () => {
    expect(balanceQuotationMarks('My covenant will not be broken,” says the LORD.')).toBe(
      '“My covenant will not be broken,” says the LORD.',
    );
  });

  it('leaves balanced quotes and apostrophes alone', () => {
    const verse = '“Come now, let us reason together,” says the LORD. God’s word stands.';
    expect(balanceQuotationMarks(verse)).toBe(verse);
  });
});

describe('Nahum', () => {
  it('uses the book code the Bible services use', () => {
    // The services call Nahum NAM; NAH found no chapters, audio, or original text.
    expect(parseScriptureReference('Nahum 1:7')).toEqual({
      bookId: 'NAM',
      chapter: 1,
      verseStart: 7,
      verseEnd: 7,
    });
    expect(BIBLE_BOOK_NAMES.NAM.en).toBe('Nahum');
  });
});
