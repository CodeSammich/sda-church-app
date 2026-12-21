import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createContext, runInContext } from 'node:vm';

// The weekly automatic draft of the printed bulletin (#855). Every name,
// address and link here is made up.

const SABBATH = '2026-12-26';
const ADMIN = 'tech@example.org';
// 2026-12-26 is in standard time: New York is UTC−5.
const at = (time: string, date = SABBATH) => new Date(`${date}T${time}:00-05:00`);

const formatDate = (date: Date, timeZone: string, pattern: string) => {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    })
      .formatToParts(date)
      .map((part) => [part.type, part.value]),
  );
  const day = `${parts.year}-${parts.month}-${parts.day}`;
  if (pattern === 'yyyy-MM-dd') return day;
  if (pattern === 'yyyy-MM-dd HH:mm') return `${day} ${parts.hour}:${parts.minute}`;
  if (pattern === 'h:mm a') {
    const hour = Number(parts.hour);
    return `${hour % 12 || 12}:${parts.minute} ${hour < 12 ? 'AM' : 'PM'}`;
  }
  throw new Error(`No fake for ${pattern}`);
};

const loadAppsScript = (context: Record<string, unknown> = {}) => {
  const vmContext = createContext({
    Logger: { log: () => undefined },
    Utilities: { formatDate },
    Session: { getScriptTimeZone: () => 'America/New_York' },
    ...context,
  });
  runInContext(
    ['BulletinApi.gs', 'SabbathEncouragement.gs', 'PrintedBulletin.gs', 'PrintedBulletinAutomaticDrafts.gs']
      .map((file) => readFileSync(join(process.cwd(), 'google-apps-script', file), 'utf8'))
      .join('\n'),
    vmContext,
  );
  return vmContext;
};

const run = <T>(context: object, code: string): T => runInContext(code, context) as T;

describe('the schedule (#855)', () => {
  const context = loadAppsScript();
  const parse = (value: string | null) =>
    run<{ day: number; minutes: number; problem: string }>(
      context,
      `parseAutomaticDraftSchedule_(${JSON.stringify(value)})`,
    );

  it('is Saturday 9:30 am unless set, and reads a day and a 24-hour time', () => {
    expect(parse(null)).toEqual({ day: 6, minutes: 570, problem: '' });
    expect(parse('Friday 21:30')).toEqual({ day: 5, minutes: 1290, problem: '' });
    expect(parse('sat 8:05')).toEqual({ day: 6, minutes: 485, problem: '' });
  });

  it('uses the default, and says so, when it can’t read the setting', () => {
    for (const value of ['Saturday morning', 'SAT 25:00', '09:30']) {
      const schedule = parse(value);
      expect(schedule).toMatchObject({ day: 6, minutes: 570 });
      expect(schedule.problem).toContain(`"${value}"`);
    }
  });

  const sabbath = (now: Date, schedule = 'SAT 09:30') =>
    run<string | null>(
      Object.assign(context, { testNow: now }),
      `getAutomaticDraftSabbath_(getAutomaticDraftClock_(testNow), parseAutomaticDraftSchedule_(${JSON.stringify(schedule)}))`,
    );

  it('makes that same Saturday’s bulletin around 9:30 am New York time', () => {
    expect(sabbath(at('09:30'))).toBe(SABBATH);
    // The weekly trigger comes up to 15 minutes either side.
    expect(sabbath(at('09:15'))).toBe(SABBATH);
    expect(sabbath(at('09:12'))).toBe(SABBATH);
    expect(sabbath(at('09:45'))).toBe(SABBATH);
    // Retries go on for 3 hours, and no longer.
    expect(sabbath(at('12:29'))).toBe(SABBATH);
    expect(sabbath(at('09:05'))).toBeNull();
    expect(sabbath(at('12:31'))).toBeNull();
    // A run by hand on another day makes nothing.
    expect(sabbath(at('09:30', '2026-12-23'))).toBeNull();
    expect(sabbath(at('09:30', '2026-12-27'))).toBeNull();
  });

  it('makes the coming Sabbath’s when set to another day', () => {
    expect(sabbath(at('21:05', '2026-12-25'), 'FRI 21:00')).toBe(SABBATH);
    expect(sabbath(at('10:00', '2026-12-27'), 'SUN 09:30')).toBe('2027-01-02');
  });

  it('keeps New York time on the weekends the clocks change', () => {
    // Standard time ends early on Sunday 2027-03-14 and starts again on Sunday
    // 2027-11-07, so both Saturdays run at 9:30 local time.
    expect(sabbath(new Date('2027-03-13T14:30:00Z'))).toBe('2027-03-13');
    expect(sabbath(new Date('2027-03-20T13:30:00Z'))).toBe('2027-03-20');
    expect(sabbath(new Date('2027-11-06T13:30:00Z'))).toBe('2027-11-06');
    expect(sabbath(new Date('2027-11-13T14:30:00Z'))).toBe('2027-11-13');
    // An hour off is outside the window on either side.
    expect(sabbath(new Date('2027-03-20T14:30:00Z'))).toBe('2027-03-20');
    expect(sabbath(new Date('2027-03-20T12:00:00Z'))).toBeNull();
  });
});

