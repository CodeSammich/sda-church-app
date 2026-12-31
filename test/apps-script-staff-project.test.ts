import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createContext, runInContext } from 'node:vm';

const {
  SAVED_VERSION,
  buildSheetManifest,
  parseCreatedVersion,
  planStaffDeploy,
  withoutLibraryVersion,
} = require('../scripts/apps-script-staff.cjs');
const { findLiveEdits } = require('../scripts/apps-script-live-check.cjs');

// The staff project (#784): the code in google-apps-script/ becomes a
// standalone project used as the library `Staff`, and the bulletin sheet's own
// script is google-apps-script/sheet/, which only builds the menus and passes
// everything on.

const root = join(process.cwd(), 'google-apps-script');
const read = (path: string) => readFileSync(join(root, path), 'utf8');
const stub = read('sheet/BulletinMenus.gs');
const sheetManifest = read('sheet/appsscript.json');
const codeFiles = readdirSync(root).filter((name) => name.endsWith('.gs'));
const code = codeFiles.map(read).join('\n');

describe("the sheet's own script (#784)", () => {
  // Runs the stub with a Staff library that records each call.
  const loadStub = (staff: Record<string, (...args: unknown[]) => unknown> = {}) => {
    const calls: Array<[string, unknown[]]> = [];
    const menus: Array<[string, Array<[string, string]>]> = [];
    const Staff = new Proxy(staff, {
      get: (target, name: string) => (...args: unknown[]) => {
        calls.push([name, args]);
        return target[name] ? target[name](...args) : `${name} result`;
      },
    });
    const ui = {
      createMenu: (title: string) => {
        const items: Array<[string, string]> = [];
        const menu = {
          addItem: (label: string, handler: string) => (items.push([label, handler]), menu),
          addToUi: () => menus.push([title, items]),
        };
        return menu;
      },
    };
    const context = createContext({
      Staff,
      SpreadsheetApp: { getUi: () => ui },
      Logger: { log: () => undefined },
    });
    runInContext(stub, context);
    return { context, calls, menus };
  };

  it('builds the same menus as the code does in the sheet today', () => {
    const { context, menus } = loadStub();
    runInContext('onOpen()', context);
    const libraryMenu = [...code.matchAll(/\.addItem\('([^']+)', '([^']+)'\)/g)].map(([, label, handler]) => [
      label,
      handler,
    ]);

    expect(menus).toEqual([['Printed Bulletin', libraryMenu]]);
    for (const [, handler] of libraryMenu) {
      expect(runInContext(`typeof ${handler}`, context)).toBe('function');
    }
  });

  it('still builds the menu when the library fails', () => {
    const { context, menus, calls } = loadStub({
      showBulletinOpenNotices: () => {
        throw new Error('Library unavailable');
      },
    });
    runInContext('onOpen()', context);

    expect(menus).toHaveLength(1);
    expect(calls.map(([name]) => name)).toEqual(['showBulletinOpenNotices']);
  });

  it('passes each click, dialog call and edit to the library', () => {
    const { context, calls } = loadStub();
    Object.assign(context, { testEvent: { range: 'A1' }, testRequest: { date: '2026-12-26' } });

    expect(runInContext('createPrintedBulletinFromPrompt()', context)).toBe('openPrintedBulletinDialog result');
    expect(runInContext("getPrintedBulletinPromptData('2026-12-26', 'queens')", context)).toBe(
      'getPrintedBulletinPromptData result',
    );
    expect(runInContext('createPrintedBulletinFromRequest(testRequest)', context)).toBe(
      'createPrintedBulletinFromRequest result',
    );
    runInContext('onEdit(testEvent)', context);
    expect(calls).toEqual([
      ['openPrintedBulletinDialog', []],
      ['getPrintedBulletinPromptData', ['2026-12-26', 'queens']],
      ['createPrintedBulletinFromRequest', [{ date: '2026-12-26' }]],
      ['handleBulletinSheetEdit', [{ range: 'A1' }]],
    ]);
  });

  it('calls only public library functions that exist', () => {
    const used = [...new Set([...stub.matchAll(/Staff\.([A-Za-z0-9_]+)\(/g)].map(([, name]) => name))];

    expect(used.length).toBeGreaterThan(0);
    for (const name of used) {
      // A trailing underscore keeps a function out of a library's reach.
      expect({ name, public: !name.endsWith('_'), defined: new RegExp(`^function ${name}\\(`, 'm').test(code) }).toEqual({
        name,
        public: true,
        defined: true,
      });
    }
  });

  // The function at the end of each google.script.run chain, after its handlers.
  const dialogCalls = () => {
    const names = new Set<string>();
    for (const match of code.matchAll(/google\.script\.run/g)) {
      let index = (match.index ?? 0) + match[0].length;
      let last = '';
      for (;;) {
        const call = /^\.([A-Za-z0-9_]+)\(/.exec(code.slice(index));
        if (!call) break;
        index += call[0].length;
        for (let depth = 1; depth && index < code.length; index += 1) {
          depth += code[index] === '(' ? 1 : code[index] === ')' ? -1 : 0;
        }
        if (!/^with(Success|Failure)Handler$|^withUserObject$/.test(call[1])) last = call[1];
      }
      if (last) names.add(last);
    }
    return [...names].sort();
  };

  it("has every function a dialog calls, since a dialog can only call the sheet's own script", () => {
    const called = dialogCalls();

    expect(called).toEqual([
      'addScheduleNameToDictionary',
      'createPrintedBulletinFromRequest',
      'getPrintedBulletinPromptData',
      'getPrintedBulletinPromptWarning',
      'openNameDictionaryFromDialog',
    ]);
    for (const name of called) {
      expect(new RegExp(`^function ${name}\\(`, 'm').test(stub)).toBe(true);
    }
  });

  it('asks operators for the permissions the code uses', () => {
    // Each service the code uses, and the permission it needs. A service not
    // listed here fails this test, so a new one gets a decision.
    const permission: Record<string, string | null> = {
      SpreadsheetApp: 'spreadsheets',
      DocumentApp: 'documents',
      DriveApp: 'drive',
      Drive: 'drive',
      UrlFetchApp: 'script.external_request',
      HtmlService: 'script.container.ui',
      ScriptApp: 'script.scriptapp',
      Session: 'userinfo.email',
      CacheService: null,
      ContentService: null,
      LanguageApp: null,
      LockService: null,
      Logger: null,
      PropertiesService: null,
      Utilities: null,
    };
    const services: string[] = [
      ...new Set(
        // Not a comment's services/BibleService.ts.
        [...code.matchAll(/\b([A-Z][A-Za-z]*(?:App|Service)|Utilities|Logger|Session|Drive)\.(?!ts\b)[a-z]/g)].map(
          ([, name]) => name,
        ),
      ),
    ];
    const scopes = (JSON.parse(sheetManifest).oauthScopes as string[]).map((scope) =>
      scope.replace('https://www.googleapis.com/auth/', ''),
    );

    expect(services.filter((name) => !(name in permission))).toEqual([]);
    const needed = services
      .map((name) => permission[name])
      .filter((scope): scope is string => Boolean(scope));
    expect([...new Set(needed)].filter((scope) => !scopes.includes(scope))).toEqual([]);
  });

  it('keeps sheet/ out of the staff project', () => {
    expect(read('.claspignore').split('\n')).toContain('sheet/**');
  });
});

describe('the two-project deploy (#784)', () => {
  const ids = {
    sheetProjectId: 'sheet-project',
    staffProjectId: 'staff-project',
    staffDeploymentId: 'staff-deployment',
    description: 'Release/2.0.1',
  };

  it("updates the staff project first, then the old address, and replaces the sheet's script last", () => {
    const steps = planStaffDeploy({ ...ids, oldDeploymentId: 'old-deployment' });

    expect(steps.map((step: { scriptId: string; files: string; args: string[] }) => [step.scriptId, step.files, step.args.join(' ')])).toEqual([
      ['staff-project', 'code', 'push --force'],
      ['staff-project', 'code', 'create-version Release/2.0.1'],
      [
        'staff-project',
        'code',
        `create-deployment --versionNumber ${SAVED_VERSION} --deploymentId staff-deployment --description Release/2.0.1`,
      ],
      // The old address: the full code, and a version of it for the old
      // deployment (create-deployment saves one), as before.
      ['sheet-project', 'code', 'push --force'],
      ['sheet-project', 'code', 'create-deployment --deploymentId old-deployment --description Release/2.0.1'],
      ['sheet-project', 'sheet', 'push --force'],
    ]);
    expect(steps.filter((step: { savesVersion?: boolean }) => step.savesVersion)).toHaveLength(1);
    // clasp stops the deploy at the first failure, so nothing touches the
    // sheet's script until the staff project is done.
    const firstSheetStep = steps.findIndex((step: { scriptId: string }) => step.scriptId === 'sheet-project');
    expect(steps.slice(0, firstSheetStep).every((step: { scriptId: string }) => step.scriptId === 'staff-project')).toBe(true);
  });

  it('leaves the old address alone once it is retired', () => {
    const steps = planStaffDeploy({ ...ids, oldDeploymentId: '' });

    expect(steps.filter((step: { scriptId: string }) => step.scriptId === 'sheet-project')).toEqual([
      { scriptId: 'sheet-project', files: 'sheet', args: ['push', '--force'] },
    ]);
  });

  it("pins the sheet's library to the version the deploy saved", () => {
    const version = parseCreatedVersion('Created version 12.\n');
    const manifest = JSON.parse(buildSheetManifest(sheetManifest, 'staff-project', version));

    expect(version).toBe(12);
    expect(manifest.dependencies.libraries).toEqual([{ userSymbol: 'Staff', libraryId: 'staff-project', version: '12' }]);
    expect(manifest.dependencies.enabledAdvancedServices).toEqual(JSON.parse(sheetManifest).dependencies.enabledAdvancedServices);
    expect(manifest.webapp).toBeUndefined();
    expect(() => parseCreatedVersion('Error: no access')).toThrow(/version/);
  });

  it("accepts the sheet's live manifest from an earlier deploy, whatever its library version", () => {
    const live = { 'appsscript.json': withoutLibraryVersion(buildSheetManifest(sheetManifest, 'staff-project', 11)) };
    const next = { 'appsscript.json': withoutLibraryVersion(buildSheetManifest(sheetManifest, 'staff-project', 12)) };
    const edited = {
      'appsscript.json': withoutLibraryVersion(buildSheetManifest(sheetManifest, 'someone-else', 11)),
    };

    expect(findLiveEdits({ live, previous: [{}, {}], next })).toEqual([]);
    expect(findLiveEdits({ live: edited, previous: [{}, {}], next })).toEqual([
      { name: 'appsscript.json', reason: 'changed' },
    ]);
  });
});

describe('the staff project\'s setup (#784)', () => {
  const load = (options: { admin?: boolean; activeSheet?: boolean; drafts?: boolean } = {}) => {
    const { admin = true, activeSheet = false, drafts = true } = options;
    const sheet = { getName: () => 'Made-up Bulletin' };
    const triggers = [
      { getHandlerFunction: () => 'runBulletinOpenUpkeep', id: 'old upkeep' },
      { getHandlerFunction: () => 'noticeWeeklyDataVersesOnEdit', id: 'old notice' },
      { getHandlerFunction: () => 'runAutomaticBulletinDrafts', id: 'drafts' },
    ];
    const created: string[] = [];
    const deleted: string[] = [];
    const installedDrafts: string[] = [];
    const properties: Record<string, string> = {
      BULLETIN_SPREADSHEET_ID: 'made-up-sheet-id',
      PHYSICAL_BULLETIN_FOLDER_ID: 'made-up-folder',
    };
    const context = createContext({
      SpreadsheetApp: {
        getActiveSpreadsheet: () => (activeSheet ? sheet : null),
        openById: () => sheet,
      },
      PropertiesService: { getScriptProperties: () => ({ getProperty: (key: string) => properties[key] ?? null }) },
      ScriptApp: {
        getProjectTriggers: () => triggers,
        deleteTrigger: (trigger: { id: string }) => deleted.push(trigger.id),
        newTrigger: (handler: string) => {
          const builder = {
            forSpreadsheet: (target: unknown) => (expect(target).toBe(sheet), builder),
            onOpen: () => (created.push(`${handler} on open`), builder),
            onEdit: () => (created.push(`${handler} on edit`), builder),
            create: () => undefined,
          };
          return builder;
        },
      },
      Logger: { log: () => undefined },
    });
    runInContext(
      ['BulletinApi.gs', 'SabbathEncouragement.gs', 'BulletinScheduleMaintenance.gs', 'ScheduleAssignmentChecks.gs', 'PrintedBulletin.gs', 'StaffProject.gs']
        .map(read)
        .join('\n'),
      context,
    );
    Object.assign(context, { testAdmin: admin, testDrafts: (name: string) => installedDrafts.push(name) });
    runInContext('isPrintedBulletinAdmin_ = function () { return testAdmin; }', context);
    if (drafts) {
      runInContext("installAutomaticBulletinDrafts = function () { testDrafts('installed'); }", context);
    } else {
      runInContext('installAutomaticBulletinDrafts = undefined', context);
    }
    return { context, created, deleted, installedDrafts };
  };

  it('replaces its own triggers for the sheet, by its ID, and installs the automatic drafts', () => {
    const { context, created, deleted, installedDrafts } = load();

    runInContext('setUpStaffTriggers()', context);
    expect(deleted).toEqual(['old upkeep', 'old notice']);
    expect(created).toEqual(['runBulletinOpenUpkeep on open', 'noticeWeeklyDataVersesOnEdit on edit']);
    expect(installedDrafts).toEqual(['installed']);
    for (const handler of ['runBulletinOpenUpkeep', 'noticeWeeklyDataVersesOnEdit']) {
      expect(runInContext(`typeof ${handler}`, context)).toBe('function');
    }
  });

  it('works without the automatic drafts', () => {
    const { context, installedDrafts } = load({ drafts: false });

    expect(runInContext('setUpStaffTriggers().length', context)).toBe(2);
    expect(installedDrafts).toEqual([]);
  });

  it("is admin only, and refuses to run in the sheet's own script", () => {
    expect(() => runInContext('setUpStaffTriggers()', load({ admin: false }).context)).toThrow(/restricted/);
    const inSheet = load({ activeSheet: true });
    expect(() => runInContext('setUpStaffTriggers()', inSheet.context)).toThrow(/staff project/);
    expect(inSheet.created).toEqual([]);
  });

  it('checks every optional setting by its Script Property name', () => {
    const names = JSON.parse(runInContext('JSON.stringify(getStaffOptionalSettingNames_())', load().context) as string);

    expect(names).toHaveLength(13);
    for (const name of names) {
      // Each is a Script Property's name, not a missing config key (#784).
      expect(name).toMatch(/^[A-Z][A-Z0-9_]+$/);
    }
    expect(new Set(names).size).toBe(names.length);
    expect(names).not.toContain('PHYSICAL_BULLETIN_ADMIN_EMAILS');
  });

  it('reports the sheet, whether this account can set up the triggers, and the defaults in use, never values', () => {
    const admin = runInContext('authorizeStaffProject()', load().context) as string[];

    expect(admin).toEqual([
      'Authorized. The bulletin sheet is "Made-up Bulletin".',
      'This account can run setUpStaffTriggers.',
      'Optional settings that are set: PHYSICAL_BULLETIN_FOLDER_ID.',
      expect.stringMatching(/^Using the built-in default: PRINTED_BULLETIN_LATIN_FONT, PRINTED_BULLETIN_CJK_FONT, .*PRINTED_BULLETIN_QR_FOLDER_ID\.$/),
    ]);
    expect(admin.join('\n')).not.toContain('made-up-folder');
    const notAdmin = runInContext('authorizeStaffProject()', load({ admin: false }).context) as string[];
    expect(notAdmin[1]).toBe(
      "Before running setUpStaffTriggers, add this account's address to the Script Property PHYSICAL_BULLETIN_ADMIN_EMAILS.",
    );
  });

  it('passes an edit to the simple checks once, so the name check shows one alert', () => {
    const { context } = load();
    const ran: string[] = [];
    Object.assign(context, { testRan: (name: string) => ran.push(name) });
    runInContext(
      "onEdit = function () { testRan('onEdit'); }; checkScheduleNamesOnEdit_ = function () { testRan('dialog check'); };",
      context,
    );
    runInContext('handleBulletinSheetEdit({})', context);

    expect(ran).toEqual(['onEdit']);
  });

  it('runs the upkeep with a script lock where there is no document', () => {
    const { context } = load();
    Object.assign(context, {
      LockService: { getDocumentLock: () => null, getScriptLock: () => ({ tryLock: () => false }) },
    });

    expect(JSON.parse(runInContext('JSON.stringify(runBulletinScheduleMaintenance_())', context) as string)).toEqual({
      skipped: true,
      reason: 'another maintenance run is active',
    });
  });
});
