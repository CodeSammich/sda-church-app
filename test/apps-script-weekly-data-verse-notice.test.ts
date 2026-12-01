import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createContext, runInContext } from 'node:vm';

// The early notice when a Weekly Data passage will print small (#889).

const SOURCES = [
  'BulletinApi.gs',
  'BulletinScheduleMaintenance.gs',
  'ScheduleAssignmentChecks.gs',
  'SabbathEncouragement.gs',
  'PrintedBulletin.gs',
  'PrintedQueensBulletin.gs',
  'WeeklyDataVerseNotice.gs',
];
const HEADERS = ['Date', 'Location', 'Announcements', 'Bible Verses', 'English Sermon Title'];
const DATE = '2026-12-12';
const linesOf = (count: number) => Array(count).fill('Amen').join('\n');

type Row = string[];

// A sheet that can be read but never written to.
const createSheet = (name: string, rows: Row[], toasts: string[][]) => {
  const reads = { onRead: undefined as undefined | ((method: string) => void) };
  const readOnly = <T extends object>(target: T, kind: string): T =>
    new Proxy(target, {
      get(object, property) {
        if (property in object || typeof property === 'symbol') return object[property as keyof T];
        if (/^(set|clear|insert|delete|append|protect)/.test(String(property))) {
          throw new Error(`The notice must not change the sheet: ${kind}.${String(property)}`);
        }
        return undefined;
      },
    });
  const range = (row: number, column: number, rowCount = 1, columnCount = 1): object =>
    readOnly(
      {
        getSheet: () => sheet,
        getRow: () => row,
        getColumn: () => column,
        getNumRows: () => rowCount,
        getNumColumns: () => columnCount,
        getValues: () => read('getValues', row, column, rowCount, columnCount),
        getDisplayValues: () => read('getDisplayValues', row, column, rowCount, columnCount),
      },
      'Range',
    );
  const read = (method: string, row: number, column: number, rowCount: number, columnCount: number) => {
    reads.onRead?.(method);
    return Array.from({ length: rowCount }, (_, r) =>
      Array.from({ length: columnCount }, (__, c) => rows[row - 1 + r]?.[column - 1 + c] ?? ''),
    );
  };
  const parent = readOnly(
    {
      getSheetByName: (wanted: string) => (wanted === name ? sheet : null),
      toast: (...args: string[]) => toasts.push(args),
    },
    'Spreadsheet',
  );
  const sheet: object = readOnly(
    {
      getName: () => name,
      getSheetId: () => 1,
      getParent: () => parent,
      getLastRow: () => rows.length,
      getLastColumn: () => Math.max(...rows.map((row) => row.length)),
      getRange: range,
    },
    'Sheet',
  );
  return { range, reads };
};

type Options = {
  name?: string;
  headers?: Row;
  rows?: Row[];
  edit?: [number, number, number?, number?];
  text?: { english?: string; chinese?: string };
  translation?: string | Error;
  fetchError?: string;
  onRead?: (rows: Row[], method: string) => void;
  onFetch?: (rows: Row[]) => void;
  now?: () => number;
};

const setup = (options: Options = {}) => {
  const rows = [options.headers ?? HEADERS, ...(options.rows ?? [[DATE, 'Queens', '', 'John 12:1', '']])];
  const toasts: string[][] = [];
  const fetched: string[] = [];
  const logs: string[] = [];
  const saved: Record<string, string> = {};
  const { range, reads } = createSheet(options.name ?? 'Weekly Data', rows, toasts);
  reads.onRead = (method) => options.onRead?.(rows, method);
  const english = options.text?.english ?? 'Amen';
  const chinese = options.text?.chinese ?? '阿們';
  const context = createContext({
    Logger: { log: (message: string) => logs.push(message) },
    CacheService: {
      getScriptCache: () => ({
        get: (key: string) => saved[key] ?? null,
        put: (key: string, value: string) => { saved[key] = value; },
      }),
    },
    LanguageApp: {
      translate: () => {
        if (options.translation instanceof Error) throw options.translation;
        return options.translation ?? 'Rest.';
      },
    },
    UrlFetchApp: {
      fetch: (url: string) => {
        fetched.push(url);
        options.onFetch?.(rows);
        if (options.fetchError) throw new Error(options.fetchError);
        // Every verse of every chapter has the same text, so each passage is
        // `english` or `chinese` once for each verse.
        const text = url.includes('/cmn_cuv/') ? chinese : english;
        const content = Array.from({ length: 60 }, (_, index) => ({ type: 'verse', number: index + 1, text }));
        return { getResponseCode: () => 200, getContentText: () => JSON.stringify({ chapter: { content } }) };
      },
    },
  });
  runInContext(
    SOURCES.map((file) => readFileSync(join(process.cwd(), 'google-apps-script', file), 'utf8')).join('\n'),
    context,
  );
  if (options.now) {
    Object.assign(context, { testNow: options.now });
    runInContext('Date.now = testNow', context);
  }
  const [row, column, rowCount = 1, columnCount = 1] = options.edit ?? [2, 4];
  Object.assign(context, { testEvent: { range: range(row, column, rowCount, columnCount) } });
  return {
    context,
    toasts,
    fetched,
    logs,
    saved,
    edit: (handler = 'noticeLongWeeklyDataVerses_') => runInContext(`${handler}(testEvent)`, context),
  };
};