describe('the skip setting (#855)', () => {
  const context = loadAppsScript();
  const parse = (value: string) =>
    run<{ off: boolean; sabbaths: Record<string, string[]>; problems: string[] }>(
      context,
      `parseAutomaticDraftSkip_(${JSON.stringify(value)})`,
    );

  it('skips whole Sabbaths, or one location, and “off” stops every week', () => {
    expect(parse('2026-12-26, 2027-01-02 brooklyn')).toEqual({
      off: false,
      sabbaths: { '2026-12-26': ['queens', 'brooklyn'], '2027-01-02': ['brooklyn'] },
      problems: [],
    });
    expect(parse('OFF').off).toBe(true);
    expect(parse('').sabbaths).toEqual({});
  });

  it('skips nothing for what it can’t read, and lists it', () => {
    // A Friday, a place that isn't a location, and a US date.
    expect(parse('2026-12-25; 2026-12-26 manhattan; 12/26/2026')).toEqual({
      off: false,
      sabbaths: {},
      problems: ['2026-12-25', '2026-12-26 manhattan', '12/26/2026'],
    });
  });
});

describe('which location gets a draft (#855)', () => {
  const context = loadAppsScript();
  const decide = (facts: object) => run<string>(context, `decideAutomaticDraft_(${JSON.stringify(facts)})`);

  it('skips first, then leaves it to a hand copy, then to a draft someone edited', () => {
    expect(decide({ skipped: true, handCopy: true, draftEdited: true })).toBe('skipped');
    expect(decide({ handCopy: true, draftEdited: true })).toBe('hand');
    expect(decide({ draftEdited: true })).toBe('edited');
    expect(decide({})).toBe('make');
  });
});

type FakeFile = { id: string; name: string; folder: string; trashed: boolean; updated: number };

