#!/usr/bin/env node
/**
 * Captures the app's key screens (test/screens/screens.json) from a Simulator
 * build, for the iOS key screens workflow (#331). The images are named
 * ios/<screen>-<variant>.png, and a later change can compare them with
 * known-good copies. The App Store shots are also copied, numbered in upload
 * order, to app-store/<language>/.
 *
 * Nothing on a build runner can tap the Simulator's screen: not the setup
 * dialog on first launch, and not the "Open in …?" prompt iOS shows before
 * following a deep link. So before each shot this saves the settings the app
 * reads at startup straight into its AsyncStorage file: setup done, the
 * language, theme, and text size, and the screen to open
 * (services/ScreenshotRoute.ts). It then launches the app, which opens that
 * screen.
 *
 *   node scripts/capture-ios-screens.cjs --pick-device   Prints the configured iPhone's UDID, creating it if needed
 *   node scripts/capture-ios-screens.cjs --out <dir>     Captures every screen into <dir>
 *   node scripts/capture-ios-screens.cjs --out <dir> --group bible-reading
 *                                                        Captures only that group's screens, for one of
 *                                                        several runners; merge-key-screens.cjs joins them
 *   node scripts/capture-ios-screens.cjs --pick-device --platform ipad
 *   node scripts/capture-ios-screens.cjs --out <dir> --platform ipad
 *                                                        The same on the iPad in screens.json, for the
 *                                                        screens that list ipadVariants (#324);
 *                                                        --platform duo does it on the iPhone Duo,
 *                                                        for those that list duoVariants (#432)
 *
 *   KEY_SCREENS_ONE_OFF=es node scripts/capture-ios-screens.cjs --out <dir> [--group …] [--platform ipad]
 *                                                        A one-off run (#692): only Spanish's App Store
 *                                                        sets (oneOff in screens.json), in place of the
 *                                                        routine shots; every script that plans the shots
 *                                                        reads it, so the check and the join follow
 *
 * The app must already be installed on that iPhone or iPad. The Simulator only
 * runs on macOS with Xcode. Nothing in simctl turns the Simulator sideways, so
 * the iPad's landscape shots use serve-sim (SERVE_SIM), which does.
 *
 * It also plans each platform's shots from the list, for
 * capture-android-screens.cjs, check-screens.cjs, and merge-key-screens.cjs.
 */
const { execFileSync, spawnSync } = require('node:child_process');
const { appendFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { dirname, join, resolve } = require('node:path');
const { RECORDS, readRecord, waitForRecord } = require('./key-screen-records.cjs');

const projectRoot = resolve(__dirname, '..');
const SCHEME = 'sdachurchapp';

// The AsyncStorage keys the app reads at startup. test/screens.test.ts checks
// that each one still appears in the app's source.
const SETTING_KEYS = {
  setupDone: 'has-completed-setup',
  language: 'user-language',
  theme: 'user-theme',
  textScale: 'user-text-scale',
  dualLanguage: 'user-bible-dual-language',
  supportingTranslation: 'user-bible-supporting-translation',
  pinyin: 'user-bible-show-pinyin',
  // The Bible translation open when the app last closed.
  translation: 'user-bible-translation',
  // The narrator chosen for each translation, as { cuv: '<narrator>' }.
  audioReaders: 'user-bible-audio-readers',
  // High, the default, or standard, for each theme (#669).
  contrastLight: 'user-contrast-light',
  contrastDark: 'user-contrast-dark',
  // The first-launch setup step a key-screens build opens, by name (#669).
  setupStep: 'screenshot-setup-step',
  // The newest "What's new" seen (#669); missing shows its contrast question,
  // and whatsNewStep 'dark' opens its second.
  whatsNewSeen: 'whats-new-seen',
  whatsNewStep: 'screenshot-whats-new-step',
  // The Bible's saved verses, as [{ bookId, chapter, verse, savedAt }] (#750).
  savedVerses: 'saved-bible-verses-v1',
};

// Settings of the simulated phone rather than the app, by platform. A variant
// that sets another platform's, such as the iPhone's text size, isn't taken on
// this one (#372).
const DEVICE_SETTINGS = {
  ios: ['iosTextSize'],
  // The iPad's text size, like the iPhone's, and which way it's turned (#324).
  ipad: ['iosTextSize', 'orientation'],
  // The iPhone Duo's text size, and whether it's folded (#432).
  duo: ['iosTextSize', 'folded'],
  // Android's font size (font_scale) and display size, as a multiple of the
  // emulator's own density.
  android: ['fontScale', 'displayScale'],
  // The Android tablet's, and which way it's turned (#695).
  'android-tablet': ['fontScale', 'displayScale', 'orientation'],
};
const PLATFORMS = Object.keys(DEVICE_SETTINGS);
const ALL_DEVICE_SETTINGS = Object.values(DEVICE_SETTINGS).flat();

// Every shot starts from these, so nothing depends on the time of day (the
// Sunrise/Sunset theme) or on the phone's own language and text size.
const APP_BASE_SETTINGS = {
  setupDone: true,
  language: 'en',
  theme: 'light',
  textScale: 1,
  // This version's "What's new" already seen, so it shows only in its own shot.
  // Read from constants/WhatsNew.ts rather than package.json, so a "What's new"
  // set ahead of its version number doesn't open over every shot.
  whatsNewSeen: readFileSync(join(__dirname, '..', 'constants', 'WhatsNew.ts'), 'utf8').match(
    /WHATS_NEW_VERSION = '([^']+)'/,
  )[1],
};
const BASE_SETTINGS = {
  ios: { ...APP_BASE_SETTINGS, iosTextSize: 'large' },
  // The iPad saves no text size (null), so its shots show the size a tablet
  // starts at, 150%, as members' iPads and the App Store listing do (#324).
  ipad: { ...APP_BASE_SETTINGS, textScale: null, iosTextSize: 'large', orientation: 'portrait' },
  // Open, where its screen is a small tablet's (#432).
  duo: { ...APP_BASE_SETTINGS, iosTextSize: 'large', folded: false },
  android: { ...APP_BASE_SETTINGS, fontScale: 1, displayScale: 1 },
  // The Android tablet saves none either: it starts at 150% too (#695).
  'android-tablet': { ...APP_BASE_SETTINGS, textScale: null, fontScale: 1, displayScale: 1, orientation: 'portrait' },
};

// Checks only some platforms take. On iOS the screens set the status bar's
// style (#733), which the iPhone's shots check; the iPad's status bar has its
// clock elsewhere, and Android's isn't set that way. The iPhone Duo's runs down
// the side of its screen, where check-screens.cjs looks for text instead (#432).
const CHECK_PLATFORMS = {
  statusBarClear: ['ios', 'ipad', 'android', 'android-tablet'],
  lightStatusBarIcons: ['ios'],
  themeStatusBarIcons: ['ios'],
};

