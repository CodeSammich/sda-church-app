import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createContext, runInContext } from 'node:vm';

// Long Bible text prints smaller to stay on its page, Chinese and English
// each at their own size (#889).

type Column = { text: string; width: number; room: number; shortfall: number };
type Fit = { size: number; fits: boolean };
type Fits = { chinese: Fit; english: Fit };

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
  Object.assign(context, { testArgs: args });
  return JSON.parse(runInContext(`JSON.stringify(${name}.apply(null, testArgs))`, context) as string) as T;
};
const pick = (column: Column) => call<Fit>('pickPrintedBibleTextSize_', column);
const setting = <T>(path: string) => JSON.parse(runInContext(`JSON.stringify(${path})`, context) as string) as T;

const linesOf = (count: number, line = 'Amen') => Array(count).fill(line).join('\n');
// The room `lines` lines at `size` need: the Word copy's 1.15 line height and
// 8 points to spare.
const roomFor = (lines: number, size: number) => lines * size * 1.15 + 8;
const column = (room: number, text = linesOf(10)): Column => ({ text, width: 180, room, shortfall: 2 });

describe('the size Bible text prints at (#889)', () => {
  it('goes down by half points, which is all Word stores, to Word’s smallest size', () => {
    expect(setting('PRINTED_BULLETIN_TYPE.bodySize')).toBe(10);
    expect(setting('PRINTED_BIBLE_TEXT.minimumSize')).toBe(1);
    // Every size it can pick is a whole number of half points.
    for (let room = 0; room < 130; room += 0.7) {
      expect(Number.isInteger(pick(column(room)).size * 2)).toBe(true);
    }
  });

  it.each([10, 9.5, 9, 8.5, 8, 7.5, 5, 2, 1.5])('prints at %s points when its room is just enough', (size) => {
    const room = roomFor(10, size);
    expect(pick(column(room))).toEqual({ size, fits: true });
    expect(pick(column(room + 0.1))).toEqual({ size, fits: true });
    expect(pick(column(room - 0.1))).toEqual({ size: size - 0.5, fits: true });
  });

  it('prints at the smallest size, and says it doesn’t fit, when even that’s too long', () => {
    const room = roomFor(10, 1);
    expect(pick(column(room))).toEqual({ size: 1, fits: true });
    expect(pick(column(room - 0.1))).toEqual({ size: 1, fits: false });
  });

  it.each([0, -500, Number.NaN, Number.NEGATIVE_INFINITY])('always stops, with a room of %s', (room) => {
    expect(pick(column(room))).toEqual({ size: 1, fits: false });
  });

  it('stays at 10 points with any room to spare, and for no text', () => {
    expect(pick(column(1e6))).toEqual({ size: 10, fits: true });
    expect(pick(column(roomFor(1, 10), ''))).toEqual({ size: 10, fits: true });
  });

  it('never prints smaller when there’s more room', () => {
    let last = 0;
    for (let room = 0; room <= 140; room += 0.5) {
      const { size } = pick(column(room));
      expect(size).toBeGreaterThanOrEqual(last);
      last = size;
    }
    expect(last).toBe(10);
  });

  it('allows for the taller lines a fallback-font character makes in the Doc', () => {
    const chinese = (text: string) => ({ ...column(roomFor(10, 10), linesOf(10, text)), shortfall: 1.25 });
    expect(pick(chinese('耶穌哭了。'))).toEqual({ size: 10, fits: true });
    // UoqMunThenKhung lacks 张. Its lines count as 1.45 times their size:
    // 115 points of room, so 7.5 points (108.75), as 8 would need 116.
    expect(pick(chinese('张耶穌哭了。'))).toEqual({ size: 7.5, fits: true });
  });
});

describe('each language’s size (#889)', () => {
  const chineseLine = '耶穌哭了。';
  const sizes = (chineseLines: number, englishLines: number, room = roomFor(10, 10)) => {
    const fits = call<Fits>('pickPrintedBibleTextSizes_', {
      chinese: { ...column(room, linesOf(chineseLines, chineseLine)), shortfall: 1.25 },
      english: column(room, linesOf(englishLines)),
    });
    return [fits.chinese.size, fits.english.size];
  };

  it('leaves both at 10 points when both fit', () => {
    expect(sizes(10, 10)).toEqual([10, 10]);
  });

  it('shrinks only the English when only it’s too long', () => {
    expect(sizes(10, 11)).toEqual([10, 9]);
  });

  it('shrinks only the Chinese when only it’s too long', () => {
    expect(sizes(11, 10)).toEqual([9, 10]);
  });

  it('shrinks each as far as it needs, below 8 points too', () => {
    // 20 lines in 115 points is 5 points; 14 is 7 (112.7).
    expect(sizes(14, 20)).toEqual([7, 5]);
  });

  it('reports only the language that doesn’t fit', () => {
    const fits = call<Fits>('pickPrintedBibleTextSizes_', {
      chinese: column(roomFor(10, 10)),
      english: column(roomFor(10, 10), linesOf(200)),
    });
    expect(fits).toEqual({ chinese: { size: 10, fits: true }, english: { size: 1, fits: false } });
  });
});

