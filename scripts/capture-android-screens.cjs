#!/usr/bin/env node
/**
 * Captures the app's key screens (test/screens/screens.json) on an Android
 * emulator, for the release PR's screenshot review (#372): the Android
 * counterpart of capture-ios-screens.cjs, from the same list. The images are
 * named android/<screen>-<variant>.png. The emulator is the size of the phone
 * android.phone in screens.json names, the best-selling Android phone where
 * most Adventists live. Google Play takes no screenshot taller than 2:1, so its
 * shots are taken separately (--store), on an emulator of android.googlePlay's
 * size, and saved, numbered in upload order, to google-play/<language>/. The
 * Android tablet's (--tablet, #695) are taken on an emulator of
 * android.tablet's size, named android-tablet/<screen>-<variant>.png, and the
 * Google Play tablet copies saved to google-play-tablet/<language>/.
 *
 * Like the iPhone capture, it saves the settings the app reads at startup, and
 * the screen to open (services/ScreenshotRoute.ts), before each launch. Android
 * keeps AsyncStorage in a SQLite database in the app's private folder, so this
 * writes a fresh database and copies it in as root. That needs an emulator
 * image that allows `adb root` (google_apis, not google_apis_playstore), and
 * nothing in the app: the store builds have no way in. The shot's theme, font
 * size, and display size are set on the emulator itself.
 *
 *   node scripts/capture-android-screens.cjs --out <dir>                  Captures every Android shot into <dir>
 *   node scripts/capture-android-screens.cjs --out <dir> --group library  Only that group's shots, for one of
 *                                                                         several runners
 *   node scripts/capture-android-screens.cjs --out <dir> --store          The Google Play shots, on an emulator
 *                                                                         of Google Play's size
 *   node scripts/capture-android-screens.cjs --out <dir> --split 504      The shots at an iPad's split window
 *                                                                         504 points wide (#324), on an emulator
 *                                                                         that size (android.splitWindows)
 *   node scripts/capture-android-screens.cjs --out <dir> --tablet         The Android tablet's shots and its Google
 *                                                                         Play copies (#695), on an emulator of
 *                                                                         android.tablet's size
 *
 * The key-screens preview build (EXPO_PUBLIC_KEY_SCREENS=1) must already be
 * installed on the only connected emulator. ADB names the adb to use (default
 * adb). Needs Node 22.5 or later, for node:sqlite.
 */
const { execFileSync, spawnSync } = require('node:child_process');
const { appendFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { dirname, join, resolve } = require('node:path');
const {
  LAUNCHES,
  ROUTE_KEY,
  SAMPLE_EVERY,
  buildManifest,
  compareSamples,
  loadConfig,
  looksBlank,
  looksLikeSplash,
  planCaptures,
  planSplitCaptures,
  planStoreCopies,
  relaunchLines,
  settledAfter,
  statusBarClear,
  takeFinalShot,
  takeGroup,
  writeOpaqueCopy,
} = require('./capture-ios-screens.cjs');
const { RECORDS, waitForRecord } = require('./key-screen-records.cjs');

const ADB = process.env.ADB || 'adb';

// Where @react-native-async-storage/async-storage keeps its values on Android
// (ReactDatabaseSupplier.java): the RKStorage database's catalystLocalStorage
// table, at database version 1. A database at another version is wiped.
const STORAGE_DATABASE = 'RKStorage';
const STORAGE_TABLE = 'catalystLocalStorage';
const STORAGE_VERSION = 1;

/**
 * The status bar's empty middle, between the clock and the icons, as fractions
 * of the width, measured on the emulator in screens.json. Text scrolled up
 * under the status bar shows there. At Android's largest font the clock and
 * icons grow to about 0.17 and from 0.62, so this stays inside the gap.
 */
const STATUS_BAR_REGIONS = [{ x: [0.25, 0.58], y: [0.012, 0.05] }];

const CHECKS = { statusBarClear: (file) => statusBarClear(file, STATUS_BAR_REGIONS) };

const adb = (...args) => execFileSync(ADB, args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }).replace(/\r/g, '').trim();
const shell = (command) => adb('shell', command);