// Seconds to wait after launching, before the screenshot. Measured over three
// runs in October 2026 (settle-times.json): Bible screens, which then loaded
// their text over the network, were done changing within 6 seconds every time,
// so 9 leaves a margin; Explore and the EGW shelf took up to 8 of their 10.
const WAIT = 10;
const BIBLE_WAIT = 9;

// Screenshots taken again, 2 seconds apart, while the screen is still blank or
// still shows the launch splash.
const BLANK_RETRIES = 10;

// A screen still changing at the end of its wait is usually still loading: on
// 2026-10-20, on a slow runner, a Bible shot caught John 3 at verse 1 with one
// translation's text, before the other's arrived and it scrolled to verse 14.
// So while the final shot differs from the screenshot before it by more than
// STILL_FRACTION of its pixels, it's taken again 2 seconds later, up to
// STILL_RETRIES times. Home's countdown changes a few digits, far less than that.
const STILL_FRACTION = 0.01;
const STILL_RETRIES = 6;

// Launches for a shot whose launch went wrong: the app not running, the saved
// screen not opened, or a blank or splash screen after every retake. On
// 2026-10-21 a busy runner left one Home shot on the splash for 41 seconds,
// while the 18 around it loaded. The run lists each relaunch, so a launch
// problem that keeps coming back still shows, and fails if it happens twice.
// A record that says the app didn't do what the shot started, such as audio
// that never played, gets the same: on 1.7.0's runs the iPad Simulator's
// audio stayed buffering at 0:00 on half of them, with the network and the
// 215 KB file fine, while the same app played it on the iPhone every time.
const LAUNCHES = 2;

// While waiting, a sample screenshot every this many seconds. Comparing them
// with the final shot records when each screen stopped changing, so the waits
// above can be shortened from measurements rather than guesses (#453).
const SAMPLE_EVERY = 2;

// Where services/ScreenshotRoute.ts looks for the screen to open.
const ROUTE_KEY = 'screenshot-route';

// serve-sim turns the iPad Simulator sideways (#324), and folds and opens the
// iPhone Duo's (#432), which simctl can't. It
// drives the Simulator through Apple's private interfaces, so package.json pins
// its version exactly and the lockfile its dependencies; a new Xcode may need a
// newer version.
const SERVE_SIM = join(__dirname, '..', 'node_modules', '.bin', 'serve-sim');
const SERVE_SIM_ORIENTATIONS = { portrait: 'portrait', landscape: 'landscape_left' };

// A one-off run (#692) names its languages here, such as "es": the key-screens
// workflows set it from their one_off input. It takes only those languages'
// store sets (oneOff in screens.json), in place of every routine shot.
const ONE_OFF_ENV = 'KEY_SCREENS_ONE_OFF';

/**
 * The screen list. In a one-off run (`oneOff`, from KEY_SCREENS_ONE_OFF unless
 * given), it also names the run's languages, as `oneOffRun`, after checking
 * that screens.json's oneOff has each.
 */
const loadConfig = (file = join(projectRoot, 'test/screens/screens.json'), { oneOff = process.env[ONE_OFF_ENV] } = {}) => {
  const config = JSON.parse(readFileSync(file, 'utf8'));
  const languages = [...new Set(String(oneOff || '').split(/[\s,]+/).filter(Boolean))];
  if (!languages.length) return config;
  const known = Object.keys(config.oneOff?.languages || {});
  for (const language of languages) {
    if (!known.includes(language)) {
      throw new Error(`No one-off language "${language}"; oneOff.languages in screens.json has ${known.join(', ') || 'none'}.`);
    }
  }
  return { ...config, oneOffRun: languages };
};

/** Every screen: the routine ones, and those only one-off sets use (#692). */
const allScreens = (config) => [...config.screens, ...(config.oneOff?.screens || [])];

/**
 * The screen and variant a shot's name is made of, such as bible-dual and dark
 * for bible-dual-dark: the longest screen name it starts with, followed by a
 * known variant.
 */
const splitShotName = (config, name) => {
  const [screen] = allScreens(config)
    .filter((each) => name.startsWith(`${each.name}-`) && Object.hasOwn(config.variants, name.slice(each.name.length + 1)))
    .sort((a, b) => b.name.length - a.name.length);
  if (!screen) throw new Error(`No screen and variant in screens.json make the shot "${name}".`);
  return { screen, variant: name.slice(screen.name.length + 1) };
};

/**
 * A one-off language's set for one store list (#692): the list's `from` set,
 * English's, in the same order, each shot's screen and variant swapped for the
 * language's own where its `screens` and `variants` name one. So a store list
 * added later, such as Google Play's tablet sets (#695), gets its one-off sets
 * with no change here. Empty if the list has no `from` set.
 */
const oneOffSet = (config, language, list) => {
  const { from, screens = {}, variants = {} } = config.oneOff.languages[language];
  return (config[list]?.[from] || []).map((name) => {
    const { screen, variant } = splitShotName(config, name);
    return `${screens[screen.name] || screen.name}-${variants[variant] || variant}`;
  });
};

// A shot's rough cost in seconds: its wait, the time its record usually takes
// after that, and any later shot's, plus about 5 to relaunch the app and take
// the screenshot, and 5 more on the iPad, whose larger screenshots, some
// turned upright, took about 20 seconds a shot to the iPhone's 14 (#324), and
// on the iPhone Duo, whose open screen is as large.
const LARGE_SCREEN_EXTRA = 5;
const shotCost = (shot) =>
  shot.wait + (RECORDS[shot.record]?.typical || 0) + (shot.later || 0) + 5 + (['ipad', 'duo'].includes(shot.platform) ? LARGE_SCREEN_EXTRA : 0);

/**
 * The shots of one group in test/screens/screens.json: related screens
 * captured together on one runner. Without a group, every shot.
 */
const takeGroup = (shots, group, config) => {
  if (!group) return shots;
  if (!Object.hasOwn(config.groups, group)) {
    throw new Error(`No group "${group}"; screens.json has ${Object.keys(config.groups).join(', ')}.`);
  }
  return shots.filter((shot) => shot.group === group);
};

/**
 * Whether a variant's settings suit the platform: it sets no other platform's
 * device settings.
 */
const variantSuits = (overrides, platform) =>
  Object.keys(overrides).every(
    (name) => !ALL_DEVICE_SETTINGS.includes(name) || DEVICE_SETTINGS[platform].includes(name),
  );

/**
 * A screen's variants on one platform. The iPad takes each screen's
 * `ipadVariants` (#324) and the iPhone Duo its `duoVariants` (#432), on the
 * same runner as the screen's iPhone shots, and the Android tablet its `androidTabletVariants`, on a runner of its own
 * (#695); the iPhone and Android take every screen's `variants`, unless its
 * `platforms` leave one out.
 */
