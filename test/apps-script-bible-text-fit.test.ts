import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createContext, runInContext } from 'node:vm';

// Long Bible text prints smaller to stay on its page (#889).

type Column = { text: string; width: number; lines: number };
type Fit = { size: number; fits: boolean };

const load = (extra: Record<string, unknown> = {}) => {
  const context = createContext({ Logger: { log: () => undefined }, ...extra });
  runInContext(
    ['BulletinApi.gs', 'SabbathEncouragement.gs', 'PrintedBulletin.gs', 'PrintedQueensBulletin.gs']
      .map((file) => readFileSync(join(process.cwd(), 'google-apps-script', file), 'utf8'))
      .join('\n'),
    context,
  );
  return context;
};

const context = load();
// The values go in through the context, so no code is built from them.
const call = <T>(name: string, ...args: unknown[]): T => {
  Object.assign(context, { testArgs: JSON.stringify(args) });
  return JSON.parse(runInContext(`JSON.stringify(${name}.apply(null, JSON.parse(testArgs)))`, context) as string) as T;
};
const pick = (columns: Column[]) => call<Fit>('pickPrintedBibleTextSize_', columns);
const lineCount = (text: string, size: number, width: number) => call<number>('countPrintedTextLines_', text, size, width);

// Text of exactly `count` lines, each far shorter than the column.
const linesOf = (count: number, line = 'Amen') => Array(count).fill(line).join('\n');
const column = (count: number, lines = 18): Column => ({ text: linesOf(count), width: 180, lines });

describe('the size Bible text prints at (#889)', () => {
  it('tries the usual size first, then 9.5 and 9, and no smaller', () => {
    expect(runInContext('JSON.stringify(PRINTED_BIBLE_TEXT.sizes)', context)).toBe('[10,9.5,9]');
    expect(runInContext('PRINTED_BULLETIN_TYPE.bodySize', context)).toBe(10);
  });

  // With room for 18 lines at 10 points (180 points): 18 lines fit at 10,
  // 18.9 at 9.5 and 20 at 9, in whole lines 18, 18 and 20.
  it.each([
    [17, { size: 10, fits: true }],
    [18, { size: 10, fits: true }],
    [19, { size: 9, fits: true }],
    [20, { size: 9, fits: true }],
    [21, { size: 9, fits: false }],
  ])('prints %i lines in room for 18 as %j', (count, expected) => {
    expect(pick([column(count)])).toEqual(expected);
  });

  // In room for 19 lines, 20 fit at 9.5 points (19.0) and 21 at 9 (18.9).
  it.each([
    [19, { size: 10, fits: true }],
    [20, { size: 9.5, fits: true }],
    [21, { size: 9, fits: true }],
    [22, { size: 9, fits: false }],
  ])('prints %i lines in room for 19 as %j', (count, expected) => {
    expect(pick([column(count, 19)])).toEqual(expected);
  });

  it('gives both languages one size, the one the fuller column needs', () => {
    expect(pick([column(1), column(20)])).toEqual({ size: 9, fits: true });
    expect(pick([column(20), column(1)])).toEqual({ size: 9, fits: true });
    expect(pick([column(1), column(21)])).toEqual({ size: 9, fits: false });
  });

  it('says text doesn’t fit when other text has taken all the room', () => {
    expect(pick([column(1, 0)])).toEqual({ size: 9, fits: false });
    expect(pick([column(1, -3)])).toEqual({ size: 9, fits: false });
  });

  it('wraps at the width of each character, three quarters of an em short of the edge', () => {
    // A 160-point column holds 152.5 points at 10 points, 15 characters.
    expect(lineCount('神'.repeat(15), 10, 160)).toBe(1);
    expect(lineCount('神'.repeat(16), 10, 160)).toBe(2);
    // At 9.5 it holds 152.9, 16 characters; at 9, 153.25, 17.
    expect(lineCount('神'.repeat(16), 9.5, 160)).toBe(1);
    expect(lineCount('神'.repeat(17), 9.5, 160)).toBe(2);
    expect(lineCount('神'.repeat(17), 9, 160)).toBe(1);
    expect(lineCount('神'.repeat(18), 9, 160)).toBe(2);
    // English characters are narrower, so more fit on a line.
    expect(lineCount('a'.repeat(33), 10, 160)).toBe(1);
    expect(lineCount('a'.repeat(34), 10, 160)).toBe(2);
  });

  it('starts a new line at each of the text’s own line breaks, as poetry needs', () => {
    expect(lineCount('The LORD is my shepherd;\nI shall not want.', 10, 180)).toBe(2);
    expect(lineCount('one\n\ntwo', 10, 180)).toBe(3);
    expect(lineCount('', 10, 180)).toBe(1);
  });
});