const notice = (options: Options) => {
  const run = setup(options);
  run.edit();
  expect(run.toasts.length).toBeLessThanOrEqual(1);
  return run.toasts[0]?.[0] ?? '';
};

describe('the notice for a long Weekly Data passage (#889)', () => {
  it('shows nothing when both languages print at 10 points', () => {
    expect(notice({})).toBe('');
    // An ordinary Queens week holds 17 lines at 10 points.
    expect(notice({ text: { english: linesOf(17), chinese: linesOf(17) } })).toBe('');
  });

  it('gives both sizes, in English and Simplified Chinese, when only the English is smaller', () => {
    const run = setup({ text: { english: linesOf(18) } });
    run.edit();
    expect(run.toasts).toEqual([
      [
        "In the printed bulletin, Today's Verse will be about:\n" +
          '• Queens 2026-12-12: Chinese 10 points, English 9 points\n' +
          '在印刷的周刊中，今日经文的字号大约为：\n' +
          '• Queens 2026-12-12：中文 10 磅，英文 9 磅',
        'Long Bible text / 经文较长',
        15,
      ],
    ]);
  });

  it('says so when only the Chinese is smaller', () => {
    expect(notice({ text: { chinese: linesOf(18) } })).toContain('Chinese 9 points, English 10 points');
  });

  it('adds that text under 8 points may be hard to read', () => {
    const text = notice({ text: { english: linesOf(22) } });
    expect(text).toContain('Chinese 10 points, English 7.5 points');
    expect(text).toContain('Text under 8 points may be hard to read. You could use a shorter passage.');
    expect(text).toContain('小于 8 磅的文字可能不易阅读，可以换一段较短的经文。');
    // 8 points itself isn't.
    expect(notice({ text: { english: linesOf(21) } })).toMatch(/English 8 points(?![\s\S]*hard to read)/);
  });

  it('says when a passage may not fit even at the smallest size', () => {
    const text = notice({ text: { english: linesOf(171) } });
    expect(text).toContain('English 1 point (it may not fit, even at 1 point)');
    expect(text).toContain('（即使缩到 1 磅也可能放不下）');
  });

  it('picks the sizes the bulletin prints', () => {
    const run = setup({ text: { english: linesOf(30), chinese: linesOf(25) } });
    run.edit();
    const printed = JSON.parse(
      runInContext(
        `JSON.stringify(pickPrintedBibleTextSizes_(getPrintedQueensBibleTextColumns_(resolvePhysicalBiblePassage_('John 12:1'))))`,
        run.context,
      ) as string,
    ) as { chinese: { size: number }; english: { size: number } };
    expect(run.toasts[0][0]).toContain(`Chinese ${printed.chinese.size} points, English ${printed.english.size} points`);
  });

  it('in Brooklyn, uses the room that week’s Encouragement leaves', () => {
    const rows = [[DATE, 'Brooklyn', '', 'John 12:1', '']];
    const text = { english: linesOf(4) };
    expect(notice({ rows, text, translation: 'Rest.' })).toBe('');
    const long = 'The Sabbath is a gift of rest for all His people. '.repeat(20);
    expect(notice({ rows, text, translation: long })).toMatch(
      /• Brooklyn 2026-12-12: Chinese 10 points, English [\d.]+ points?/,
    );
  });
});