const variantsOn = (screen, platform) => {
  if (platform === 'ipad') return screen.ipadVariants || [];
  if (platform === 'duo') return screen.duoVariants || [];
  if (platform === 'android-tablet') return screen.androidTabletVariants || [];
  return !screen.platforms || screen.platforms.includes(platform) ? screen.variants : [];
};

/**
 * One screen's shot in one variant on one platform, or none if the variant
 * changes another platform's device settings.
 */
const shotFor = (config, screen, variant, platform) => {
  const overrides = config.variants[variant];
  if (!overrides) throw new Error(`Screen "${screen.name}" uses unknown variant "${variant}".`);
  if (!variantSuits(overrides, platform)) return null;
  return {
    platform,
    screen: screen.name,
    group: screen.group,
    name: `${screen.name}-${variant}`,
    file: `${platform}/${screen.name}-${variant}.png`,
    route: screen.path,
    url: `${SCHEME}://${screen.path}`,
    settings: { ...BASE_SETTINGS[platform], ...(screen.settings || {}), ...overrides },
    checks: (screen.checks || []).filter(
      (check) => !CHECK_PLATFORMS[check] || CHECK_PLATFORMS[check].includes(platform),
    ),
    wait: screen.wait || (screen.path.startsWith('bible') ? BIBLE_WAIT : WAIT),
    // A record the app saves of what it did, for a check of its own
    // (key-screen-records.cjs), and a second screenshot `later` seconds
    // after the first, as for audio that must keep playing (#551).
    ...(screen.record ? { record: screen.record } : {}),
    ...(screen.later
      ? { later: screen.later, laterFile: `${platform}/${screen.name}-${variant}-later.png` }
      : {}),
  };
};

/**
 * A one-off run's shots on one platform (#692): each shot its store sets
 * name, once, from whichever screen and variant make it, though the screen's
 * routine variants leave it out.
 */
const planOneOffCaptures = (config, platform) =>
  [...new Set(planStoreCopies(config, platform).map((copy) => copy.name))].map((name) => {
    const { screen, variant } = splitShotName(config, name);
    const shot = shotFor(config, screen, variant, platform);
    if (!shot) throw new Error(`The one-off shot "${name}" sets another platform's device settings, so ${platform} can't take it.`);
    return shot;
  });

/**
 * Lists every shot on one platform: its name, file, deep link, settings, and
 * checks. A variant is taken only on the platform whose device settings it
 * changes, if any. The iPad's and the Android tablet's portrait shots come
 * first, so the Simulator or emulator turns only once, and the iPhone Duo's
 * open ones, so it folds only once. A one-off run lists only its store sets'
 * shots.
 */
const planCaptures = (config, platform = 'ios') => {
  if (!PLATFORMS.includes(platform)) throw new Error(`No platform "${platform}"; use ${PLATFORMS.join(' or ')}.`);
  const shots = config.oneOffRun
    ? planOneOffCaptures(config, platform)
    : config.screens.flatMap((screen) =>
      variantsOn(screen, platform).flatMap((variant) => shotFor(config, screen, variant, platform) || []),
    );
  const last = (shot) => (shot.settings.orientation === 'landscape' || shot.settings.folded ? 1 : 0);
  return shots.sort((a, b) => last(a) - last(b));
};

/**
 * The Android shots at one of the iPad's Split View and Slide Over widths
 * (`android.splitWindows` in screens.json, #324), which no Simulator can be
 * made to show: the screens whose `ipadVariants` take the iPad in portrait,
 * the ones a wide screen changes most, at a tablet's 150% text, named
 * android/<screen>-w<width>.png. The layouts follow the window's width, so an
 * emulator that size shows what the iPad's window would.
 */
const SPLIT_TEXT_SCALE = 1.5;
const planSplitCaptures = (config, width) => {
  const window = (config.android.splitWindows || []).find((each) => each.width === width);
  if (!window) {
    throw new Error(`No split window ${width} points wide; screens.json has ${(config.android.splitWindows || []).map((each) => each.width).join(', ')}.`);
  }
  // A one-off run takes only store sets (#692).
  if (config.oneOffRun) return [];
  return config.screens
    .filter((screen) => (screen.ipadVariants || []).includes('default'))
    .map((screen) => ({
      platform: 'android',
      screen: screen.name,
      group: screen.group,
      name: `${screen.name}-w${width}`,
      file: `android/${screen.name}-w${width}.png`,
      route: screen.path,
      url: `${SCHEME}://${screen.path}`,
      settings: { ...BASE_SETTINGS.android, ...(screen.settings || {}), textScale: SPLIT_TEXT_SCALE },
      checks: [],
      wait: screen.wait || (screen.path.startsWith('bible') ? BIBLE_WAIT : WAIT),
      split: { width: window.width, height: window.height },
    }));
};

/**
 * The AsyncStorage manifest: every value is a string, keyed by its storage key,
 * plus the screen to open unless it's Home. An object is saved as JSON, and a
 * null isn't saved, so the app uses its own default.
 */
const buildManifest = (settings, route = '') => ({
  ...Object.fromEntries(
    Object.entries(settings)
      .filter(([name, value]) => !ALL_DEVICE_SETTINGS.includes(name) && value !== null)
      .map(([name, value]) => {
        const key = SETTING_KEYS[name];
        if (!key) throw new Error(`Unknown setting "${name}".`);
        return [key, typeof value === 'object' ? JSON.stringify(value) : String(value)];
      }),
  ),
  ...(route ? { [ROUTE_KEY]: route } : {}),
});

/**
 * The App Store's iPhone screenshot size. Since the 1.4.0 submission, App
 * Store Connect's iPhone slot, "iPhone with Dynamic Island (medium display)",
 * takes only the 6.1- and 6.3-inch sizes (1179 × 2556 or 1206 × 2622), and
 * rejects the Simulator's 1320 × 2868.
 */
const APP_STORE_SIZE = { width: 1206, height: 2622 };

/**
 * App Store Connect's iPad slot, "iPad 13-inch display", takes 2064 × 2752,
 * the 13-inch iPad Pro's screen, in either orientation. The Simulator's 13-inch
 * iPad Pro takes shots that size, so the copies keep it.
 */
const IPAD_APP_STORE_SIZE = { width: 2064, height: 2752 };

/**
 * The iPhone Duo's two screens, as App Store Connect's iPhone Duo slot takes
 * them, in either orientation: the outer one, folded, and the inner one, open.
 * Its Simulator's shots are these sizes.
 */
const DUO_SCREENS = { folded: { width: 1398, height: 2034 }, open: { width: 2007, height: 2853 } };

/**
 * Writes a store copy of a screenshot without its alpha channel, scaled to
 * `size` if given: the screenshots' PNGs have one, and both stores reject
 * screenshots with transparency. Every pixel is opaque already, so the image
 * looks the same.
 */