/** The preview build's app ID: the store's, plus .preview (app.config.js). */
const previewPackage = () => {
  const previous = process.env.APP_VARIANT;
  process.env.APP_VARIANT = 'preview';
  try {
    const appJson = require('../app.json');
    return require('../app.config.js')({ config: appJson.expo }).android.package;
  } finally {
    if (previous === undefined) delete process.env.APP_VARIANT;
    else process.env.APP_VARIANT = previous;
  }
};

/** Writes the settings into a new AsyncStorage database file. */
const writeStorage = (file, manifest) => {
  const { DatabaseSync } = require('node:sqlite');
  rmSync(file, { force: true });
  const database = new DatabaseSync(file);
  database.exec(`CREATE TABLE ${STORAGE_TABLE} (key TEXT PRIMARY KEY, value TEXT NOT NULL)`);
  database.exec(`PRAGMA user_version = ${STORAGE_VERSION}`);
  const insert = database.prepare(`INSERT INTO ${STORAGE_TABLE} (key, value) VALUES (?, ?)`);
  for (const [key, value] of Object.entries(manifest)) insert.run(key, value);
  database.close();
};

/** Reads one value from a copy of the app's database, with its write-ahead log. */
const readStorageValue = (dir, key) => {
  const { DatabaseSync } = require('node:sqlite');
  const database = new DatabaseSync(join(dir, STORAGE_DATABASE));
  try {
    const row = database.prepare(`SELECT value FROM ${STORAGE_TABLE} WHERE key = ?`).get(key);
    return row ? row.value : null;
  } finally {
    database.close();
  }
};

/**
 * The shell commands that put the new database in the app's folder, owned by
 * the app and with its folder's SELinux label, so the app can open it. The app
 * must be stopped.
 */
const installStorageCommands = (pkg, pushed) => {
  const folder = `/data/data/${pkg}`;
  const databases = `${folder}/databases`;
  return [
    'set -e',
    `mkdir -p ${databases}`,
    `rm -f ${databases}/${STORAGE_DATABASE} ${databases}/${STORAGE_DATABASE}-*`,
    `cp ${pushed} ${databases}/${STORAGE_DATABASE}`,
    `chown "$(stat -c %u:%g ${folder})" ${databases} ${databases}/${STORAGE_DATABASE}`,
    `chmod 771 ${databases}`,
    `chmod 660 ${databases}/${STORAGE_DATABASE}`,
    `chcon "$(stat -c %C ${folder})" ${databases} ${databases}/${STORAGE_DATABASE}`,
  ].join('; ');
};

/** Copies the app's database, and its write-ahead log if any, into a folder. */
const pullStorage = (pkg, dir) => {
  for (const suffix of ['', '-wal', '-shm']) {
    const remote = `/data/data/${pkg}/databases/${STORAGE_DATABASE}${suffix}`;
    const result = spawnSync(ADB, ['exec-out', `cat ${remote} 2>/dev/null`], { maxBuffer: 64 * 1024 * 1024 });
    if (result.status === 0 && result.stdout.length) writeFileSync(join(dir, `${STORAGE_DATABASE}${suffix}`), result.stdout);
  }
};

/** The record a shot's screen saved of what it did (key-screen-records.cjs), or null if none yet. */
const readAppRecord = (pkg, workDir, key) => {
  const pulled = mkdtempSync(join(workDir, 'record-'));
  try {
    pullStorage(pkg, pulled);
    return JSON.parse(readStorageValue(pulled, key));
  } catch {
    // Not there yet, or copied while the app was writing it.
    return null;
  } finally {
    rmSync(pulled, { recursive: true, force: true });
  }
};

/**
 * The emulator settings a shot needs: night mode, font scale, and density, the
 * phone's own times the shot's display size. The density is always set, so the
 * phone's holds even where the emulator rounded its own. On the tablet, which
 * turns (#695), also its rotation: 0 upright, 1 turned a quarter to landscape.
 */
