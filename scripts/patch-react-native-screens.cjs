/**
 * Two fixes to Android's bottom sheets, react-native-screens' FormSheet
 * (components/AppSheet.tsx).
 *
 * 1. Sheets show with animations off (#867). FormSheet slides a sheet in with
 *    an AnimatorSet whose `doOnStart` first moves the sheet below the screen.
 *    With Android's animations off (Settings → Accessibility → Remove
 *    animations, which older members turn on, and the key-screen emulators),
 *    Android runs a zero-length animation to its end as it starts, before that
 *    `doOnStart`: the slide ends at the top, then `doOnStart` moves the sheet
 *    back below the screen, where it stays. Only the dim showed, over the
 *    page, with no sheet. This moves the sheet below the screen when the
 *    animation is made, just before it starts, so a zero-length one ends with
 *    the sheet in place. With animations on, nothing changes: the sheet
 *    starts below and slides up.
 *
 * 2. Sheets don't freeze the app (#888). When a sheet's size changes, as it
 *    does each time one opens, FormSheet sends itself a synchronous event, to
 *    pass the new size to React Native sooner. At the next frame, that makes
 *    the main thread wait for JavaScript
 *    (`executeSynchronouslyOnSameThread_CAN_DEADLOCK`). When JavaScript was
 *    itself waiting for the main thread, as it does each time it reads the
 *    Bible audio player (expo-audio's `runOnMain`), neither could go on, and
 *    Android said the app wasn't responding. While Bible audio played, opening
 *    and closing sheets on any tab soon did it. This makes the event an
 *    ordinary one: the new size still goes out with the next batch of events,
 *    and the main thread doesn't wait for it.
 *
 * Gradle builds react-native-screens from node_modules, so every Android build
 * runs this first (scripts/build-android-native.mjs), and stops if either fix
 * doesn't fit the installed react-native-screens, changing nothing; once
 * applied, it changes nothing. `test/react-native-screens-patch.test.ts` fails
 * if one no longer fits. Delete a fix once react-native-screens has its own:
 * for 1, it sets the start position before it starts the animation; for 2,
 * FormSheet no longer sends a synchronous event.
 *
 *   node scripts/patch-react-native-screens.cjs
 */
const fs = require('node:fs');
const path = require('node:path');

const MARKER = 'Patched by scripts/patch-react-native-screens.cjs';

const FORM_SHEET = path.join(
  'react-native-screens',
  'android',
  'src',
  'main',
  'java',
  'com',
  'swmansion',
  'rnscreens',
  'gamma',
  'modals',
  'formsheet',
);

// react-native-screens 4.30's enter animation, from the AnimatorSet on.
const ANIMATION_ANCHOR = `        return AnimatorSet().apply {
            playTogether(slideAnimator, alphaAnimator)
            duration = animationDuration
            doOnStart { view.translationY = startY }
        }`;

const ANIMATION_REPLACEMENT = `        // ${MARKER} (#867): with animations off, a
        // zero-length animation ends as it starts, before doOnStart, which
        // left the sheet below the screen. So it starts below the screen now.
        view.translationY = startY
        return AnimatorSet().apply {
            playTogether(slideAnimator, alphaAnimator)
            duration = animationDuration
        }`;

// react-native-screens 4.30's event, which makes the main thread wait for JavaScript.
const EVENT_ANCHOR = `    override fun experimental_isSynchronous(): Boolean = true`;

const EVENT_REPLACEMENT = `    // ${MARKER} (#888): a synchronous event makes
    // the main thread wait for JavaScript, which froze the app when JavaScript
    // was waiting for the main thread. The size still goes out with the next
    // batch of events.
    override fun experimental_isSynchronous(): Boolean = false`;

const PATCHES = [
  {
    target: path.join(FORM_SHEET, 'FormSheetAnimatorFactory.kt'),
    anchor: ANIMATION_ANCHOR,
    replacement: ANIMATION_REPLACEMENT,
  },
  {
    target: path.join(FORM_SHEET, 'FormSheetSyncFlushEvent.kt'),
    anchor: EVENT_ANCHOR,
    replacement: EVENT_REPLACEMENT,
  },
];

/**
 * Returns `source` with `patch` made, the same text if it already is, or null
 * if it isn't the code this patch knows.
 */
const applyPatch = (source, { anchor, replacement }) => {
  if (source.includes(MARKER)) return source;
  if (!source.includes(anchor)) return null;
  return source.replace(anchor, replacement);
};

/**
 * Patches the installed react-native-screens. Returns what it did to each
 * file. Writes nothing unless every patch fits.
 */
const patchInstalledReactNativeScreens = (nodeModules = path.join(__dirname, '..', 'node_modules')) => {
  const results = PATCHES.map((patch) => {
    const file = path.join(nodeModules, patch.target);
    if (!fs.existsSync(file)) return { status: 'missing', file };
    const source = fs.readFileSync(file, 'utf8');
    const patched = applyPatch(source, patch);
    if (patched === null) return { status: 'unknown', file };
    if (patched === source) return { status: 'already', file };
    return { status: 'patched', file, patched };
  });
  const fits = results.every(({ status }) => status === 'patched' || status === 'already');
  if (fits) {
    results.filter(({ status }) => status === 'patched').forEach(({ file, patched }) => fs.writeFileSync(file, patched));
  }
  return results.map(({ status, file }) => ({ status, file }));
};

/** Patches the installed react-native-screens, or throws if it can't. */
const ensureReactNativeScreensPatched = (nodeModules) => {
  const results = patchInstalledReactNativeScreens(nodeModules);
  const misfit = results.find(({ status }) => status !== 'patched' && status !== 'already');
  if (misfit) {
    throw new Error(
      `scripts/patch-react-native-screens.cjs doesn't fit ${misfit.file} (${misfit.status}). ` +
        'Check whether react-native-screens now has its own fix (see the script), and update or delete that patch.',
    );
  }
  results
    .filter(({ status }) => status === 'patched')
    .forEach(({ file }) => console.log(`Patched react-native-screens' sheets: ${file}`));
};

if (require.main === module) {
  ensureReactNativeScreensPatched();
}

module.exports = {
  MARKER,
  PATCHES,
  applyPatch,
  ensureReactNativeScreensPatched,
  patchInstalledReactNativeScreens,
};