const writeOpaqueCopy = async (source, destination, size) => {
  const sharp = require('sharp');
  let image = sharp(source);
  if (size) image = image.resize(size.width, size.height, { fit: 'cover', position: 'centre' });
  await image.removeAlpha().png().toFile(destination);
};

/**
 * Writes an App Store copy at APP_STORE_SIZE. 1320 × 2868 and 1206 × 2622 are
 * the same shape to within a pixel, so scaling to cover crops at most that.
 */
const writeAppStoreCopy = (source, destination) => writeOpaqueCopy(source, destination, APP_STORE_SIZE);

/**
 * Writes App Store copies of one device's shots, refusing one that isn't one of
 * its `sizes`, portrait or landscape, which App Store Connect would reject.
 */
const sizedCopyWriter = (platform, device, sizes) => async (source, destination) => {
  const sharp = require('sharp');
  const { width, height } = await sharp(source).metadata();
  const fits = (size) =>
    (width === size.width && height === size.height) || (width === size.height && height === size.width);
  if (!sizes.some(fits)) {
    const expected = sizes.map((size) => `${size.width} × ${size.height}`).join(' or ');
    throw new Error(`${source} is ${width} × ${height}, not the ${device}'s ${expected}; check ${platform}.device in test/screens/screens.json.`);
  }
  await writeOpaqueCopy(source, destination);
};
const writeIpadAppStoreCopy = sizedCopyWriter('ipad', '13-inch iPad', [IPAD_APP_STORE_SIZE]);
const writeDuoAppStoreCopy = sizedCopyWriter('duo', 'iPhone Duo', Object.values(DUO_SCREENS));

/** The writer for each Apple platform's App Store copies. */
const STORE_COPY_WRITERS = { ios: writeAppStoreCopy, ipad: writeIpadAppStoreCopy, duo: writeDuoAppStoreCopy };

/**
 * The store copies, in upload order: the App Store's from the iPhone shots, as
 * app-store/<language>/<NN>-<shot>.png, and from the iPad shots, as
 * app-store-ipad/<language>/<NN>-<shot>.png (#324), and from the iPhone Duo's,
 * as app-store-duo/<language>/<NN>-<shot>.png (#432), and Google Play's from the
 * Android ones, as google-play/<language>/<NN>-<shot>.png (#372), and from the
 * Android tablet's, as google-play-tablet/<language>/<NN>-<shot>.png (#695). A
 * one-off run's are its languages' sets (oneOffSet), in the same folders (#692).
 */
const STORES = [
  { list: 'appStore', folder: 'app-store', platform: 'ios' },
  { list: 'appStoreIpad', folder: 'app-store-ipad', platform: 'ipad' },
  { list: 'appStoreDuo', folder: 'app-store-duo', platform: 'duo' },
  { list: 'googlePlay', folder: 'google-play', platform: 'android' },
  { list: 'googlePlayTablet', folder: 'google-play-tablet', platform: 'android-tablet' },
];
const storeSets = (config, list) =>
  config.oneOffRun
    ? config.oneOffRun.map((language) => [language, oneOffSet(config, language, list)])
    : Object.entries(config[list] || {});
const planStoreCopies = (config, platform) =>
  STORES.filter((store) => !platform || store.platform === platform).flatMap((store) =>
    storeSets(config, store.list).flatMap(([language, names]) =>
      names.map((name, index) => ({
        name,
        platform: store.platform,
        source: `${store.platform}/${name}.png`,
        file: `${store.folder}/${language}/${String(index + 1).padStart(2, '0')}-${name}.png`,
      })),
    ),
  );
const planAppStore = (config) => planStoreCopies(config, 'ios');

// AsyncStorage keeps short values inline in this file (see RNCAsyncStorage.mm).
const manifestPath = (dataContainer, bundleId) =>
  join(dataContainer, 'Library', 'Application Support', bundleId, 'RCTAsyncLocalStorage_V1', 'manifest.json');

const simctl = (...args) => execFileSync('xcrun', ['simctl', ...args], { encoding: 'utf8' }).trim();

/**
 * The newest installed iOS runtime that can run a device type. Xcode 27's
 * runner image installs some runtimes for the iPhone Duo alone (#432).
 */
const newestRuntime = (runtimes, deviceType) => {
  const ios = runtimes.filter(
    (runtime) =>
      runtime.identifier.includes('SimRuntime.iOS-') &&
      runtime.isAvailable &&
      (!runtime.supportedDeviceTypes ||
        runtime.supportedDeviceTypes.some((type) => type.identifier === deviceType.identifier)),
  );
  const version = (runtime) => runtime.version.split('.').map(Number);
  ios.sort((a, b) => version(b)[0] - version(a)[0] || (version(b)[1] || 0) - (version(a)[1] || 0));
  if (!ios.length) throw new Error(`No installed iOS Simulator runtime runs the "${deviceType.name}".`);
  return ios[0];
};

/**
 * The configured iPhone, or iPad, on the newest iOS runtime it can run,
 * created if the runner lacks one.
 */
const pickDevice = (config, platform = 'ios') => {
  const name = config[platform].device;
  const { devicetypes } = JSON.parse(simctl('list', 'devicetypes', '--json'));
  const type = devicetypes.find((candidate) => candidate.name === name);
  if (!type) throw new Error(`This Xcode has no "${name}" Simulator; update ${platform}.device in test/screens/screens.json.`);
  const runtime = newestRuntime(JSON.parse(simctl('list', 'runtimes', '--json')).runtimes, type);
  const { devices } = JSON.parse(simctl('list', 'devices', 'available', '--json'));
  const existing = (devices[runtime.identifier] || []).find((device) => device.name === name);
  if (existing) return { udid: existing.udid, name, runtime: runtime.name };
  return { udid: simctl('create', name, type.identifier, runtime.identifier), name, runtime: runtime.name };
};

const sleep = (seconds) => new Promise((done) => setTimeout(done, seconds * 1000));
const sleepUntil = (time) => new Promise((done) => setTimeout(done, Math.max(0, time - Date.now())));

/**
 * Seconds after launch from which the screen matched the final shot: the
 * earliest sample from which every later sample matched. Equal to the final
 * shot's time when even the last sample differed, so the screen may still have
 * been changing. `samples` are { seconds, same }, in time order.
 */
const settledAfter = (samples, finalSeconds) => {
  let settled = finalSeconds;
  for (let index = samples.length - 1; index >= 0 && samples[index].same; index--) {
    settled = samples[index].seconds;
  }
  return settled;
};

/** Marks each sample that is pixel for pixel the same as the final shot. */
const compareSamples = async (samples, file) => {
  const sharp = require('sharp');
  const final = await sharp(file).raw().toBuffer();
  for (const sample of samples) sample.same = (await sharp(sample.file).raw().toBuffer()).equals(final);
};