const deviceSettings = (settings, phoneDensity) => ({
  night: settings.theme === 'dark' ? 'yes' : 'no',
  fontScale: String(settings.fontScale),
  density: String(Math.round(phoneDensity * settings.displayScale)),
  ...(settings.orientation ? { rotation: settings.orientation === 'landscape' ? '1' : '0' } : {}),
});

/** Throws unless the emulator's screen is the size the device in screens.json gives. */
const checkScreenSize = (device, reported) => {
  const [width, height] = (/Physical size: (\d+)x(\d+)/.exec(reported) || []).slice(1).map(Number);
  if (width !== device.width || height !== device.height) {
    throw new Error(
      `The emulator's screen is ${width} × ${height}, not ${device.width} × ${device.height} as test/screens/screens.json gives; start it with that size.`,
    );
  }
};

/**
 * A fixed status bar: 9:41, full Wi-Fi and battery, no mobile signal or
 * notifications. System UI leaves demo mode when the font or display size
 * changes, so this runs again after either.
 */
const fixStatusBar = () => {
  const demo = (command) => shell(`am broadcast -a com.android.systemui.demo -e command ${command} >/dev/null`);
  demo('exit');
  demo('enter');
  demo('clock -e hhmm 0941');
  demo('battery -e level 100 -e plugged false');
  // Fully connected: without it, Wi-Fi shows a "!" whenever the test
  // emulator's own network hasn't passed Android's internet check.
  demo('network -e wifi show -e level 4 -e fully true');
  demo('network -e mobile hide');
  demo('notifications -e visible false');
};

/**
 * Changes the emulator settings that differ from the last shot's. The rotation
 * is fixed, not left to the emulator's sensor, which the app follows on a
 * tablet (plugins/withAndroidPhonePortrait.js).
 */
const applyDeviceSettings = (wanted, current) => {
  if (wanted.night !== current.night) shell(`cmd uimode night ${wanted.night}`);
  if (wanted.fontScale !== current.fontScale) shell(`settings put system font_scale ${wanted.fontScale}`);
  if (wanted.density !== current.density) shell(`wm density ${wanted.density}`);
  if (wanted.rotation !== undefined && wanted.rotation !== current.rotation) {
    shell('settings put system accelerometer_rotation 0');
    shell(`settings put system user_rotation ${wanted.rotation}`);
  }
  const changed = (name) => wanted[name] !== current[name];
  if (changed('fontScale') || changed('density') || changed('rotation')) fixStatusBar();
  return wanted;
};

/**
 * A steady screen for every shot: no animations, a fixed status bar, gesture
 * navigation as on current Pixels, and the screen kept awake and unlocked.
 */
const prepareEmulator = () => {
  for (const name of ['window_animation_scale', 'transition_animation_scale', 'animator_duration_scale']) {
    shell(`settings put global ${name} 0`);
  }
  shell('settings put global sysui_demo_allowed 1');
  fixStatusBar();
  spawnSync(ADB, ['shell', 'cmd overlay enable-exclusive --category com.android.internal.systemui.navbar.gestural']);
  shell('svc power stayon true');
  shell('input keyevent KEYCODE_WAKEUP');
  shell('wm dismiss-keyguard');
};

const sleepUntil = (time) => new Promise((done) => setTimeout(done, Math.max(0, time - Date.now())));

/**
 * Restarts adbd as root, to write into the app's private folder. Just after
 * the install, adb sometimes drops the connection ("unable to connect for
 * root: closed"), which failed whole groups on release PRs, so it waits for
 * the device and tries again, up to five times. Returns the try that worked.
 */
const becomeRoot = async ({ run = adb, pause = (ms) => sleepUntil(Date.now() + ms), attempts = 5 } = {}) => {
  for (let attempt = 1; ; attempt += 1) {
    try {
      run('root');
      run('wait-for-device');
      return attempt;
    } catch (error) {
      if (attempt >= attempts) throw error;
      console.warn(`adb root failed on try ${attempt}: ${String(error.message).split('\n')[0]}. Trying again.`);
      await pause(3000);
      try {
        run('wait-for-device');
      } catch {
        // The next try reports it.
      }
    }
  }
};

