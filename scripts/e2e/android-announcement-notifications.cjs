#!/usr/bin/env node
/**
 * The announcements' notice (#709) on an Android emulator (#929): the phone's
 * own alarm posts it, Android shows it in the notification shade, and a tap
 * opens the bulletin, which Jest can't reach. The rules (when, which
 * Sabbath, which words) have their own tests in
 * test/announcement-notifications.test.ts; this checks that what they decide
 * reaches the shade.
 *
 * Each case starts from a cleared app: it saves the member's choices (on or
 * off, language, location) where the app keeps them, as the key-screen
 * capture does (scripts/capture-android-screens.cjs), allows notifications
 * with `pm grant`, and sets the emulator's clock to a Friday in New York. So
 * nothing waits for a real Friday, and the app has no test hook: it runs as a
 * member's does. The bulletin is the key-screens build's made-up one
 * (services/KeyScreensFixtures.ts), so no live sheet, Apps Script or member's
 * name is involved, and the expected text below is its text.
 *
 * The prompt cases start with notifications not yet allowed, and go through
 * the switch in the bulletin's Announcements box (#933, #956):
 * - allow: the switch brings the phone's question; allowing it posts the
 *   notice at once, since it's Friday after 9 am, and the switch shows on.
 *   Turning the switch off then shows it off, and leaves the notice already
 *   posted in the shade, as the native module's cancel means to.
 * - deny: nothing is posted, and the switch stays off.
 *
 * The delivery cases:
 * - closed: set before 9 am, the notice waits for its alarm. The app is then
 *   killed, and the alarm posts it at 9 am. A tap opens the bulletin; opening
 *   the app again posts nothing more.
 * - Traditional and Simplified Chinese, after 9 am: posted at once, in the
 *   member's language.
 * - Brooklyn, whose made-up week has no announcement, and Queens with the
 *   switch off: nothing is posted.
 *
 * Screenshots of the shade and the bulletin, and a summary, go to --out.
 *
 *   node scripts/e2e/android-announcement-notifications.cjs --out <dir>
 *
 * The key-screens build (EXPO_PUBLIC_KEY_SCREENS=1) must be installed on the
 * only connected emulator, from an image that allows `adb root`
 * (google_apis). ADB names the adb to use (default adb). Node 22.5 or later,
 * for node:sqlite. It changes the emulator's clock and time zone, so don't run
 * it on an emulator in other use.
 */
const { execFileSync } = require('node:child_process');
const { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const {
  STORAGE_DATABASE,
  becomeRoot,
  installStorageCommands,
  previewPackage,
  writeStorage,
} = require('../capture-android-screens.cjs');

const ADB = process.env.ADB || 'adb';
const TIME_ZONE = 'America/New_York';
// A Friday in winter, New York standard time (UTC−5): the notice's window is
// 9 am to sunset, about 4:45 pm.
const FRIDAY = '2027-01-08';
// The notice's id on Android (AnnouncementNotifications.kt).
const NOTIFICATION_ID = 709;

const QUEENS_ENGLISH = 'Fellowship lunch after the service.\nPrayer meeting on Wednesday at 7:30 pm.';

/**
 * Each case: the member's choices, the clock, and the notice the shade must
 * show, or null for none. test/announcement-notifications-e2e.test.ts checks
 * these texts against the app's own, from the made-up bulletin.
 */
const CASES = [
  {
    name: 'english-queens-closed',
    language: 'en',
    location: 'queens',
    on: true,
    time: '08:57:00',
    closed: true,
    tap: true,
    expect: { title: 'Announcements · Queens', body: QUEENS_ENGLISH },
  },
  {
    name: 'traditional-queens',
    language: 'zh',
    location: 'queens',
    on: true,
    time: '10:00:00',
    expect: { title: '報告事項 · 皇后區', body: '崇拜後有愛筵。\n週三晚上 7:30 有禱告會。' },
  },
  {
    name: 'simplified-queens',
    language: 'zh-cn',
    location: 'queens',
    on: true,
    time: '10:00:00',
    expect: { title: '报告事项 · 皇后区', body: '崇拜后有爱筵。\n周三晚上 7:30 有祷告会。' },
  },
  { name: 'brooklyn-none', language: 'en', location: 'brooklyn', on: true, time: '10:00:00', expect: null },
  { name: 'queens-off', language: 'en', location: 'queens', on: false, time: '10:00:00', expect: null },
];

/**
 * The prompt cases: notifications not yet allowed, and the member answers the
 * phone's question. The switch's words are the bulletin's English labels
 * (notifyMe and notifyMeNote in app/(tabs)/home/bulletin.tsx).
 */
const SWITCH_LABEL = 'Notify me, Friday 9 am only';
const PROMPT_CASES = [
  {
    name: 'prompt-allow',
    language: 'en',
    location: 'queens',
    on: false,
    time: '10:00:00',
    answer: 'allow',
    expect: { title: 'Announcements · Queens', body: QUEENS_ENGLISH },
  },
  { name: 'prompt-deny', language: 'en', location: 'queens', on: false, time: '10:00:00', answer: 'deny', expect: null },
];
// The buttons of Android's permission question.
const PERMISSION_BUTTONS = {
  allow: 'com.android.permissioncontroller:id/permission_allow_button',
  deny: 'com.android.permissioncontroller:id/permission_deny_button',
};

/** This version's "What's new", already seen, as the key screens set it. */
const whatsNewVersion = () =>
  readFileSync(join(__dirname, '..', '..', 'constants', 'WhatsNew.ts'), 'utf8').match(/WHATS_NEW_VERSION = '([^']+)'/)[1];