const isRunning = (udid, bundleId) =>
  simctl('spawn', udid, 'launchctl', 'list').includes(`UIKitApplication:${bundleId}`);

const largestSpread = (stats) => Math.max(...stats.channels.map((channel) => channel.stdev));

// A screenshot of a crashed app or an unloaded screen is one flat colour.
// Measured below the status bar, whose clock and icons show even before the
// app has drawn anything.
const looksBlank = async (file) => {
  const sharp = require('sharp');
  const { width, height } = await sharp(file).metadata();
  const top = Math.round(width * 0.14);
  // sharp's stats() measures the whole input, not the crop, so crop into a new image first.
  const below = await sharp(file).extract({ left: 0, top, width, height: height - top }).png().toBuffer();
  return largestSpread(await sharp(below).stats()) < 3;
};

// The launch splash's background colour, from app.json's expo-splash-screen plugin.
const SPLASH_COLOR = (() => {
  const plugins = JSON.parse(readFileSync(join(projectRoot, 'app.json'), 'utf8')).expo.plugins || [];
  const splash = plugins.find((plugin) => Array.isArray(plugin) && plugin[0] === 'expo-splash-screen');
  const hex = (splash && splash[1].backgroundColor) || '#00405C';
  return [1, 3, 5].map((start) => parseInt(hex.slice(start, start + 2), 16));
})();

// Bands above and below the splash's centred logo, as fractions of the height.
// On the splash both are the plain splash colour; every app screen has content
// or a different background there.
const SPLASH_BANDS = [
  [0.16, 0.38],
  [0.62, 0.9],
];

/**
 * Whether the screenshot still shows the launch splash. A slow first launch can
 * leave it up past the wait. The phone's launch screen is plain blue (#538), so
 * looksBlank catches that too; this also catches the blue with the church
 * symbol in its middle, as the launch animation shows (key-screen builds skip
 * it).
 */
const looksLikeSplash = async (file, color = SPLASH_COLOR) => {
  const sharp = require('sharp');
  const { width, height } = await sharp(file).metadata();
  for (const [from, to] of SPLASH_BANDS) {
    const top = Math.round(height * from);
    // sharp's stats() measures the whole input, not the crop, so crop into a new image first.
    const band = await sharp(file)
      .extract({ left: 0, top, width, height: Math.round(height * to) - top })
      .png()
      .toBuffer();
    const { channels } = await sharp(band).stats();
    if (largestSpread({ channels }) >= 3) return false;
    if (channels.slice(0, 3).some((channel, i) => Math.abs(channel.mean - color[i]) > 8)) return false;
  }
  return true;
};

/** The fraction of pixels that differ between two screenshots (files or PNG buffers). */
const differingFraction = async (a, b) => {
  const sharp = require('sharp');
  const [x, y] = await Promise.all(
    [a, b].map((image) => sharp(image).removeAlpha().raw().toBuffer({ resolveWithObject: true })),
  );
  if (x.info.width !== y.info.width || x.info.height !== y.info.height) return 1;
  let differing = 0;
  for (let i = 0; i < x.data.length; i += 3) {
    if (x.data[i] !== y.data[i] || x.data[i + 1] !== y.data[i + 1] || x.data[i + 2] !== y.data[i + 2]) differing++;
  }
  return differing / (x.info.width * x.info.height);
};

/**
 * The summary's lines for shots launched again (LAUNCHES), each also a warning
 * on the run, so a launch problem that keeps coming back is noticed.
 */
const relaunchLines = (relaunched) => {
  for (const shot of relaunched) console.log(`::warning::Launched again: ${shot}`);
  return relaunched.length
    ? ['', `Launched again after a stuck launch (${relaunched.length}):`, ...relaunched.map((shot) => `- ⚠️ ${shot}`)]
    : [];
};

/**
 * Takes the shot into `file` with `screenshot()`: again while the screen is
 * blank or still shows the splash, then again while it's still changing,
 * compared with `lastSample` (the screenshot taken just before) and then with
 * each retake. Returns how many screenshots that took.
 */
const takeFinalShot = async (screenshot, file, { lastSample, pause = 2 } = {}) => {
  const drawn = async () => !(await looksBlank(file)) && !(await looksLikeSplash(file));
  let taken = 1;
  screenshot();
  let ready = await drawn();
  for (let retry = 0; retry < BLANK_RETRIES && !ready; retry++) {
    await sleep(pause);
    screenshot();
    taken++;
    ready = await drawn();
  }
  let previous = lastSample;
  for (
    let retry = 0;
    retry < STILL_RETRIES && ready && previous && (await differingFraction(previous, file)) > STILL_FRACTION;
    retry++
  ) {
    previous = readFileSync(file);
    await sleep(pause);
    screenshot();
    taken++;
  }
  return taken;
};

/**
 * Whether nothing shows through behind the status bar. Text scrolled up under it
 * would reach the plain strip below the clock and icons, or the gaps beside
 * them; the clock, the icons, and the Dynamic Island never do. The positions
 * are fractions of the width, measured on the iPhone in screens.json.
 */
const STATUS_BAR_REGIONS = [
  { x: [0.05, 0.95], y: [0.118, 0.138] }, // the strip below the icons
  { x: [0.015, 0.135], y: [0.032, 0.114] }, // left of the clock
  { x: [0.235, 0.348], y: [0.032, 0.114] }, // between the clock and the island
  { x: [0.653, 0.705], y: [0.032, 0.114] }, // between the island and the icons
  { x: [0.917, 0.985], y: [0.032, 0.114] }, // right of the icons
];

const statusBarClear = async (file, regions = STATUS_BAR_REGIONS) => {
  const sharp = require('sharp');
  const { width } = await sharp(file).metadata();
  for (const { x, y } of regions) {
    const region = {
      left: Math.round(width * x[0]),
      top: Math.round(width * y[0]),
      width: Math.round(width * (x[1] - x[0])),
      height: Math.round(width * (y[1] - y[0])),
    };
    // sharp's stats() measures the whole input, not the crop, so crop into a new image first.
    const crop = await sharp(file).extract(region).png().toBuffer();
    if (largestSpread(await sharp(crop).stats()) >= 6) return false;
  }
  return true;
};

/**
 * The iPad's status bar is one 24-point line, the clock and date on the left
 * and the icons on the right, with no island: text behind it would show in the
 * gap between them. iOS 27 also writes the app's name after the date, so the gap
 * starts after it, with room for a longer date. Measured on the 13-inch iPad in
 * each orientation (#324, #432), again as fractions of the width.
 */
const STATUS_BAR_REGIONS_BY_SCREEN = {
  ios: STATUS_BAR_REGIONS,
  ipad: [{ x: [0.41, 0.89], y: [0.004, 0.02] }],
  'ipad-landscape': [{ x: [0.31, 0.9], y: [0.003, 0.015] }],
};