const screenshot = (file) => {
  const result = spawnSync(ADB, ['exec-out', 'screencap -p'], { maxBuffer: 64 * 1024 * 1024 });
  if (result.status !== 0 || !result.stdout.length) throw new Error(`screencap failed: ${result.stderr}`);
  writeFileSync(file, result.stdout);
};

/** Which way a screenshot is turned: portrait, or landscape if it's wider than tall. */
const orientationOf = async (file) => {
  const { width, height } = await require('sharp')(file).metadata();
  return width > height ? 'landscape' : 'portrait';
};

const isRunning = (pkg) => spawnSync(ADB, ['shell', `pidof ${pkg}`], { encoding: 'utf8' }).stdout.trim() !== '';

/**
 * The shots to take: a group's, every one, each Google Play shot once, a
 * split window's, or the tablet's.
 */
const planShots = (config, { group, store, split, tablet }) => {
  if (split) return planSplitCaptures(config, split);
  if (tablet) return planCaptures(config, 'android-tablet');
  const shots = planCaptures(config, 'android');
  if (!store) return takeGroup(shots, group, config);
  const names = new Set(planStoreCopies(config, 'android').map((copy) => copy.name));
  return shots.filter((shot) => names.has(shot.name));
};

/**
 * The emulator a capture runs on: the phone, Google Play's size, an iPad's
 * split window, in points at 2x (320 dpi), or the tablet.
 */
const SPLIT_DENSITY = 320;
const deviceFor = (config, { store, split, tablet }) => {
  if (tablet) return config.android.tablet;
  if (split) {
    const window = config.android.splitWindows.find((each) => each.width === split);
    if (!window) throw new Error(`No split window ${split} points wide in android.splitWindows.`);
    return {
      name: `an iPad's split window, ${split} points wide`,
      width: window.width * 2,
      height: window.height * 2,
      density: SPLIT_DENSITY,
    };
  }
  return store ? config.android.googlePlay : config.android.phone;
};

/**
 * The store copies a capture makes, and the size they must be: Google Play's
 * phone shots on its own emulator (--store), and its tablet shots on the
 * tablet's (#695).
 */
const storeCopiesFor = (config, { store, tablet }) => {
  if (store) return { copies: planStoreCopies(config, 'android'), size: config.android.googlePlay, sizeName: 'android.googlePlay' };
  if (tablet) return { copies: planStoreCopies(config, 'android-tablet'), size: config.android.tablet, sizeName: 'android.tablet' };
  return { copies: [] };
};

