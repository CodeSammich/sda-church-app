import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const {
  MARKER,
  PATCHES,
  applyPatch,
  ensureReactNativeScreensPatched,
  patchInstalledReactNativeScreens,
} = require('../scripts/patch-react-native-screens.cjs');

type Patch = Readonly<{ target: string; anchor: string; replacement: string }>;

const root = path.join(__dirname, '..');
const nodeModules = path.join(root, 'node_modules');
const [animation, event] = PATCHES as readonly Patch[];

// react-native-screens 4.30.1's enter animation, unpatched.
const ORIGINAL_ANIMATION = `    internal fun createEnterAnimator(
        view: View,
        isInterrupting: Boolean = false,
    ): Animator {
        val startY = if (isInterrupting) view.translationY else view.height.toFloat()
        val startAlpha = if (isInterrupting) dimmingManager.dimmingViewAlpha else 0f

${animation.anchor}
    }
`;

// And its event that passes a sheet's new size to React Native.
const ORIGINAL_EVENT = `    override fun canCoalesce(): Boolean = false

    override fun experimental_isSynchronous(): Boolean = true

    companion object : NamingAwareEventType {
`;

describe("Android's sheets show with animations off (#867)", () => {
  it('moves the sheet below the screen before its slide starts, not as it starts', () => {
    const patched = applyPatch(ORIGINAL_ANIMATION, animation);
    expect(patched).toContain(MARKER);
    expect(patched).not.toContain('doOnStart { view.translationY = startY }');
    // Set first, then the animation that slides it up from there.
    expect(patched.indexOf('view.translationY = startY')).toBeLessThan(patched.indexOf('return AnimatorSet()'));
  });
});

describe("Android's sheets don't freeze the app (#888)", () => {
  it("doesn't make the main thread wait for JavaScript when a sheet's size changes", () => {
    // JavaScript waits for the main thread each time it reads the Bible audio
    // player. When each waited for the other, the app froze.
    const patched = applyPatch(ORIGINAL_EVENT, event);
    expect(patched).toContain(MARKER);
    expect(patched).toContain('experimental_isSynchronous(): Boolean = false');
    expect(patched).not.toContain('experimental_isSynchronous(): Boolean = true');
  });

  it('leaves no event in react-native-screens that makes the main thread wait', () => {
    // Every Kotlin file, so an update that adds another such event fails here.
    const source = path.join(nodeModules, 'react-native-screens', 'android', 'src');
    const waiting = (fs.readdirSync(source, { recursive: true }) as string[])
      .filter((file) => file.endsWith('.kt'))
      .filter((file) => {
        const text = fs.readFileSync(path.join(source, file), 'utf8');
        const isEvent = path.join('react-native-screens', 'android', 'src', file) === event.target;
        const built = isEvent ? applyPatch(text, event) : text;
        return /experimental_isSynchronous\(\)(: Boolean)?\s*(=|\{\s*return)\s*true/.test(built);
      });
    expect(waiting).toEqual([]);
  });
});

describe('the react-native-screens patches', () => {
  it.each([
    ['animation', animation, ORIGINAL_ANIMATION],
    ['event', event, ORIGINAL_EVENT],
  ])('change nothing the second time, and nothing they do not know (%s)', (_name, patch, original) => {
    const patched = applyPatch(original, patch);
    expect(applyPatch(patched, patch)).toBe(patched);
    expect(applyPatch(original.replace(patch.anchor, ''), patch)).toBeNull();
  });

  it.each(PATCHES as readonly Patch[])('fit the installed react-native-screens ($target)', (patch) => {
    // If this fails after updating react-native-screens, check whether it now
    // has its own fix (scripts/patch-react-native-screens.cjs says what each
    // one is). If it does, delete that patch and its tests, or the script and
    // its call in scripts/build-android-native.mjs once none are left; if
    // not, update the patch for the new file.
    const patched = applyPatch(fs.readFileSync(path.join(nodeModules, patch.target), 'utf8'), patch);
    expect(patched).not.toBeNull();
    expect(patched).toContain(MARKER);
  });

  describe('on an installed copy', () => {
    let copy: string;
    const write = (patch: Patch, text: string) => {
      fs.mkdirSync(path.dirname(path.join(copy, patch.target)), { recursive: true });
      fs.writeFileSync(path.join(copy, patch.target), text);
    };
    const read = (patch: Patch) => fs.readFileSync(path.join(copy, patch.target), 'utf8');

    beforeEach(() => {
      copy = fs.mkdtempSync(path.join(os.tmpdir(), 'rn-screens-patch-'));
      jest.spyOn(console, 'log').mockImplementation(() => {});
    });
    afterEach(() => {
      jest.restoreAllMocks();
      fs.rmSync(copy, { recursive: true, force: true });
    });

    it('are all made, once', () => {
      write(animation, ORIGINAL_ANIMATION);
      write(event, ORIGINAL_EVENT);
      ensureReactNativeScreensPatched(copy);
      expect(read(animation)).toContain(MARKER);
      expect(read(event)).toContain('experimental_isSynchronous(): Boolean = false');
      const statuses = patchInstalledReactNativeScreens(copy).map(({ status }: { status: string }) => status);
      expect(statuses).toEqual(['already', 'already']);
    });

    it('stop the build, and change nothing, if one does not fit', () => {
      write(animation, ORIGINAL_ANIMATION);
      write(event, ORIGINAL_EVENT.replace('= true', '= isSynchronous'));
      expect(() => ensureReactNativeScreensPatched(copy)).toThrow('FormSheetSyncFlushEvent.kt (unknown)');
      expect(read(animation)).toBe(ORIGINAL_ANIMATION);
    });

    it('stop the build if a file has gone', () => {
      write(animation, ORIGINAL_ANIMATION);
      expect(() => ensureReactNativeScreensPatched(copy)).toThrow('FormSheetSyncFlushEvent.kt (missing)');
      expect(read(animation)).toBe(ORIGINAL_ANIMATION);
    });
  });

  it('are made before each Android build, before Gradle', () => {
    const build = fs.readFileSync(path.join(root, 'scripts', 'build-android-native.mjs'), 'utf8');
    const patch = build.indexOf('ensureReactNativeScreensPatched();');
    expect(patch).toBeGreaterThan(0);
    expect(patch).toBeLessThan(build.indexOf('await runGradle('));
  });
});