/** The device a shot was taken on, and which way it was turned or folded: ipad-landscape, duo-folded. */
const screenOf = (shot) => {
  if (shot.settings.folded) return `${shot.platform}-folded`;
  return shot.settings.orientation === 'landscape' ? `${shot.platform}-landscape` : shot.platform;
};

/**
 * Where the iPhone's clock sits, between the regions beside it above, as
 * fractions of the width.
 */
const CLOCK_REGION = { x: [0.135, 0.235], y: [0.032, 0.114] };

/**
 * The colour of the status bar's clock and icons: 'light', 'dark', or null
 * when the clock doesn't stand out from what's behind it. Most of the clock's
 * box is what's behind it, so its middle brightness is that; the clock is the
 * pixels much brighter or darker (#733).
 */
const statusBarIcons = async (file, region = CLOCK_REGION) => {
  const sharp = require('sharp');
  const { width } = await sharp(file).metadata();
  const { data, info } = await sharp(file)
    .extract({
      left: Math.round(width * region.x[0]),
      top: Math.round(width * region.y[0]),
      width: Math.round(width * (region.x[1] - region.x[0])),
      height: Math.round(width * (region.y[1] - region.y[0])),
    })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const brightness = [];
  for (let index = 0; index < data.length; index += info.channels) {
    brightness.push(0.2126 * data[index] + 0.7152 * data[index + 1] + 0.0722 * data[index + 2]);
  }
  const middle = [...brightness].sort((a, b) => a - b)[brightness.length >> 1];
  const brighter = brightness.filter((value) => value - middle > 64).length;
  const darker = brightness.filter((value) => middle - value > 64).length;
  if (Math.max(brighter, darker) < brightness.length * 0.01) return null;
  return brighter > darker ? 'light' : 'dark';
};

const CHECKS = {
  statusBarClear: (file, shot) => statusBarClear(file, STATUS_BAR_REGIONS_BY_SCREEN[screenOf(shot)]),
  // Over a dark hero, under the status bar: the page's LightStatusBar.
  lightStatusBarIcons: async (file) => (await statusBarIcons(file)) === 'light',
  // Dark on the light theme, light on the dark: the root Stack's style.
  themeStatusBarIcons: async (file, shot) =>
    (await statusBarIcons(file)) === (shot.settings.theme === 'dark' ? 'light' : 'dark'),
};

const serveSim = (...args) =>
  execFileSync(SERVE_SIM, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] });

/**
 * Turns a landscape screenshot upright, if it isn't. Through Xcode 26, simctl
 * saved the screen as the iPad holds it in portrait, so with serve-sim's
 * landscape_left the app's top was on the image's left. Xcode 27.2's saves it
 * upright already, and turning that put every turned shot on its side (#432).
 */
const turnUpright = async (file) => {
  const sharp = require('sharp');
  const { width, height } = await sharp(file).metadata();
  if (width > height) return;
  writeFileSync(file, await sharp(file).rotate(90).png().toBuffer());
};

/** Turns the Simulator to an orientation, and waits for the app to turn with it. */
const turnDevice = async (udid, orientation) => {
  serveSim('rotate', SERVE_SIM_ORIENTATIONS[orientation], '-d', udid);
  await sleep(3);
};

/**
 * The iPhone Duo's screens' display IDs, folded and open, from `simctl io
 * enumerate`, by their sizes in pixels. A screenshot of a Simulator with two
 * screens has to name one.
 */
const findDuoDisplays = (listing) => {
  const ids = new Map(
    [...listing.matchAll(/Screen ID: (\d+)[\s\S]*?Pixel Size: \{(\d+), \d+\}/g)].map(([, id, width]) => [Number(width), id]),
  );
  return Object.fromEntries(
    Object.entries(DUO_SCREENS).map(([name, { width }]) => {
      if (!ids.has(width)) throw new Error(`The Simulator lists no screen ${width} pixels wide, the iPhone Duo's ${name} one.`);
      return [name, ids.get(width)];
    }),
  );
};

/**
 * Folds or opens the iPhone Duo, and waits for the app to change with it.
 * serve-sim's first try can fail while its helper starts, as on #432's runs.
 */
const FOLD_TRIES = 4;
const foldDevice = async (udid, folded) => {
  for (let attempt = 1; ; attempt++) {
    try {
      serveSim('fold', folded ? '0' : '180', '-d', udid);
      break;
    } catch (error) {
      if (attempt === FOLD_TRIES) throw error;
      await sleep(5);
    }
  }
  await sleep(5);
};

// A screenshot on a slow runner once never finished (#432), so each gets a
// limit, and another try.
const SCREENSHOT_SECONDS = 60;
const takeScreenshot = (udid, file, display) => {
  const args = ['simctl', 'io', udid, 'screenshot', '--type=png', '--mask=ignored', ...(display ? [`--display=${display}`] : []), file];
  const options = { encoding: 'utf8', timeout: SCREENSHOT_SECONDS * 1000 };
  try {
    execFileSync('xcrun', args, options);
  } catch (error) {
    if (error.code !== 'ETIMEDOUT') throw error;
    execFileSync('xcrun', args, options);
  }
};