const capture = async (outDir, { group, store, split, tablet }) => {
  const config = loadConfig();
  // A batch may have no shots, as in a one-off run (#692), and still writes its results.
  mkdirSync(outDir, { recursive: true });
  const device = deviceFor(config, { store, split, tablet });
  const pkg = previewPackage();
  await becomeRoot();
  prepareEmulator();
  const activity = shell(`cmd package resolve-activity --brief -c android.intent.category.LAUNCHER ${pkg}`)
    .split('\n')
    .pop();
  if (!activity.includes('/')) throw new Error(`${pkg} isn't installed, or has no launcher activity.`);
  // A first launch can ask for notifications; grant them so no prompt covers a shot.
  spawnSync(ADB, ['shell', `pm grant ${pkg} android.permission.POST_NOTIFICATIONS`]);
  checkScreenSize(device, shell('wm size'));
  let current = applyDeviceSettings(deviceSettings({ theme: 'light', fontScale: 1, displayScale: 1 }, device.density), {});

  const workDir = mkdtempSync(join(tmpdir(), 'android-key-screens-'));
  // The Google Play shots are kept only as their copies.
  const shotDir = store ? join(workDir, 'shots') : outDir;
  const failures = [];
  const relaunched = [];
  const captured = new Set();
  const timings = [];
  const started = Date.now();

  for (const shot of planShots(config, { group, store, split, tablet })) {
    // A stuck launch gets another (LAUNCHES in capture-ios-screens.cjs).
    for (let launch = 1; launch <= LAUNCHES; launch++) {
      shell(`am force-stop ${pkg}`);
      const database = join(workDir, STORAGE_DATABASE);
      writeStorage(database, buildManifest(shot.settings, shot.route));
      const pushed = '/data/local/tmp/key-screens-storage';
      adb('push', database, pushed);
      shell(installStorageCommands(pkg, pushed));
      current = applyDeviceSettings(deviceSettings(shot.settings, device.density), current);
      shell(`am start -W -n ${activity} >/dev/null`);
      const launched = Date.now();
      const samples = [];
      for (let seconds = SAMPLE_EVERY; seconds < shot.wait; seconds += SAMPLE_EVERY) {
        await sleepUntil(launched + seconds * 1000);
        const sample = join(workDir, `sample-${seconds}.png`);
        screenshot(sample);
        samples.push({ seconds, file: sample });
      }
      await sleepUntil(launched + shot.wait * 1000);
      const recorded = shot.record && RECORDS[shot.record];
      const record = recorded ? await waitForRecord(() => readAppRecord(pkg, workDir, shot.record), recorded) : null;

      const file = join(shotDir, shot.file);
      mkdirSync(dirname(file), { recursive: true });
      // Taken even when something went wrong, so the artifact shows what was on
      // screen. It waits for a screen that's still blank, or still loading
      // (takeFinalShot in capture-ios-screens.cjs).
      await takeFinalShot(() => screenshot(file), file, { lastSample: samples.at(-1)?.file });
      const finalSeconds = Math.round((Date.now() - launched) / 1000);
      await compareSamples(samples, file);
      const settled = settledAfter(samples, finalSeconds);

      const problems = [];
      if (!isRunning(pkg)) problems.push(`the app wasn't running after opening ${shot.url}`);
      // The app removes the saved screen once it has opened it.
      if (shot.route) {
        const pulled = mkdtempSync(join(workDir, 'pulled-'));
        pullStorage(pkg, pulled);
        try {
          if (readStorageValue(pulled, ROUTE_KEY) !== null) problems.push("the app didn't open the saved screen");
        } catch (error) {
          problems.push(`couldn't read the app's storage back (${error.message})`);
        }
      }
      if (shot.record && !recorded) problems.push(`unknown record "${shot.record}"`);
      if (recorded) problems.push(...(await recorded.check({ first: record })).problems);
      if (await looksBlank(file)) problems.push('the screen is blank');
      else if (await looksLikeSplash(file)) problems.push('the app still shows its splash screen');
      const turned = shot.settings.orientation && (await orientationOf(file));
      if (turned && turned !== shot.settings.orientation) problems.push(`the screen is in ${turned}, not ${shot.settings.orientation}`);
      if (problems.length && launch < LAUNCHES) {
        relaunched.push(`${shot.file}: ${problems.join(', ')}, after ${finalSeconds}s`);
        console.log(`${shot.file} <- ${shot.url}  (${problems.join(', ')} after ${finalSeconds}s; launching again)`);
        continue;
      }
      timings.push({ shot: shot.name, file: shot.file, wait: shot.wait, shotAt: finalSeconds, settledAfter: settled });
      for (const check of shot.checks) {
        if (!CHECKS[check]) problems.push(`unknown check "${check}"`);
        else if (!(await CHECKS[check](file))) problems.push(`failed ${check}`);
      }
      if (problems.length) failures.push(`${shot.file}: ${problems.join(', ')}`);
      else captured.add(shot.name);
      console.log(
        `${shot.file} <- ${shot.url}  (settled after ${settled}s of ${finalSeconds}s)` +
          (problems.length ? `  (${problems.join(', ')})` : ''),
      );
      break;
    }
  }
  shell(`am force-stop ${pkg}`);
  applyDeviceSettings({ ...current, night: 'no', fontScale: '1', ...(current.rotation ? { rotation: '0' } : {}) }, current);
  shell('wm density reset');

  const { copies, size, sizeName } = storeCopiesFor(config, { store, tablet });
  for (const copy of copies) {
    if (!captured.has(copy.name)) {
      failures.push(`${copy.file}: its shot "${copy.name}" wasn't captured`);
      continue;
    }
    const file = join(outDir, copy.file);
    mkdirSync(dirname(file), { recursive: true });
    await writePlayCopy(join(shotDir, copy.source), file, size, sizeName);
  }
  rmSync(workDir, { recursive: true, force: true });
  if (!store) writeFileSync(join(outDir, 'settle-times.json'), `${JSON.stringify(timings, null, 2)}\n`);

  const minutes = ((Date.now() - started) / 60000).toFixed(1);
  const part = store ? ', Google Play shots' : split ? ', split window' : tablet ? ', tablet' : group ? `, group ${group}` : '';
  const summary = [
    `### Android key screens (${device.name}, ${device.width} × ${device.height} at ${device.density} dpi${part})`,
    '',
    store
      ? `${captured.size} captured in ${minutes} minutes, and copied into \`screens/google-play/\`.`
      : tablet
        ? `${captured.size} captured in ${minutes} minutes, with the Google Play tablet copies in \`screens/google-play-tablet/\`.`
        : group || split
          ? `${captured.size} captured in ${minutes} minutes; the joined artifact's \`screens/\` folder has every group's.`
          : `${captured.size} captured in ${minutes} minutes, in \`screens/\`.`,
    ...failures.map((failure) => `- ❌ ${failure}`),
    ...relaunchLines(relaunched),
    '',
    `Settled within 5 seconds: ${timings.filter((timing) => timing.settledAfter <= 5).length} of ${timings.length}. ` +
      `Slowest: ${[...timings]
        .sort((a, b) => b.settledAfter - a.settledAfter)
        .slice(0, 5)
        .map((timing) => `${timing.shot} ${timing.settledAfter}s`)
        .join(', ')} (every shot is in \`settle-times.json\`).`,
    '',
  ].join('\n');
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary);
  console.log(summary);
  if (failures.length) process.exitCode = 1;
};