describe('what the notice leaves alone (#889)', () => {
  const long = { english: linesOf(40) };
  const quiet = (options: Options) => {
    const run = setup({ text: long, ...options });
    run.edit();
    expect(run.toasts).toEqual([]);
    return run;
  };

  it('ignores other tabs, other columns and the header row, without looking anything up', () => {
    expect(quiet({ name: 'Name Dictionary' }).fetched).toEqual([]);
    expect(quiet({ edit: [2, 3] }).fetched).toEqual([]);
    expect(quiet({ edit: [2, 5] }).fetched).toEqual([]);
    expect(quiet({ edit: [1, 4] }).fetched).toEqual([]);
  });

  it.each([['Date'], ['Location'], ['Bible Verses']])('does nothing when the %s column is missing', (missing) => {
    const headers = HEADERS.map((header) => (header === missing ? 'Something else' : header));
    expect(quiet({ headers }).fetched).toEqual([]);
  });

  it('finds its columns wherever they are', () => {
    const headers = ['Bible Verses', 'Notes', 'Location', 'Date'];
    const rows = [['John 12:1', '', 'Queens', DATE]];
    expect(notice({ headers, rows, edit: [2, 1], text: long })).toContain('• Queens 2026-12-12');
  });

  // The last is only partly readable: its size would be for part of the text.
  it.each([[''], ['TBD'], ['Jhonn 3:16'], ['See the sermon notes'], ['John 12:1; Jhonn 3:16']])('leaves %j to the bulletin’s own checks', (reference) => {
    expect(quiet({ rows: [[DATE, 'Queens', '', reference, '']] }).fetched).toEqual([]);
  });

  it('skips a row without a Sabbath or a location it knows', () => {
    expect(quiet({ rows: [['', 'Queens', '', 'John 12:1', '']] }).fetched).toEqual([]);
    expect(quiet({ rows: [[DATE, '', '', 'John 12:1', '']] }).fetched).toEqual([]);
    expect(quiet({ rows: [[DATE, 'Flushing', '', 'John 12:1', '']] }).fetched).toEqual([]);
  });

  it('does nothing without an edit', () => {
    const run = setup();
    runInContext('noticeLongWeeklyDataVerses_()', run.context);
    runInContext('noticeLongWeeklyDataVerses_({})', run.context);
    expect([run.toasts, run.logs]).toEqual([[], []]);
  });
});

describe('when something goes wrong (#889)', () => {
  it('shows nothing, and throws nothing, when the Bible can’t be read', () => {
    const run = setup({ text: { english: linesOf(40) }, fetchError: 'HelloAO is down' });
    expect(() => run.edit()).not.toThrow();
    expect(run.toasts).toEqual([]);
    expect(run.logs.join()).toContain('HelloAO is down');
  });

  it('shows nothing for Brooklyn when the Encouragement can’t be translated, and doesn’t save the failure', () => {
    const run = setup({
      rows: [[DATE, 'Brooklyn', '', 'John 12:1', '']],
      text: { english: linesOf(80) },
      translation: new Error('Too many calls'),
    });
    run.edit();
    expect(run.toasts).toEqual([]);
    // Saved, it would print in the bulletin for hours.
    expect(Object.keys(run.saved).filter((key) => key.includes('encouragement'))).toEqual([]);
    expect(Object.values(run.saved).join()).not.toContain('unavailable');
  });

  it('saves a complete translation, to use again', () => {
    const run = setup({ rows: [[DATE, 'Brooklyn', '', 'John 12:1', '']] });
    run.edit();
    expect(Object.keys(run.saved).filter((key) => key.includes('encouragement'))).toHaveLength(1);
  });

  it('shows nothing when the lookups took too long', () => {
    let time = 0;
    const run = setup({ text: { english: linesOf(40) }, now: () => time, onFetch: () => { time += 15000; } });
    run.edit();
    expect(run.fetched.length).toBeGreaterThan(1);
    expect(run.toasts).toEqual([]);
  });

  it('shows nothing about a cell that changed while it was looked up', () => {
    for (const column of [0, 1, 3]) {
      const run = setup({
        text: { english: linesOf(40) },
        onFetch: (rows) => { rows[1][column] = ['2026-12-19', 'Brooklyn', '', 'John 3:16'][column]; },
      });
      run.edit();
      expect(run.fetched.length).toBeGreaterThan(0);
      expect(run.toasts).toEqual([]);
    }
  });
});