const capture = async (outDir, { group, platform = 'ios' } = {}) => {
  const config = loadConfig();
  // A group may have no shots, as in a one-off run (#692), and still writes its results.
  mkdirSync(outDir, { recursive: true });
  const bundleId = JSON.parse(readFileSync(join(projectRoot, 'app.json'), 'utf8')).expo.ios.bundleIdentifier;
  const device = pickDevice(config, platform);
  const { udid } = device;
  spawnSync('xcrun', ['simctl', 'boot', udid]); // Already booted is fine.
  simctl('bootstatus', udid, '-b');
  // A fixed status bar, so the images differ only when the app does.
  simctl('status_bar', udid, 'override', '--time', '9:41', '--dataNetwork', 'wifi', '--wifiMode', 'active',
    '--wifiBars', '3', '--cellularMode', 'active', '--cellularBars', '4', '--batteryState', 'discharging',
    '--batteryLevel', '100');
  const dataContainer = simctl('get_app_container', udid, bundleId, 'data');
  const failures = [];
  const relaunched = [];
  const captured = new Set();
  const timings = [];
  const sampleDir = mkdtempSync(join(tmpdir(), 'key-screen-samples-'));
  const started = Date.now();
  const shots = takeGroup(planCaptures(config, platform), group, config);
  // serve-sim's helper, which turns the iPad, runs until the Simulator shuts down.
  let orientation = 'portrait';
  if (shots.some((shot) => shot.settings.orientation && shot.settings.orientation !== orientation)) {
    serveSim('--detach', udid);
  }
  // It folds and opens the iPhone Duo too, which starts folded (#432).
  const displays = platform === 'duo' ? findDuoDisplays(simctl('io', udid, 'enumerate')) : {};
  let folded = platform === 'duo' ? true : undefined;
  if (platform === 'duo' && shots.length) serveSim('--detach', udid);
  const screenshot = (file) => takeScreenshot(udid, file, folded ? displays.folded : displays.open);

  for (const shot of shots) {
    if (shot.settings.folded !== folded) {
      folded = shot.settings.folded;
      await foldDevice(udid, folded);
    }
    if (shot.settings.orientation && shot.settings.orientation !== orientation) {
      orientation = shot.settings.orientation;
      await turnDevice(udid, orientation);
    }
    // A stuck launch gets another (LAUNCHES).
    for (let launch = 1; launch <= LAUNCHES; launch++) {
      spawnSync('xcrun', ['simctl', 'terminate', udid, bundleId]); // Not running is fine.
      const manifest = manifestPath(dataContainer, bundleId);
      mkdirSync(dirname(manifest), { recursive: true });
      writeFileSync(manifest, JSON.stringify(buildManifest(shot.settings, shot.route)));
      simctl('ui', udid, 'appearance', shot.settings.theme === 'dark' ? 'dark' : 'light');
      simctl('ui', udid, 'content_size', shot.settings.iosTextSize);
      simctl('launch', udid, bundleId);
      const launched = Date.now();
      const samples = [];
      for (let seconds = SAMPLE_EVERY; seconds < shot.wait; seconds += SAMPLE_EVERY) {
        await sleepUntil(launched + seconds * 1000);
        const sample = join(sampleDir, `${seconds}.png`);
        screenshot(sample);
        samples.push({ seconds, file: sample });
      }
      await sleepUntil(launched + shot.wait * 1000);
      const recorded = shot.record && RECORDS[shot.record];
      const readShotRecord = () => readRecord(manifest, shot.record);
      if (recorded) await waitForRecord(readShotRecord, recorded);

      const file = join(outDir, shot.file);
      mkdirSync(dirname(file), { recursive: true });
      // The whole rectangular screen, without the rounded corners. (The iOS 26
      // Simulator still draws the Dynamic Island.) Taken even when something went
      // wrong, so the artifact shows what was on screen. It waits for a screen
      // that's still blank, or still loading (takeFinalShot).
      // A screen that keeps changing, such as audio playing, is taken as it is.
      await takeFinalShot(() => screenshot(file), file, {
        lastSample: shot.later ? undefined : samples.at(-1)?.file,
      });
      const records = recorded ? [readShotRecord()] : [];
      const finalSeconds = Math.round((Date.now() - launched) / 1000);
      await compareSamples(samples, file);
      if (shot.settings.orientation === 'landscape') await turnUpright(file);
      const settled = settledAfter(samples, finalSeconds);
      const problems = [];
      if (!isRunning(udid, bundleId)) problems.push(`the app wasn't running after opening ${shot.url}`);
      // The app removes the saved screen once it has opened it.
      const left = JSON.parse(readFileSync(manifest, 'utf8'));
      if (shot.route && left[ROUTE_KEY]) problems.push("the app didn't open the saved screen");
      if (await looksBlank(file)) problems.push('the screen is blank');
      else if (await looksLikeSplash(file)) problems.push('the app still shows its splash screen');
      if (problems.length && launch < LAUNCHES) {
        relaunched.push(`${shot.file}: ${problems.join(', ')}, after ${finalSeconds}s`);
        console.log(`${shot.file} <- ${shot.url}  (${problems.join(', ')} after ${finalSeconds}s; launching again)`);
        continue;
      }
      if (shot.later) {
        await sleep(shot.later);
        const laterFile = join(outDir, shot.laterFile);
        screenshot(laterFile);
        if (shot.settings.orientation === 'landscape') await turnUpright(laterFile);
        if (recorded) records.push(readShotRecord());
      }
      const recordCheck = recorded
        ? await recorded.check({ first: records[0], later: records[1], seconds: shot.later })
        : { problems: [] };
      if (recordCheck.problems.length && launch < LAUNCHES) {
        relaunched.push(`${shot.file}: ${recordCheck.problems.join(', ')}, after ${finalSeconds}s`);
        console.log(`${shot.file} <- ${shot.url}  (${recordCheck.problems.join(', ')}; launching again)`);
        continue;
      }
      timings.push({ shot: shot.name, file: shot.file, wait: shot.wait, shotAt: finalSeconds, settledAfter: settled });
      for (const check of shot.checks) {
        if (!CHECKS[check]) problems.push(`unknown check "${check}"`);
        else if (!(await CHECKS[check](file, shot))) problems.push(`failed ${check}`);
      }
      if (shot.record && !recorded) problems.push(`unknown record "${shot.record}"`);
      if (recorded) {
        const { problems: wrong, notes = [] } = recordCheck;
        problems.push(...wrong);
        for (const problem of wrong) console.log(`::error::${shot.file}: ${problem}`);
        for (const note of notes) console.log(`::warning::${shot.file}: ${note}`);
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
  rmSync(sampleDir, { recursive: true, force: true });
  writeFileSync(join(outDir, 'settle-times.json'), `${JSON.stringify(timings, null, 2)}\n`);

  // A group has only some of the shots; merge-key-screens.cjs makes these
  // once the groups are joined.
  for (const copy of group ? [] : planStoreCopies(config, platform)) {
    if (!captured.has(copy.name)) {
      failures.push(`${copy.file}: its shot "${copy.name}" wasn't captured`);
      continue;
    }
    const file = join(outDir, copy.file);
    mkdirSync(dirname(file), { recursive: true });
    await STORE_COPY_WRITERS[platform](join(outDir, copy.source), file);
  }

  const minutes = ((Date.now() - started) / 60000).toFixed(1);
  const part = group ? `, group ${group}` : '';
  const storeFolder = STORES.find((store) => store.platform === platform).folder;
  const summary = [
    `### Key screens (${device.name}, ${device.runtime}${part})`,
    '',
    group
      ? `${captured.size} captured in ${minutes} minutes; the joined artifact's \`screens/\` folder has every group's.`
      : `${captured.size} captured in ${minutes} minutes, in \`screens/\`, with the App Store shots in \`screens/${storeFolder}/\`.`,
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

// The tabs, by their English labels, and the order pressTabs presses them in:
// the selected tab first, then each of the others, then back to the Bible,
// whose own listener takes over the press.
const TAB_LABELS = ['Home', 'Bible', 'Explore', 'You'];
const TAB_PRESS_ORDER = ['Bible', 'Explore', 'You', 'Home', 'Bible'];

/**
 * Where each tab's label is, as fractions of the screen from the top left,
 * from the text read from a screenshot: the lowest line that reads exactly
 * the label, so a word higher up the page isn't taken for it.
 */
const findTabs = (lines) =>
  Object.fromEntries(
    TAB_LABELS.map((label) => {
      const matches = lines.filter((line) => line.text.trim() === label && line.box[1] > 0.75);
      const lowest = matches.sort((a, b) => b.box[1] - a.box[1])[0];
      return [label, lowest && { x: lowest.box[0] + lowest.box[2] / 2, y: lowest.box[1] + lowest.box[3] / 2 }];
    }),
  );

/**
 * Presses each tab in turn on a Bible chapter, as a member would, and fails
 * if the app stops running. The shots open every screen by deep link and
 * never press a tab, so they missed 1.7.0's first builds crashing on every
 * tab press. RapidOCR finds the tabs' labels in a screenshot, and serve-sim
 * presses them, as fractions of the screen. Saves a screenshot after each
 * press in <outDir>/<platform>-tabs/.
 */
const pressTabs = async (outDir, { platform = 'ios' } = {}) => {
  // The routine list, whose English Bible shot it opens, in a one-off run too.
  const config = loadConfig(undefined, { oneOff: '' });
  const bundleId = JSON.parse(readFileSync(join(projectRoot, 'app.json'), 'utf8')).expo.ios.bundleIdentifier;
  const { udid, name } = pickDevice(config, platform);
  spawnSync('xcrun', ['simctl', 'boot', udid]); // Already booted is fine.
  simctl('bootstatus', udid, '-b');
  // serve-sim's helper, which presses, runs until the Simulator shuts down.
  // One may already be running from the iPad's landscape shots.
  spawnSync(SERVE_SIM, ['--detach', udid], { stdio: 'inherit' });
  await turnDevice(udid, 'portrait');
  const shot = planCaptures(config, platform).find((candidate) => candidate.name === 'bible-dual-default');
  const dataContainer = simctl('get_app_container', udid, bundleId, 'data');
  spawnSync('xcrun', ['simctl', 'terminate', udid, bundleId]); // Not running is fine.
  mkdirSync(dirname(manifestPath(dataContainer, bundleId)), { recursive: true });
  writeFileSync(manifestPath(dataContainer, bundleId), JSON.stringify(buildManifest(shot.settings, shot.route)));
  simctl('ui', udid, 'appearance', 'light');
  simctl('ui', udid, 'content_size', shot.settings.iosTextSize);
  simctl('launch', udid, bundleId);
  await sleep(shot.wait + 5);

  const dir = join(outDir, `${platform}-tabs`);
  mkdirSync(dir, { recursive: true });
  const first = join(dir, '0-opened.png');
  simctl('io', udid, 'screenshot', '--type=png', '--mask=ignored', first);
  const read = JSON.parse(
    execFileSync(process.env.OCR_PYTHON || 'python3', ['-I', join(__dirname, 'ocr-screens.py'), first], { encoding: 'utf8' }),
  );
  const tabs = findTabs(Object.values(read)[0] || []);
  const running = () => simctl('spawn', udid, 'launchctl', 'list').includes(`UIKitApplication:${bundleId}`);
  const failures = [];
  const missing = TAB_LABELS.filter((label) => !tabs[label]);
  if (missing.length) failures.push(`no ${missing.join(', ')} tab found on the Bible screen (see ${platform}-tabs/0-opened.png)`);
  else if (!running()) failures.push('the app stopped before any tab was pressed');
  else {
    for (const [index, label] of TAB_PRESS_ORDER.entries()) {
      serveSim('tap', String(tabs[label].x), String(tabs[label].y), '-d', udid);
      await sleep(3);
      simctl('io', udid, 'screenshot', '--type=png', '--mask=ignored', join(dir, `${index + 1}-${label}.png`));
      if (!running()) {
        failures.push(`the app stopped when the ${label} tab was pressed`);
        break;
      }
    }
  }
  const summary = [
    `### Tab presses (${name})`,
    '',
    failures.length
      ? failures.map((failure) => `- ❌ ${failure}`).join('\n')
      : `Pressed ${TAB_PRESS_ORDER.join(', ')}; the app kept running.`,
    '',
  ].join('\n');
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary);
  console.log(summary);
  if (failures.length) process.exitCode = 1;
};

if (require.main === module) {
  const argument = (name) => {
    const index = process.argv.indexOf(name);
    return index === -1 ? undefined : process.argv[index + 1];
  };
  const platform = argument('--platform') || 'ios';
  if (!['ios', 'ipad', 'duo'].includes(platform)) {
    console.error('--platform is ios, ipad or duo; capture-android-screens.cjs takes the Android shots.');
    process.exit(2);
  }
  if (process.argv.includes('--pick-device')) {
    console.log(pickDevice(loadConfig(), platform).udid);
  } else if (process.argv.includes('--press-tabs')) {
    pressTabs(resolve(argument('--out') || '.'), { platform }).catch((error) => {
      console.error(error);
      process.exit(1);
    });
  } else {
    const outDir = argument('--out');
    if (!outDir) {
      console.error(
        'Usage: node scripts/capture-ios-screens.cjs [--platform ios|ipad|duo] --pick-device | --out <dir> [--group <group>] | --press-tabs [--out <dir>]',
      );
      process.exit(2);
    }
    capture(resolve(outDir), { group: argument('--group'), platform }).catch((error) => {
      console.error(error);
      process.exit(1);
    });
  }
}

module.exports = {
  newestRuntime,
  pickDevice,
  ONE_OFF_ENV,
  allScreens,
  splitShotName,
  oneOffSet,
  findTabs,
  TAB_PRESS_ORDER,
  shotCost,
  takeGroup,
  settledAfter,
  compareSamples,
  looksBlank,
  looksLikeSplash,
  SETTING_KEYS,
  BASE_SETTINGS,
  DEVICE_SETTINGS,
  PLATFORMS,
  ROUTE_KEY,
  SAMPLE_EVERY,
  takeFinalShot,
  relaunchLines,
  LAUNCHES,
  differingFraction,
  STILL_FRACTION,
  STILL_RETRIES,
  loadConfig,
  planCaptures,
  planSplitCaptures,
  SPLIT_TEXT_SCALE,
  buildManifest,
  planAppStore,
  planStoreCopies,
  variantsOn,
  writeAppStoreCopy,
  writeIpadAppStoreCopy,
  writeDuoAppStoreCopy,
  writeOpaqueCopy,
  APP_STORE_SIZE,
  IPAD_APP_STORE_SIZE,
  DUO_SCREENS,
  findDuoDisplays,
  SERVE_SIM,
  STORE_COPY_WRITERS,
  STATUS_BAR_REGIONS_BY_SCREEN,
  screenOf,
  turnUpright,
  manifestPath,
  statusBarClear,
  statusBarIcons,
  CHECKS,
};