describe('the lines text takes (#889)', () => {
  const count = (text: string, size: number, width: number, shortfall: number) =>
    call<number>('countPrintedTextLines_', text, size, width, shortfall);

  it('counts the verse cautiously, and the text around it as it most likely breaks', () => {
    expect(setting('PRINTED_BIBLE_TEXT.lineShortfall')).toEqual({ chinese: 1.25, english: 2, surrounding: 0.75 });
  });

  it('wraps at the width of each character, short of the column’s edge', () => {
    // 160 points less 1.25 ems at 10 points holds 14.75 Chinese characters.
    expect(count('神'.repeat(14), 10, 160, 1.25)).toBe(1);
    expect(count('神'.repeat(15), 10, 160, 1.25)).toBe(2);
    // At 8 points, 18.75.
    expect(count('神'.repeat(18), 8, 160, 1.25)).toBe(1);
    expect(count('神'.repeat(19), 8, 160, 1.25)).toBe(2);
    // English is narrower: 180 points less 2 ems holds 35.5 letters.
    expect(count('a'.repeat(35), 10, 180, 2)).toBe(1);
    expect(count('a'.repeat(36), 10, 180, 2)).toBe(2);
  });

  it('starts a new line at each of the text’s own line breaks, as poetry needs', () => {
    expect(count('The LORD is my shepherd;\nI shall not want.', 10, 180, 2)).toBe(2);
    expect(count('one\n\ntwo', 10, 180, 2)).toBe(3);
    expect(count('', 10, 180, 2)).toBe(1);
  });
});

describe('the room Bible text has (#889)', () => {
  const verse = { chinese: '耶穌哭了。', english: 'Jesus wept.' };
  const row = (middle: string) => ['開會詩歌\nOpening Hymns', middle, '會眾\nCongregation'];
  const queens = (rows: string[][] | null, format = 'regular') =>
    call<Record<string, Column>>('getPrintedQueensBibleTextColumns_', verse, rows, format);

  it('in Queens gives both languages one room, and each its own width and shortfall', () => {
    const { chinese, english } = queens([row('同開會詩歌\nSame as Opening Hymns')]);
    expect(chinese).toEqual({ text: verse.chinese, width: 160, room: 215, shortfall: 1.25 });
    expect(english).toEqual({ text: verse.english, width: 180, room: 215, shortfall: 2 });
  });

  it('in Queens has a little more room for Communion', () => {
    expect(queens([row('—')], 'communion').english.room).toBe(220);
  });

  it('in Queens gives up 11.5 points for each Sabbath School line past two in a row', () => {
    // Two hymns, one with its translation, as in an ordinary week.
    expect(queens([row('1. SDAH 100\n2. 第205首 面對面見主\nSDAH 206')]).english.room).toBeCloseTo(203.5);
    expect(queens([row(linesOf(7)), row(linesOf(3))]).english.room).toBeCloseTo(215 - 6 * 11.5);
    const longTitle =
      '第7課 亞伯拉罕的信心與萬國得福的應許之約\nLesson 7: The Faith of Abraham and the Promise to Every Nation';
    expect(queens([row(longTitle)]).english.room).toBeCloseTo(215 - 2 * 11.5);
  });

  it('in Queens uses an ordinary week’s rows before they’re known', () => {
    expect(queens(null).english.room).toBeCloseTo(203.5);
    expect(queens(null, 'communion').chinese.room).toBeCloseTo(208.5);
  });

  it('in Brooklyn gives each language what its own Encouragement leaves', () => {
    const columns = call<Record<string, Column>>('getPrintedBrooklynBibleTextColumns_', verse, {
      chinese: linesOf(20),
      english: linesOf(30),
    });
    expect(columns.chinese).toMatchObject({ text: verse.chinese, width: 360, shortfall: 1.25 });
    expect(columns.chinese.room).toBeCloseTo(488 - 20 * 11.5);
    expect(columns.english).toMatchObject({ text: verse.english, width: 360, shortfall: 2 });
    expect(columns.english.room).toBeCloseTo(463 - 30 * 11.5);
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
    expect(sizesSet(6.5)).toEqual([['paragraph', { FONT_SIZE: 6.5 }], ['text', 6.5]]);
  });

  it('gives the Word copy a line height it can read at every size', () => {
    for (let size = 10; size >= 1; size -= 0.5) {
      const xml = `<w:p><w:pPr><w:rPr><w:sz w:val="${size * 2}"/></w:rPr></w:pPr><w:r><w:rPr><w:sz w:val="${size * 2}"/></w:rPr><w:t>x</w:t></w:r></w:p>`;
      const converted = call<string>('convertPrintedDocxDocumentXml_', xml, {
        chineseFonts: [],
        lineHeight: 1.15,
        defaultSize: 11,
        defaultMultiple: 1,
      });
      const line = Number(converted.match(/w:line="(\d+)" w:lineRule="exact"/)![1]) / 20;
      expect(Math.abs(line - size * 1.15)).toBeLessThanOrEqual(0.026);
    }
  });
});