/** What the app reads at launch for a case (the keys in services/AnnouncementNotifications.ts and BulletinService.ts). */
const storageFor = (testCase) => ({
  'has-completed-setup': 'true',
  'whats-new-seen': whatsNewVersion(),
  'user-theme': 'light',
  'user-text-scale': '1',
  'user-language': testCase.language,
  'preferred-bulletin-location': testCase.location,
  announcementNotifications: testCase.on ? 'on' : 'off',
});

/** The case's clock, in ms since 1970: its time on the Friday, in New York standard time. */
const clockFor = (testCase) => Date.parse(`${FRIDAY}T${testCase.time}-05:00`);

/**
 * The app's notice in `dumpsys notification --noredact`: { title, body }, or
 * null. The body is the big text, which may run over several lines, up to the
 * next extra.
 */
const parseNotification = (dump, pkg, id = NOTIFICATION_ID) => {
  const records = dump.split(/\n(?=\s*NotificationRecord\()/);
  const record = records.find((block) => block.includes(`pkg=${pkg} `) && new RegExp(`\\bid=${id}\\b`).test(block));
  if (!record) return null;
  const extra = (name) => {
    const match = record.match(new RegExp(`\\n\\s*android\\.${name}=String \\(([\\s\\S]*?)\\)\\n\\s*(?:android\\.[\\w.]+=|\\})`));
    return match ? match[1] : null;
  };
  return { title: extra('title'), body: extra('bigText') ?? extra('text') };
};

/**
 * The first node in a uiautomator dump whose `attribute` (text, content-desc
 * or resource-id) is `value`, or with `startsWith` begins with it: its middle,
 * and whether it's checked. Or null.
 */
const findNode = (xml, value, attribute = 'text', { startsWith = false } = {}) => {
  const escaped = value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const pattern = escaped.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + (startsWith ? '[^"]*' : '');
  const node = xml.match(new RegExp(`<node [^>]*\\b${attribute}="${pattern}"[^>]*>`));
  const bounds = node && node[0].match(/bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/);
  if (!bounds) return null;
  const [, x1, y1, x2, y2] = bounds.map(Number);
  return { x: Math.round((x1 + x2) / 2), y: Math.round((y1 + y2) / 2), checked: /\bchecked="true"/.test(node[0]) };
};

// ---------- The emulator ----------

const adb = (...args) => execFileSync(ADB, args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
const shell = (command) => adb('shell', command);
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const waitFor = async (check, { seconds, every = 2 }) => {
  const until = Date.now() + seconds * 1000;
  for (;;) {
    const result = check();
    if (result || Date.now() > until) return result;
    await sleep(every * 1000);
  }
};

const notificationNow = (pkg) => parseNotification(shell('dumpsys notification --noredact'), pkg);
const running = (pkg) => shell(`pidof ${pkg} || true`).trim() !== '';
// A fresh dump each time: a failed one leaves nothing, not the last screen.
const uiDump = () => {
  shell('rm -f /sdcard/e2e-ui.xml; uiautomator dump /sdcard/e2e-ui.xml >/dev/null 2>&1 || true');
  return shell('cat /sdcard/e2e-ui.xml 2>/dev/null || true');
};
const screenshot = (out, name) => {
  writeFileSync(join(out, `${name}.png`), execFileSync(ADB, ['exec-out', 'screencap', '-p'], { maxBuffer: 64 * 1024 * 1024 }));
};

const setClock = (ms) => {
  shell('settings put global auto_time 0');
  shell('settings put global auto_time_zone 0');
  shell(`cmd alarm set-timezone ${TIME_ZONE} 2>/dev/null || setprop persist.sys.timezone ${TIME_ZONE}`);
  shell(`cmd alarm set-time ${ms} 2>/dev/null || date -u @${Math.floor(ms / 1000)} >/dev/null`);
  const zone = shell('date +%Z').trim();
  const drift = Math.abs(Number(shell('date +%s').trim()) * 1000 - ms);
  if (zone !== 'EST' || drift > 60000) throw new Error(`The clock didn't set: ${shell('date').trim()}`);
};

/**
 * A cleared app with the case's choices saved and the clock set. Notifications
 * are allowed, or with `ask`, not yet asked about, so the phone asks.
 */
const prepare = (pkg, testCase, work, { ask = false } = {}) => {
  shell(`am force-stop ${pkg}`);
  shell(`pm clear ${pkg}`);
  if (notificationNow(pkg)) throw new Error('A notice from the last case is still in the shade.');
  if (ask) {
    shell(`pm revoke ${pkg} android.permission.POST_NOTIFICATIONS`);
    shell(`pm clear-permission-flags ${pkg} android.permission.POST_NOTIFICATIONS user-set user-fixed`);
  } else {
    shell(`pm grant ${pkg} android.permission.POST_NOTIFICATIONS`);
  }
  const database = join(work, `${testCase.name}.db`);
  writeStorage(database, storageFor(testCase));
  const pushed = `/data/local/tmp/${STORAGE_DATABASE}-e2e`;
  adb('push', database, pushed);
  shell(installStorageCommands(pkg, pushed));
  setClock(clockFor(testCase));
  shell('input keyevent KEYCODE_WAKEUP');
  shell('wm dismiss-keyguard');
};

const launch = (pkg) => shell(`monkey -p ${pkg} -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1`);
// Scrolled to the Announcements box, as the key-screens build allows (#562).
const openBulletin = (pkg) =>
  shell(`am start -W -a android.intent.action.VIEW -d 'sdachurchapp://home/bulletin?section=announcements' ${pkg}`);
const allowed = (pkg) => /android\.permission\.POST_NOTIFICATIONS: granted=true/.test(shell(`dumpsys package ${pkg}`));

const expectNotice = (testCase, seen) => {
  if (!seen) throw new Error('No notice reached the shade.');
  for (const field of ['title', 'body']) {
    if (seen[field] !== testCase.expect[field]) {
      throw new Error(`The notice's ${field} is ${JSON.stringify(seen[field])}, not ${JSON.stringify(testCase.expect[field])}.`);
    }
  }
};

const runCase = async (pkg, testCase, out, work) => {
  prepare(pkg, testCase, work);
  launch(pkg);
  if (!testCase.expect) {
    // The app looks as it opens; give it time to post anything it would.
    await sleep(30000);
    const seen = notificationNow(pkg);
    if (seen) throw new Error(`A notice was posted: ${JSON.stringify(seen)}.`);
    return;
  }

  if (testCase.closed) {
    // Before 9 am the app only sets the alarm.
    await sleep(30000);
    if (notificationNow(pkg)) throw new Error('The notice came before 9 am.');
    if (!shell('dumpsys alarm').includes(pkg)) throw new Error('No alarm waits for the notice.');
    shell('input keyevent KEYCODE_HOME');
    await sleep(2000);
    shell(`am kill ${pkg}`);
    if (!(await waitFor(() => !running(pkg), { seconds: 20 }))) throw new Error('The app would not close.');
  }

  const seen = await waitFor(() => notificationNow(pkg), { seconds: testCase.closed ? 360 : 60, every: 5 });
  expectNotice(testCase, seen);
  shell('cmd statusbar expand-notifications');
  await sleep(2500);
  screenshot(out, `${testCase.name}-shade`);

  if (!testCase.tap) {
    shell('cmd statusbar collapse');
    return;
  }
  const target = findNode(uiDump(), testCase.expect.title);
  if (!target) throw new Error('The notice is not in the shade to tap.');
  shell(`input tap ${target.x} ${target.y}`);
  const opened = await waitFor(() => uiDump().includes(testCase.expect.body.split('\n')[0]), { seconds: 30 });
  screenshot(out, `${testCase.name}-tapped`);
  if (!shell('dumpsys activity activities').match(new RegExp(`topResumedActivity=.*${pkg.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`))) {
    throw new Error('A tap did not open the app.');
  }
  if (!opened) throw new Error('A tap opened the app, but not the bulletin with the announcements.');
  if (notificationNow(pkg)) throw new Error('The notice stayed in the shade after its tap.');

  // Back to the app later the same morning: the Sabbath's notice was posted, so
  // nothing more comes.
  shell('input keyevent KEYCODE_HOME');
  await sleep(2000);
  launch(pkg);
  await sleep(20000);
  if (notificationNow(pkg)) throw new Error('The notice was posted twice.');
};

/**
 * The bulletin's switch, once it's on screen, or null. Its description starts
 * with its words; Android may add the hint or state after them.
 */
const findSwitch = async () => {
  let found = null;
  await waitFor(() => (found = findNode(uiDump(), SWITCH_LABEL, 'content-desc', { startsWith: true })), {
    seconds: 45,
    every: 3,
  });
  return found;
};

const runPromptCase = async (pkg, testCase, out, work) => {
  prepare(pkg, testCase, work, { ask: true });
  openBulletin(pkg);
  const off = await findSwitch();
  if (!off) throw new Error('The bulletin has no switch for the notices.');
  if (off.checked) throw new Error('The switch is on before the member turned it on.');
  shell(`input tap ${off.x} ${off.y}`);

  let button = null;
  await waitFor(() => (button = findNode(uiDump(), PERMISSION_BUTTONS[testCase.answer], 'resource-id')), { seconds: 30 });
  if (!button) throw new Error("The phone didn't ask to allow notifications.");
  screenshot(out, `${testCase.name}-question`);
  shell(`input tap ${button.x} ${button.y}`);

  if (!testCase.expect) {
    await sleep(15000);
    const seen = notificationNow(pkg);
    if (seen) throw new Error(`A notice was posted: ${JSON.stringify(seen)}.`);
    if (allowed(pkg)) throw new Error('Notifications are allowed after the member said no.');
    const after = await findSwitch();
    screenshot(out, `${testCase.name}-after`);
    if (!after || after.checked) throw new Error('The switch shows on after the member said no.');
    return;
  }

  const seen = await waitFor(() => notificationNow(pkg), { seconds: 60, every: 5 });
  expectNotice(testCase, seen);
  if (!allowed(pkg)) throw new Error('Notifications are not allowed after the member allowed them.');
  const on = await findSwitch();
  screenshot(out, `${testCase.name}-on`);
  if (!on || !on.checked) throw new Error('The switch shows off after the member allowed notifications.');

  // Turned off again: the switch shows off. Only a waiting notice goes; the
  // one already posted stays (AnnouncementNotifications.cancel).
  shell(`input tap ${on.x} ${on.y}`);
  let offAgain = null;
  await waitFor(() => (offAgain = findNode(uiDump(), SWITCH_LABEL, 'content-desc', { startsWith: true }))?.checked === false, {
    seconds: 20,
  });
  screenshot(out, `${testCase.name}-off-again`);
  if (!offAgain || offAgain.checked) throw new Error('The switch shows on after it was turned off.');
  if (!notificationNow(pkg)) throw new Error('Turning the switch off took the posted notice out of the shade.');
};

const main = async () => {
  const outIndex = process.argv.indexOf('--out');
  if (outIndex === -1 || !process.argv[outIndex + 1]) throw new Error('Usage: --out <dir>');
  const out = process.argv[outIndex + 1];
  mkdirSync(out, { recursive: true });
  const work = mkdtempSync(join(tmpdir(), 'announcement-e2e-'));
  const pkg = previewPackage();
  await becomeRoot({ run: (...args) => adb(...args) });
  shell('svc power stayon true');
  shell('settings put system screen_off_timeout 1800000');

  const results = [];
  const all = [
    ...PROMPT_CASES.map((testCase) => ({ testCase, run: runPromptCase })),
    ...CASES.map((testCase) => ({ testCase, run: runCase })),
  ];
  for (const { testCase, run } of all) {
    const started = Date.now();
    try {
      await run(pkg, testCase, out, work);
      results.push({ name: testCase.name, passed: true, seconds: Math.round((Date.now() - started) / 1000) });
      console.log(`✓ ${testCase.name}`);
    } catch (error) {
      results.push({ name: testCase.name, passed: false, error: String(error.message) });
      console.error(`✗ ${testCase.name}: ${error.message}`);
      try {
        screenshot(out, `${testCase.name}-failed`);
        writeFileSync(join(out, `${testCase.name}-notifications.txt`), shell('dumpsys notification --noredact'));
      } catch {
        // The failure itself is what matters.
      }
    }
  }
  shell('cmd statusbar collapse');
  shell('settings put global auto_time 1');
  shell('settings put global auto_time_zone 1');
  rmSync(work, { recursive: true, force: true });
  writeFileSync(join(out, 'summary.json'), `${JSON.stringify(results, null, 2)}\n`);
  if (results.some((result) => !result.passed)) process.exit(1);
};

module.exports = { CASES, FRIDAY, PROMPT_CASES, SWITCH_LABEL, clockFor, findNode, parseNotification, storageFor };

if (require.main === module) {
  main().catch((error) => {
    console.error(error);
    process.exit(1);
  });
}