// Fake Drive, Docs, triggers and the log, with each location's folder, and the
// bulletin's data and layouts stood in for (the preview test below runs the
// real ones).
const setup = (options: { properties?: Record<string, string>; now?: Date } = {}) => {
  const properties: Record<string, string> = { ...options.properties };
  const files: Record<string, FakeFile> = {};
  const folders: Record<string, { id: string; name: string; parent: string }> = {};
  const triggers: Array<Record<string, unknown>> = [];
  const logs: string[] = [];
  const rendered: string[] = [];
  let count = 0;
  const clock = { now: (options.now ?? at('09:30')).getTime() };
  const iterate = <T>(items: T[]) => ({ hasNext: () => items.length > 0, next: () => items.shift() as T });

  const fileApi = (file: FakeFile) => ({
    getId: () => file.id,
    getName: () => file.name,
    setName: (name: string) => {
      file.name = name;
    },
    getUrl: () => `https://drive.example/${file.id}`,
    isTrashed: () => file.trashed,
    setTrashed: (trashed: boolean) => {
      file.trashed = trashed;
    },
    getLastUpdated: () => new Date(file.updated),
    moveTo: (folder: { id: string }) => {
      file.folder = folder.id;
    },
    getParents: () => iterate([folderApi(file.folder)]),
  });
  const folderApi = (id: string): Record<string, unknown> => ({
    id,
    isTrashed: () => false,
    getFoldersByName: (name: string) =>
      iterate(
        Object.values(folders)
          .filter((folder) => folder.parent === id && folder.name === name)
          .map((folder) => folderApi(folder.id)),
      ),
    createFolder: (name: string) => {
      const folder = { id: `folder-${++count}`, name, parent: id };
      folders[folder.id] = folder;
      return folderApi(folder.id);
    },
    getFilesByName: (name: string) =>
      iterate(
        Object.values(files)
          .filter((file) => file.folder === id && file.name === name)
          .map(fileApi),
      ),
  });
  const addFile = (name: string, folder: string) => {
    const file = { id: `file-${++count}`, name, folder, trashed: false, updated: clock.now };
    files[file.id] = file;
    return file;
  };
  const documentApi = (file: FakeFile) => ({
    getId: () => file.id,
    getUrl: () => `https://docs.example/${file.id}`,
    saveAndClose: () => {
      file.updated = clock.now;
    },
  });
  const triggerBuilder = (handler: string) => {
    const trigger: Record<string, unknown> = { handler };
    const set = (key: string, value: unknown) => {
      trigger[key] = value;
      return builder;
    };
    const builder = {
      timeBased: () => builder,
      onWeekDay: (day: string) => set('weekDay', day),
      atHour: (hour: number) => set('atHour', hour),
      nearMinute: (minute: number) => set('nearMinute', minute),
      at: (date: Date) => set('at', date.getTime()),
      create: () => {
        triggers.push(trigger);
        return trigger;
      },
    };
    return builder;
  };

  const context = loadAppsScript({
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: (key: string) => properties[key] ?? null,
        setProperty: (key: string, value: string) => {
          properties[key] = value;
        },
        deleteProperty: (key: string) => {
          delete properties[key];
        },
      }),
    },
    LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock: () => undefined }) },
    DriveApp: {
      getFileById: (id: string) => {
        if (!files[id]) throw new Error('No such file');
        return fileApi(files[id]);
      },
      getFolderById: (id: string) => folderApi(id),
    },
    DocumentApp: {
      create: (title: string) => documentApi(addFile(title, 'my-drive')),
      openById: (id: string) => documentApi(files[id]),
    },
    Logger: { log: (line: unknown) => logs.push(String(line)) },
    ScriptApp: {
      WeekDay: Object.fromEntries(
        ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'].map((day) => [day, day]),
      ),
      newTrigger: triggerBuilder,
      getProjectTriggers: () => triggers.map((trigger) => ({ getHandlerFunction: () => trigger.handler, trigger })),
      deleteTrigger: (wrapped: { trigger: object }) => {
        triggers.splice(triggers.indexOf(wrapped.trigger as (typeof triggers)[number]), 1);
      },
    },
    world: { clock, rendered, addFile, verseProblems: {} as Record<string, string>, failures: {} as Record<string, number> },
  });
  run(
    context,
    `
    getAutomaticDraftTime_ = function () { return world.clock.now; };
    prunePrintedBulletinProperties_ = function () { return 0; };
    preparePrintedBulletinToRender_ = function (date, format, location) {
      return {
        bulletin: { queens: {}, brooklyn: {} },
        nextBulletin: null,
        format: format === 'auto' ? 'communion' : format,
        scheduleNotSet: false,
        verseProblem: world.verseProblems[location] || '',
      };
    };
    renderPrintedBulletinDocument_ = function (document, bulletin, next, format, location) {
      world.rendered.push(location);
      if (world.onRender) world.onRender(location);
    };
    makePrintedBulletinWordCopyFile_ = function (file) {
      var location = file.getName().indexOf('Holy Communion') !== -1 ? 'queens' : 'brooklyn';
      if (world.failures[location]) {
        world.failures[location]--;
        throw new Error('Google Drive could not export the Doc as Word (500).');
      }
      var name = file.getName() + PRINTED_BULLETIN_WORD_COPY.nameSuffix;
      var folder = file.getParents().next();
      return { file: DriveApp.getFileById(world.addFile(name, folder.id).id), name: name };
    };
    `,
  );
  const runAt = (date: Date) => {
    clock.now = date.getTime();
    return run<string>(Object.assign(context, { testNow: date }), 'runAutomaticBulletinDraftsAt_(testNow)');
  };
  const record = () => JSON.parse(properties[`PHYSICAL_BULLETIN_AUTO_${SABBATH}`] ?? 'null');
  const world = (context as unknown as { world: Record<string, unknown> }).world;
  const live = () => Object.values(files).filter((file) => !file.trashed);
  const folderOf = (file: FakeFile) => folders[file.folder];
  return { context, properties, files, folders, triggers, logs, rendered, runAt, record, world, live, folderOf, addFile };
};