describe('what the operator is told (#889)', () => {
  const fits = (chinese: number, english: number, englishFits = true): Fits => ({
    chinese: { size: chinese, fits: true },
    english: { size: english, fits: englishFits },
  });
  const note = (value: Fits | null) => call<string>('describePrintedBibleTextFit_', value);

  it('says nothing when both languages print at 10 points', () => {
    expect(note(fits(10, 10))).toBe('');
    expect(note(null)).toBe('');
  });

  it('gives each language’s size when either is smaller', () => {
    expect(note(fits(10, 8.5))).toBe(
      "Today's Verse prints smaller to stay on its page: Chinese 10 points, English 8.5 points.\n" +
        '今日经文已缩小字号，以免多出一页：中文 10 磅，英文 8.5 磅。',
    );
    expect(note(fits(9.5, 10))).toContain('Chinese 9.5 points, English 10 points');
    expect(note(fits(8, 8))).not.toContain('hard to read');
  });

  it('adds that text under 8 points may be hard to read, as advice', () => {
    for (const sizes of [fits(10, 7.5), fits(7.5, 10)]) {
      expect(note(sizes)).toContain('Text under 8 points may be hard to read. You could use a shorter passage');
      expect(note(sizes)).toContain('小于 8 磅的文字可能不易阅读');
      expect(note(sizes)).not.toContain('may still not fit');
    }
  });

  it('says when it may not fit even at the smallest size', () => {
    const text = note(fits(10, 1, false));
    expect(text).toContain('English 1 point.');
    expect(text).toMatch(/may still not fit, even at 1 point\.[\s\S]*即使缩到 1 磅也可能放不下/);
    expect(text).not.toContain('hard to read');
  });

  const ask = (text: string, options: Record<string, string> = {}, fetchFails = false) => {
    const asking = load({
      CacheService: { getScriptCache: () => ({ get: () => null, put: () => undefined }) },
      UrlFetchApp: {
        fetch: () => {
          if (fetchFails) throw new Error('HelloAO is down');
          return {
            getResponseCode: () => 200,
            getContentText: () => JSON.stringify({ chapter: { content: [{ type: 'verse', number: 1, text }] } }),
          };
        },
      },
      testOptions: { englishTranslation: 'BSB', ...options },
    });
    return JSON.parse(
      runInContext(`JSON.stringify(getPrintedBulletinPromptWarning('John 12', false, testOptions))`, asking) as string,
    ) as { requiresConfirmation: boolean; warning?: string; warningChinese?: string };
  };

  // An ordinary Queens week leaves 203.5 points, 195.5 of them for text: 170
  // lines at 1 point (195.5), and a few more for Communion.
  it('asks first only when the text doesn’t fit even at the smallest size', () => {
    expect(ask(linesOf(1))).toEqual({ requiresConfirmation: false });
    // It used to ask about a long passage, or a whole chapter, that now fits.
    expect(ask(linesOf(40))).toEqual({ requiresConfirmation: false });
    expect(ask(linesOf(170))).toEqual({ requiresConfirmation: false });
    const tooLong = ask(linesOf(171));
    expect(tooLong.requiresConfirmation).toBe(true);
    expect(tooLong.warning).toMatch(/approximately 171 English words.*Even at the smallest size, 1 point, it may not fit/);
    expect(tooLong.warningChinese).toContain('即使缩到最小字号 1 磅也可能放不下');
  });

  it('uses the chosen format’s room', () => {
    expect(ask(linesOf(171), { format: 'communion' })).toEqual({ requiresConfirmation: false });
  });

  it('doesn’t ask when the text can’t be read, since it can’t tell', () => {
    expect(ask(linesOf(171), {}, true)).toEqual({ requiresConfirmation: false });
  });
});