/**
 * Writes a Google Play copy of a screenshot, at the size android.googlePlay
 * (or, for the tablet's, android.tablet) gives and with no alpha channel,
 * which Play rejects. The emulator's screen is that size already, so a shot of
 * any other size, such as a tablet shot turned to landscape, is an error
 * rather than something to stretch.
 */
const writePlayCopy = async (source, destination, size, sizeName = 'android.googlePlay') => {
  const sharp = require('sharp');
  const { width, height } = await sharp(source).metadata();
  if (width !== size.width || height !== size.height) {
    throw new Error(`${source} is ${width} × ${height}, not Google Play's ${size.width} × ${size.height}; check ${sizeName} in test/screens/screens.json.`);
  }
  // Already Google Play's size, so only the transparency goes.
  await writeOpaqueCopy(source, destination);
};

if (require.main === module) {
  const argument = (name) => {
    const index = process.argv.indexOf(name);
    return index === -1 ? undefined : process.argv[index + 1];
  };
  const outDir = argument('--out');
  if (!outDir) {
    console.error('Usage: node scripts/capture-android-screens.cjs --out <dir> [--group <group> | --store | --split <width> | --tablet]');
    process.exit(2);
  }
  const split = argument('--split') && Number(argument('--split'));
  const tablet = process.argv.includes('--tablet');
  capture(resolve(outDir), { group: argument('--group'), store: process.argv.includes('--store'), split, tablet }).catch((error) => {
    console.error(error);
    process.exit(1);
  });
}

module.exports = {
  becomeRoot,
  STORAGE_DATABASE,
  STORAGE_TABLE,
  STORAGE_VERSION,
  STATUS_BAR_REGIONS,
  planShots,
  deviceFor,
  storeCopiesFor,
  orientationOf,
  checkScreenSize,
  previewPackage,
  writeStorage,
  readStorageValue,
  installStorageCommands,
  deviceSettings,
  writePlayCopy,
};