describe('pasting several rows (#889)', () => {
  const rows = (count: number) =>
    Array.from({ length: count }, (_, index) => [`2026-12-${String(5 + 7 * (index % 4)).padStart(2, '0')}`, 'Queens', '', `John ${index + 1}:1`, '']);

  it('checks them together, in one message', () => {
    const run = setup({ rows: rows(3), edit: [2, 1, 3, 5], text: { english: linesOf(20) } });
    run.edit();
    expect(run.toasts).toHaveLength(1);
    expect(run.toasts[0][0].match(/• Queens/g)).toHaveLength(6);
    expect(run.toasts[0][0]).not.toContain('Only the first');
  });

  it('looks up at most four, and says so', () => {
    const run = setup({ rows: rows(9), edit: [2, 4, 9], text: { english: linesOf(20) } });
    run.edit();
    // Four chapters in two translations.
    expect(run.fetched).toHaveLength(8);
    expect(run.toasts[0][0].match(/• Queens/g)).toHaveLength(8);
    expect(run.toasts[0][0]).toContain('Only the first 4 passages were checked.');
    expect(run.toasts[0][0]).toContain('只检查了前 4 段经文。');
  });

  it('looks a chapter up once', () => {
    const run = setup({
      rows: [[DATE, 'Queens', '', 'John 12:1', ''], [DATE, 'Queens', '', 'John 12:2', '']],
      edit: [2, 4, 2],
      text: { english: linesOf(20) },
    });
    run.edit();
    expect(run.fetched).toHaveLength(2);
  });

  it('stops at the sheet’s last row when a whole column is edited', () => {
    const run = setup({ edit: [1, 4, 1000], text: { english: linesOf(20) } });
    run.edit();
    expect(run.toasts[0][0].match(/• Queens/g)).toHaveLength(2);
  });
});

describe('where the notice runs (#889)', () => {
  const order = (nameCheck: () => void, notify: () => void) => {
    const run = setup({ text: { english: linesOf(20) } });
    Object.assign(run.context, { testNameCheck: nameCheck, testNotify: notify });
    runInContext('checkScheduleNamesOnEdit_ = testNameCheck; var realNotice = noticeLongWeeklyDataVerses_;', run.context);
    runInContext('noticeLongWeeklyDataVerses_ = function (e) { testNotify(); realNotice(e); };', run.context);
    return run;
  };

  it('runs after the name check, in the trigger that’s already there', () => {
    const calls: string[] = [];
    const run = order(() => calls.push('names'), () => calls.push('verse'));
    run.edit('onScheduleNameCheckEdit');
    expect(calls).toEqual(['names', 'verse']);
    expect(run.toasts).toHaveLength(1);
  });

  it('leaves the name check working when it fails', () => {
    const names: string[] = [];
    const run = setup({ onRead: () => { throw new Error('Sheets is busy'); } });
    Object.assign(run.context, { testNameCheck: () => names.push('checked') });
    runInContext('checkScheduleNamesOnEdit_ = testNameCheck', run.context);
    expect(() => run.edit('onScheduleNameCheckEdit')).not.toThrow();
    expect(names).toEqual(['checked']);
    expect(run.logs.join()).toContain('Sheets is busy');
  });

  it('never runs from the simple edit trigger, which can’t fetch, so without the installed one nothing is looked up', () => {
    const run = setup({ text: { english: linesOf(40) } });
    run.edit('onEdit');
    expect([run.fetched, run.toasts]).toEqual([[], []]);
    const source = (file: string) => readFileSync(join(process.cwd(), 'google-apps-script', file), 'utf8');
    const callers = SOURCES.filter((file) => /noticeLongWeeklyDataVerses_\(e\);/.test(source(file)));
    expect(callers).toEqual(['ScheduleAssignmentChecks.gs']);
    // No new kind of trigger, and no new scope.
    expect(source('WeeklyDataVerseNotice.gs')).not.toMatch(/ScriptApp|DriveApp|GmailApp|MailApp|UrlFetchApp|getUi/);
    expect(source('appsscript.json')).not.toContain('oauthScopes');
  });
});