const QUEENS_FOLDER = '1S5Z2ls_ixCb2-ToTsU-T4ImJrf0vJ8Lu';
const BROOKLYN_FOLDER = '1C1L98At-T_a9Dyq7mo-ZPCj2FkHddx3J';
const RECORD = `PHYSICAL_BULLETIN_AUTO_${SABBATH}`;
const logLine = (location: string, what: string) => `Automatic draft, ${location}, ${SABBATH}: ${what}.`;

describe('the weekly run (#855)', () => {
  it('makes each location’s draft and Word copy in its Automatic drafts folder, logs it, and leaves them there', () => {
    const { runAt, live, folderOf, record, logs, triggers } = setup();

    expect(runAt(at('09:30'))).toBe('finished');

    const made = live().map((file) => [file.name, folderOf(file)]);
    expect(made).toEqual([
      ['2026-12-26 Bulletin - Holy Communion (automatic draft)', { id: 'folder-2', name: 'Automatic drafts', parent: QUEENS_FOLDER }],
      ['2026-12-26 Bulletin - Holy Communion (automatic draft) (Word, Songti TC).docx', expect.objectContaining({ id: 'folder-2' })],
      ['2026-12-26 Bulletin - Regular Worship (automatic draft)', { id: 'folder-5', name: 'Automatic drafts', parent: BROOKLYN_FOLDER }],
      ['2026-12-26 Bulletin - Regular Worship (automatic draft) (Word, Songti TC).docx', expect.objectContaining({ id: 'folder-5' })],
    ]);
    expect(record()).toMatchObject({ done: true, locations: { queens: { status: 'made' }, brooklyn: { status: 'made' } } });
    expect(record().claimedAt).toBeUndefined();
    expect(logs).toEqual([logLine('queens', 'made (communion)'), logLine('brooklyn', 'made (regular)')]);
    expect(triggers).toEqual([]);

    // Another run that morning, or one by hand later in the week, changes nothing.
    expect(runAt(at('10:40'))).toBe('done or running');
    expect(runAt(at('09:30', '2026-12-30'))).toBe('not due');
    expect(live()).toHaveLength(4);
  });

  it('makes nothing when run by hand away from the set time', () => {
    const { runAt, live, logs, properties } = setup();

    expect(runAt(at('09:30', '2026-12-23'))).toBe('not due');
    expect(runAt(at('08:00'))).toBe('not due');
    expect(live()).toEqual([]);
    expect(properties[RECORD]).toBeUndefined();
    expect(logs[0]).toBe('Not around the set time, SAT 09:30: no drafts.');
  });

  it('goes by the installed time, and logs a setting changed without installing again', () => {
    const { runAt, logs, rendered } = setup({
      properties: { PRINTED_BULLETIN_AUTO_SCHEDULE: 'SAT 11:00', PRINTED_BULLETIN_AUTO_INSTALLED: 'SAT 09:30' },
    });

    expect(runAt(at('09:30'))).toBe('finished');
    expect(rendered).toEqual(['queens', 'brooklyn']);
    expect(logs[0]).toBe(
      'PRINTED_BULLETIN_AUTO_SCHEDULE is SAT 11:00, but the trigger runs at SAT 09:30. Run installAutomaticBulletinDrafts to change it.',
    );
  });

  it('makes no draft where a hand copy exists', () => {
    const { runAt, addFile, properties, live, rendered, record, logs } = setup();
    const hand = addFile('2026-12-26 Bulletin - Holy Communion', QUEENS_FOLDER);
    properties[`PHYSICAL_BULLETIN_DOC_ID_QUEENS_${SABBATH}`] = hand.id;

    runAt(at('09:30'));

    expect(rendered).toEqual(['brooklyn']);
    expect(record().locations.queens).toEqual({ status: 'hand' });
    expect(live().filter((file) => file.name.includes('automatic draft'))).toHaveLength(2);
    expect(logs[0]).toBe(logLine('queens', 'not made: the hand copy exists'));
  });

  it('lets a hand copy made while the draft rendered win, trashing the draft’s Word copy', () => {
    const { runAt, addFile, properties, world, record, files } = setup();
    world.onRender = (location: string) => {
      if (location === 'queens') {
        properties[`PHYSICAL_BULLETIN_DOC_ID_QUEENS_${SABBATH}`] = addFile('2026-12-26 Bulletin - Holy Communion', QUEENS_FOLDER).id;
      }
    };

    runAt(at('09:30'));

    expect(record().locations.queens.status).toBe('hand');
    const draftWord = Object.values(files).find((file) => file.name.endsWith('Communion (automatic draft) (Word, Songti TC).docx'));
    expect(draftWord?.trashed).toBe(true);
  });

  it('trashes the draft’s Word copy when someone makes the hand copy, so the week has one .docx', () => {
    const { runAt, context, record, files } = setup();
    runAt(at('09:30'));
    const queensWord = record().locations.queens.docx;

    run(context, `trashAutomaticDraftWordCopy_(PropertiesService.getScriptProperties(), 'queens', '${SABBATH}')`);

    expect(files[queensWord].trashed).toBe(true);
    expect(record().locations.queens).toMatchObject({ docx: '', replacedByHand: true });
    // The draft's Doc stays, and Brooklyn's Word copy too.
    expect(files[record().locations.queens.doc].trashed).toBe(false);
    expect(files[record().locations.brooklyn.docx].trashed).toBe(false);
    // Create does it, inside the lock, as it trashes the old PDFs.
    expect(run<string>(context, 'createPrintedBulletinUnlocked_.toString()')).toContain(
      'trashPrintedBulletinPdf_(properties, location, date);\n  trashAutomaticDraftWordCopy_(properties, location, date);',
    );
  });

  it('never makes a draft again once someone has edited it, and remakes one in place that nobody has', () => {
    const { runAt, addFile, properties, files, rendered, record, logs } = setup();
    const edited = addFile('2026-12-26 Bulletin - Holy Communion (automatic draft)', 'folder-x');
    const untouched = addFile('2026-12-26 Bulletin - Regular Worship (automatic draft)', 'folder-y');
    // An earlier try recorded both, and someone has since edited Queens'.
    properties[RECORD] = JSON.stringify({
      locations: {
        queens: { status: 'retry', tries: 1, doc: edited.id, updated: edited.updated },
        brooklyn: { status: 'retry', tries: 1, doc: untouched.id, updated: untouched.updated },
      },
    });
    files[edited.id].updated += 60000;

    runAt(at('09:35'));

    expect(rendered).toEqual(['brooklyn']);
    expect(record().locations.queens).toMatchObject({ status: 'edited', doc: edited.id });
    expect(record().locations.brooklyn).toMatchObject({ status: 'made', doc: untouched.id });
    expect(logs[0]).toBe(logLine('queens', 'left as it is: someone edited the draft'));
  });

  it('skips the Sabbaths and locations the setting names, and stops altogether when off', () => {
    const one = setup({ properties: { PRINTED_BULLETIN_AUTO_SKIP: `${SABBATH} brooklyn` } });
    one.runAt(at('09:30'));
    expect(one.rendered).toEqual(['queens']);
    expect(one.logs[1]).toBe(logLine('brooklyn', 'skipped, as PRINTED_BULLETIN_AUTO_SKIP says'));

    const both = setup({ properties: { PRINTED_BULLETIN_AUTO_SKIP: SABBATH } });
    expect(both.runAt(at('09:30'))).toBe('finished');
    expect(both.rendered).toEqual([]);

    const off = setup({ properties: { PRINTED_BULLETIN_AUTO_SKIP: 'off' } });
    expect(off.runAt(at('09:30'))).toBe('off');
    expect(off.logs).toEqual(['PRINTED_BULLETIN_AUTO_SKIP is off: no drafts.']);
    expect(off.triggers).toEqual([]);

    // What it can't read skips nothing, and is logged.
    const unread = setup({ properties: { PRINTED_BULLETIN_AUTO_SKIP: '2026-12-25' } });
    unread.runAt(at('09:30'));
    expect(unread.rendered).toEqual(['queens', 'brooklyn']);
    expect(unread.logs[0]).toContain('PRINTED_BULLETIN_AUTO_SKIP: "2026-12-25" can\'t be read, so it skips nothing.');
  });

  it('makes no draft for a location whose Weekly Data has no verse, and logs why', () => {
    const { runAt, world, live, logs, record } = setup();
    (world.verseProblems as Record<string, string>).brooklyn = 'no verse';

    runAt(at('09:30'));

    expect(live().filter((file) => file.name.includes('Regular Worship'))).toEqual([]);
    expect(record().locations.brooklyn.status).toBe('notMade');
    expect(logs[1]).toBe(logLine('brooklyn', 'not made: Weekly Data has no readable Bible Verses'));
  });

  it('tries a failed location again 5 minutes later, 3 times, then logs it, leaving no half-made Doc', () => {
    const { runAt, world, triggers, record, files, logs } = setup();
    (world.failures as Record<string, number>).brooklyn = 3;

    expect(runAt(at('09:30'))).toBe('continues');
    expect(record().locations.brooklyn).toMatchObject({ status: 'retry', tries: 1 });
    expect(triggers).toEqual([{ handler: 'runAutomaticBulletinDraftsSoon', at: at('09:35').getTime() }]);

    // Too soon: it waits for its time.
    expect(runAt(at('09:32'))).toBe('continues');
    expect(record().locations.brooklyn.tries).toBe(1);

    runAt(at('09:35'));
    expect(runAt(at('09:40'))).toBe('finished');
    expect(record()).toMatchObject({ done: true, locations: { brooklyn: { status: 'failed', tries: 3 } } });
    expect(logs[logs.length - 1]).toBe(
      logLine('brooklyn', 'failed 3 times; make it by hand: Google Drive could not export the Doc as Word (500).'),
    );
    // Each failed try's Doc went to the trash.
    const brooklynDocs = Object.values(files).filter((file) => file.name.includes('Regular Worship'));
    expect(brooklynDocs.map((file) => file.trashed)).toEqual([true, true, true]);
  });

  it('leaves a location for a run a minute later when the first took long, within Apps Script’s 6 minutes', () => {
    const { runAt, world, triggers, rendered, record } = setup();
    const clock = world.clock as { now: number };
    world.onRender = () => {
      clock.now += 200000;
    };

    expect(runAt(at('09:30'))).toBe('continues');
    expect(rendered).toEqual(['queens']);
    expect(triggers).toEqual([{ handler: 'runAutomaticBulletinDraftsSoon', at: at('09:30').getTime() + 260000 }]);

    expect(runAt(at('09:35'))).toBe('finished');
    expect(rendered).toEqual(['queens', 'brooklyn']);
    expect(record().done).toBe(true);
  });

  it('lets only one run work on a week at a time', () => {
    const { runAt, properties, rendered } = setup();
    properties[RECORD] = JSON.stringify({ locations: {}, claimedAt: at('09:30').getTime() });

    expect(runAt(at('09:33'))).toBe('done or running');
    expect(rendered).toEqual([]);
    // One that stopped without letting go is taken over after 7 minutes.
    expect(runAt(at('09:38'))).toBe('finished');
  });
});