describe('setting the size (#889)', () => {
  const sizesSet = (size: number) => {
    const calls: Array<[string, unknown]> = [];
    const paragraph = {
      setAttributes: (attributes: unknown) => calls.push(['paragraph', attributes]),
      editAsText: () => ({ setFontSize: (value: number) => calls.push(['text', value]) }),
    };
    const sizing = load({
      DocumentApp: { Attribute: { FONT_SIZE: 'FONT_SIZE' } },
      testParagraph: paragraph,
      testSize: size,
    });
    runInContext('setPrintedBibleTextSize_(testParagraph, testSize)', sizing);
    return calls.map(([what, value]) => [what, JSON.parse(JSON.stringify(value))]);
  };

  it('leaves text at the usual size alone', () => {
    expect(sizesSet(10)).toEqual([]);
  });

  it('sizes the whole paragraph, its end too, as well as its text', () => {
    // The Word copy takes a line's height from the paragraph's largest size.
    expect(sizesSet(9)).toEqual([['paragraph', { FONT_SIZE: 9 }], ['text', 9]]);
  });
});

describe('the room Bible text has (#889)', () => {
  const verse = { chinese: '耶穌哭了。', english: 'Jesus wept.' };
  const row = (middle: string) => ['開會詩歌\nOpening Hymns', middle, '會眾\nCongregation'];
  const queensLines = (rows?: string[][]) =>
    call<Column[]>('getPrintedQueensBibleTextColumns_', verse, ...(rows ? [rows] : [])).map(({ lines }) => lines);

  it('in Queens gives up a line for each Sabbath School line past two in a row', () => {
    expect(queensLines([row('同開會詩歌\nSame as Opening Hymns')])).toEqual([17, 17]);
    // Two hymns, one with its translation: three lines, as in an ordinary week.
    expect(queensLines([row('1. SDAH 100\n2. 第205首 面對面見主\nSDAH 206')])).toEqual([16, 16]);
    expect(queensLines([row(linesOf(7)), row(linesOf(3))])).toEqual([11, 11]);
  });

  it('in Queens counts a long lesson title’s wrapped lines', () => {
    const title = '第7課 亞伯拉罕的信心與萬國得福的應許之約\nLesson 7: The Faith of Abraham and the Promise to Every Nation';
    expect(queensLines([row(title)])).toEqual([15, 15]);
  });

  it('in Queens uses an ordinary week’s rows before they’re known', () => {
    expect(queensLines()).toEqual([16, 16]);
  });

  it('in Brooklyn is what that week’s Encouragement leaves in each half', () => {
    const columns = (encouragement: { chinese: string; english: string }) =>
      call<Column[]>('getPrintedBrooklynBibleTextColumns_', verse, encouragement);
    expect(columns({ chinese: linesOf(20), english: linesOf(30) })).toEqual([
      { text: verse.chinese, width: 360, lines: 21 },
      { text: verse.english, width: 360, lines: 9 },
    ]);
  });
});

describe('what the operator is told (#889)', () => {
  const note = (fit: Fit | null) => call<string>('describePrintedBibleTextFit_', fit);
  const CHAPTERS: Record<string, string[]> = {};
  const dialog = (verses: string[], options: Record<string, string> = {}) => {
    CHAPTERS.current = verses;
    const warningContext = load({
      CacheService: { getScriptCache: () => ({ get: () => null, put: () => undefined }) },
      UrlFetchApp: {
        fetch: () => ({
          getResponseCode: () => 200,
          getContentText: () =>
            JSON.stringify({ chapter: { content: CHAPTERS.current.map((text, index) => ({ type: 'verse', number: index + 1, text })) } }),
        }),
      },
      testOptions: { englishTranslation: 'BSB', ...options },
    });
    return JSON.parse(
      runInContext(`JSON.stringify(getPrintedBulletinPromptWarning('John 12', false, testOptions))`, warningContext) as string,
    ) as { requiresConfirmation: boolean; warning?: string; warningChinese?: string };
  };

  it('says nothing at the usual size', () => {
    expect(note({ size: 10, fits: true })).toBe('');
    expect(note(null)).toBe('');
  });

  it('says when the verse was made smaller, in English and Simplified Chinese', () => {
    expect(note({ size: 9.5, fits: true })).toBe(
      "Today's Verse is long, so it prints at 9.5 points instead of 10 to stay on its page.\n" +
        '今日经文较长，已从 10 磅缩小到 9.5 磅，以免多出一页。',
    );
  });

  it('says when even the smallest size may not fit', () => {
    expect(note({ size: 9, fits: false })).toMatch(/may not fit its page, even at 9 points\.[\s\S]*即使缩到 9 磅也可能放不下/);
  });

  // An ordinary Queens week has room for 16 lines at 10 points, so 17 at 9.
  it('asks first only when the passage won’t fit even at the smallest size', () => {
    expect(dialog(['Amen'])).toEqual({ requiresConfirmation: false });
    expect(dialog([linesOf(16)])).toEqual({ requiresConfirmation: false });
    expect(dialog([linesOf(17)])).toEqual({ requiresConfirmation: false });
    const tooLong = dialog([linesOf(18)]);
    expect(tooLong.requiresConfirmation).toBe(true);
    expect(tooLong.warning).toMatch(/approximately 18 English words.*Even at the smallest size, 9 points, it may not fit/);
    expect(tooLong.warningChinese).toContain('即使缩到最小字号 9 磅也可能放不下');
  });

  it('asks about a whole chapter only if its text is too long', () => {
    // It used to ask about every whole chapter, even a short psalm.
    expect(dialog(['Praise the LORD, all nations!', 'Praise the LORD!'])).toEqual({ requiresConfirmation: false });
  });
});