describe('installing the weekly drafts (#855)', () => {
  const asUser = (context: object, email: string) =>
    Object.assign(context, {
      Session: {
        getScriptTimeZone: () => 'America/New_York',
        getActiveUser: () => ({ getEmail: () => email }),
        getEffectiveUser: () => ({ getEmail: () => email }),
      },
    });

  it('only an admin can, and it adds one weekly trigger for Saturday around 9:30 am', () => {
    const { context, triggers, properties } = setup({ properties: { PHYSICAL_BULLETIN_ADMIN_EMAILS: ADMIN } });

    expect(() => run(asUser(context, 'helper@example.org'), 'installAutomaticBulletinDrafts()')).toThrow(
      'This setup action is restricted',
    );
    expect(triggers).toEqual([]);
    run(asUser(context, ADMIN), 'installAutomaticBulletinDrafts()');
    // Safe to run twice: it replaces its own trigger, and a pending one-off.
    triggers.push({ handler: 'runAutomaticBulletinDraftsSoon', at: 0 }, { handler: 'someOtherJob' });
    run(asUser(context, ADMIN), 'installAutomaticBulletinDrafts()');
    expect(triggers).toEqual([
      { handler: 'someOtherJob' },
      { handler: 'runAutomaticBulletinDrafts', weekDay: 'SATURDAY', atHour: 9, nearMinute: 30 },
    ]);
    expect(properties.PRINTED_BULLETIN_AUTO_INSTALLED).toBe('SAT 09:30');

    run(asUser(context, ADMIN), 'uninstallAutomaticBulletinDrafts()');
    expect(triggers).toEqual([{ handler: 'someOtherJob' }]);
    expect(properties.PRINTED_BULLETIN_AUTO_INSTALLED).toBeUndefined();
  });

  it('follows a changed time, and keeps the trigger it has when it can’t read the setting', () => {
    const { context, triggers, properties } = setup({
      properties: { PHYSICAL_BULLETIN_ADMIN_EMAILS: ADMIN, PRINTED_BULLETIN_AUTO_SCHEDULE: 'Friday 21:00' },
    });
    run(asUser(context, ADMIN), 'installAutomaticBulletinDrafts()');
    expect(triggers).toEqual([{ handler: 'runAutomaticBulletinDrafts', weekDay: 'FRIDAY', atHour: 21, nearMinute: 0 }]);
    expect(properties.PRINTED_BULLETIN_AUTO_INSTALLED).toBe('FRI 21:00');

    properties.PRINTED_BULLETIN_AUTO_SCHEDULE = 'Saturday morning';
    expect(() => run(asUser(context, ADMIN), 'installAutomaticBulletinDrafts()')).toThrow('"Saturday morning"');
    expect(triggers).toHaveLength(1);
    expect(properties.PRINTED_BULLETIN_AUTO_INSTALLED).toBe('FRI 21:00');
  });

  it('adds nothing to onOpen, and nothing in the scripts sends mail', () => {
    const { context } = setup();
    // onOpen is menus and its upkeep only (#639).
    expect(run<string>(context, 'onOpen.toString()')).not.toMatch(/AutomaticBulletinDrafts|AutomaticDraft|ScriptApp|MailApp/);
    // No mail, so the project asks for no permission to send it.
    const dir = join(process.cwd(), 'google-apps-script');
    for (const file of readdirSync(dir).filter((name) => name.endsWith('.gs'))) {
      expect([file, readFileSync(join(dir, file), 'utf8')]).not.toEqual([file, expect.stringMatching(/MailApp|GmailApp/)]);
    }
  });
});
