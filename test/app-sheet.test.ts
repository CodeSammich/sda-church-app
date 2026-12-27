import { AppSheet, SHEET_REOPEN_GAP_MS, STILL_OPENING_FALLBACK_MS } from '@/components/AppSheet';
import { getRevealOffset } from '@/components/PopupScrollView';
import {
  ANDROID_DRAG_HANDLE_HEIGHT,
  DEFAULT_SHEET_DETENTS,
  getAndroidSheetFrame,
  getIosSheetFrame,
  getSheetDetents,
  getSheetFraction,
  getVisibleSheetHeight,
  sameSheetDetents,
  SHORT_SHEET_SECOND_DETENT,
} from '@/components/SheetDetents';
import { customDarkTheme, customLightTheme } from '@/constants/Themes';
import { act, fireEvent } from '@testing-library/react-native';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { createElement, useEffect, useState } from 'react';
import { Dimensions, Platform, StyleSheet, Text, type ViewStyle } from 'react-native';
import { renderWithPreferences } from './helpers/render-preferences';
import { getSheetHosts } from './helpers/sheets';

// An iPhone's sheet: 780 points at the large detent. The Android phone the
// key screens use: a 923-point screen, a 24-point status bar and navigation
// bar, and the drag handle's 48-point row.
const IPHONE = getIosSheetFrame(780);
const ANDROID = getAndroidSheetFrame(923, { top: 24, bottom: 24 });

describe('sheet detents (#867)', () => {
  it("knows each platform's room", () => {
    expect(ANDROID).toEqual({ largeHeight: 923 - 24 - 24 - ANDROID_DRAG_HANDLE_HEIGHT, windowHeight: 923, chrome: 72 });
    // iOS sizes the content to the detent; Android shows a detent's height
    // less its handle and the navigation bar.
    expect(getVisibleSheetHeight(IPHONE, 0.5)).toBe(390);
    expect(getVisibleSheetHeight(ANDROID, 0.5)).toBeCloseTo(923 / 2 - 72);
    expect(getVisibleSheetHeight(ANDROID, 1)).toBe(ANDROID.largeHeight);
    expect(getSheetFraction(ANDROID, getVisibleSheetHeight(ANDROID, 0.7))).toBeCloseTo(0.7);
  });

  it('sizes a short sheet to its content', () => {
    // Two detents a hair apart, which rest at the content's height.
    const [iphone, iphoneSecond] = getSheetDetents(300, IPHONE) as number[];
    expect(getVisibleSheetHeight(IPHONE, iphone)).toBeGreaterThanOrEqual(300);
    expect(getVisibleSheetHeight(IPHONE, iphone)).toBeLessThan(301);
    expect(iphoneSecond - iphone).toBeCloseTo(SHORT_SHEET_SECOND_DETENT, 3);
    const [android] = getSheetDetents(300, ANDROID) as number[];
    expect(getVisibleSheetHeight(ANDROID, android)).toBeGreaterThanOrEqual(300);
    expect(getVisibleSheetHeight(ANDROID, android)).toBeLessThan(301);
    // A little over half still rests at its own height, not at half.
    expect((getSheetDetents(0.55 * 780, IPHONE) as number[])[0]).toBeGreaterThan(0.54);
  });

  it('opens taller content at half, expandable to its own height', () => {
    const [medium, large] = getSheetDetents(600, IPHONE) as number[];
    expect(medium).toBe(0.5);
    expect(large).toBeCloseTo(600 / 780, 2);
    expect(getVisibleSheetHeight(IPHONE, large)).toBeGreaterThanOrEqual(600);

    const [androidMedium, androidLarge] = getSheetDetents(600, ANDROID) as number[];
    expect(androidMedium).toBe(0.5);
    expect(getVisibleSheetHeight(ANDROID, androidLarge)).toBeGreaterThanOrEqual(600);
    expect(getVisibleSheetHeight(ANDROID, androidLarge)).toBeLessThan(602);
  });

  it('expands content taller than the screen to full height, where it scrolls', () => {
    expect(getSheetDetents(2000, IPHONE)).toEqual([0.5, 1]);
    expect(getSheetDetents(2000, ANDROID)).toEqual([0.5, 1]);
    // Nearly full is full.
    expect(getSheetDetents(0.98 * 780, IPHONE)).toEqual([0.5, 1]);
  });

  it('opens at medium, expandable to large, before anything is measured', () => {
    expect(getSheetDetents(0, IPHONE)).toBe(DEFAULT_SHEET_DETENTS);
    expect(getSheetDetents(400, null)).toBe(DEFAULT_SHEET_DETENTS);
    expect(DEFAULT_SHEET_DETENTS).toEqual([0.5, 1]);
  });

  it('opens Share the App, Text size, the narrators and Other Sponsors at their whole height', () => {
    // Taller than half, yet one resting height, the content's.
    const [whole, second] = getSheetDetents(600, IPHONE, { full: true }) as number[];
    expect(getVisibleSheetHeight(IPHONE, whole)).toBeGreaterThanOrEqual(600);
    expect(second - whole).toBeCloseTo(SHORT_SHEET_SECOND_DETENT, 3);
    // Taller than the screen: full height, where it scrolls.
    expect(getSheetDetents(2000, ANDROID, { full: true })).toEqual([1]);
  });

  it('compares detents by value', () => {
    expect(sameSheetDetents([0.5, 0.8], [0.5, 0.8])).toBe(true);
    expect(sameSheetDetents([0.5, 0.8], [0.5, 1])).toBe(false);
    expect(sameSheetDetents([1], [0.5, 1])).toBe(false);
  });
});

describe('the current choice shows when a sheet opens (#867)', () => {
  it("doesn't scroll when it already shows", () => {
    expect(getRevealOffset({ top: 100, height: 120, viewport: 400, content: 900 })).toBe(0);
  });

  it('scrolls one below the fold to the middle', () => {
    // Español, the fourth card, below a 400-point view: its middle at 200.
    expect(getRevealOffset({ top: 600, height: 120, viewport: 400, content: 900 })).toBe(460);
  });

  it('never scrolls past the end', () => {
    expect(getRevealOffset({ top: 840, height: 60, viewport: 400, content: 900 })).toBe(500);
  });

  it('marks the current choice in every pick-one sheet', () => {
    // Language and Theme cards, the narrators, the sleep timer, and the
    // Bible's translation, book and chapter lists.
    expect(readFileSync('components/SettingChoices.tsx', 'utf8')).toContain('useRevealWhenSelected(selected)');
    expect(readFileSync('components/OfflineBibleAudio.tsx', 'utf8')).toContain('<RevealIfSelected key={option} selected={selected}>');
    const bible = readFileSync('app/(tabs)/bible/index.tsx', 'utf8');
    expect(bible).toContain('selected={option.value === sleepTimerSetting}');
    expect(bible).toContain('selectedIndex={selectionRows.findIndex(isCurrentSelection)}');
    // A list draws every row down to the current one, so iOS can scroll to it
    // in a book list with rows of two heights.
    expect(readFileSync('components/PopupScrollView.tsx', 'utf8')).toContain(
      'initialNumToRender={selectedIndex !== undefined && selectedIndex > 0 ? selectedIndex + 15 : undefined}',
    );
  });
});

type SheetNode = ReturnType<typeof getSheetHosts>[number];

describe('AppSheet (#867)', () => {
  const renderSheet = (onDismiss = jest.fn(), theme = customLightTheme) =>
    renderWithPreferences(
      createElement(AppSheet, {
        children: createElement(Text, null, '30 minutes'),
        closeLabel: 'Close',
        onDismiss,
        testID: 'test-sheet',
        title: 'Sleep timer',
        visible: true,
      }),
      { theme },
    );

  it.each([customLightTheme, customDarkTheme])(
    "is a native sheet with a grabber, the platform's corners, and its sheet colour (dark: $dark)",
    async (theme) => {
      const screen = await renderSheet(jest.fn(), theme);
      const [sheet] = getSheetHosts(screen);
      expect(sheet.props.isOpen).toBe(true);
      expect(sheet.props.prefersGrabberVisible).toBe(true);
      expect(sheet.props.preferredCornerRadius).toBe(-1);
      expect(sheet.props.nativeContainerBackgroundColor).toBe(theme.colors.sheetSurface);
      expect(screen.getByText('Sleep timer')).toBeTruthy();
      expect(screen.getByText('30 minutes')).toBeTruthy();
    },
  );

  it('closes with the X in its title row', async () => {
    const onDismiss = jest.fn();
    const screen = await renderSheet(onDismiss);
    await fireEvent.press(screen.getByRole('button', { name: 'Close' }));
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it.each(['auto', 'content', 'large'] as const)(
    "gives its content, at height %s on Android, no more room than shows, so what's taller scrolls",
    async (height) => {
      // Android lays a sheet's content out taller than what shows; at full
      // height it ran under the navigation bar, where Theme's Dark and
      // Contrast's dark Standard were cut off and couldn't be scrolled to.
      jest.replaceProperty(Platform, 'OS', 'android');
      const screen = await renderWithPreferences(
        createElement(AppSheet, {
          children: createElement(Text, null, '30 minutes'),
          closeLabel: 'Close',
          height,
          onDismiss: jest.fn(),
          testID: 'test-sheet',
          title: 'Theme',
          visible: true,
        }),
      );
      const { height: rootHeight } = StyleSheet.flatten(screen.getByTestId('test-sheet').props.style);
      expect(typeof rootHeight).toBe('number');
      // Never taller than the screen less the drag handle's row.
      expect(rootHeight).toBeLessThanOrEqual(Dimensions.get('screen').height - ANDROID_DRAG_HANDLE_HEIGHT);
      // Half height before it's measured, or full height.
      const frame = getAndroidSheetFrame(Dimensions.get('screen').height, { top: 0, bottom: 0 });
      expect(rootHeight).toBeLessThanOrEqual(frame.largeHeight);
    },
  );

  it("lets its content shrink to the sheet on iOS, whose first layout has no height (#876)", async () => {
    // That layout makes every `flex: 1` view as tall as its content, and Yoga
    // keeps that as its flex basis once the sheet has its size. Only
    // flexShrink, 0 unless set, brings it back to the sheet's height, so every
    // view that grows, from the sheet down to its content, needs it.
    jest.replaceProperty(Platform, 'OS', 'ios');
    const screen = await renderSheet();
    const growing: Record<string, unknown>[] = [];
    const findContent = (node: SheetNode, ancestors: SheetNode[]): boolean => {
      const children = (node.children ?? []).filter((child): child is SheetNode => typeof child !== 'string');
      if (node.type === 'Text' && node.children?.includes('30 minutes')) {
        growing.push(
          ...ancestors
            .map(({ props }) => StyleSheet.flatten(props.style as ViewStyle) ?? {})
            .filter(({ flex, flexGrow }) => Number(flex ?? flexGrow ?? 0) > 0),
        );
        return true;
      }
      return children.some((child) => findContent(child, [...ancestors, child]));
    };
    expect(findContent(getSheetHosts(screen)[0], [])).toBe(true);
    // The sheet's frame, its column, and the body under its title.
    expect(growing.length).toBeGreaterThanOrEqual(3);
    for (const style of growing) expect(style).toMatchObject({ flexShrink: 1 });
  });

  it('is a centred popup on the web, which has no native sheets', async () => {
    jest.replaceProperty(Platform, 'OS', 'web');
    const screen = await renderSheet();
    expect(getSheetHosts(screen)).toHaveLength(0);
    expect(screen.getByText('Sleep timer')).toBeTruthy();
    expect(screen.getByTestId('test-sheet')).toBeTruthy();
  });

  // A sheet the X closes, which says when it has finished closing.
  function ClosingSheet({ onClosed }: Readonly<{ onClosed: () => void }>) {
    const [visible, setVisible] = useState(true);
    return createElement(AppSheet, {
      children: createElement(Text, null, 'Finding this week’s lesson…'),
      closeLabel: 'Close',
      onClosed,
      onDismiss: () => setVisible(false),
      testID: 'test-sheet',
      title: 'Junior (ages 10–12)',
      visible,
    });
  }

  describe('says once that it has finished closing, for what opens next (#867)', () => {
    beforeEach(() => jest.useFakeTimers());
    afterEach(() => jest.useRealTimers());

    it('when the native sheet says it has gone', async () => {
      const onClosed = jest.fn();
      const screen = await renderWithPreferences(createElement(ClosingSheet, { onClosed }));
      await fireEvent.press(screen.getByRole('button', { name: 'Close' }));
      const [sheet] = getSheetHosts(screen);
      expect(sheet.props.isOpen).toBe(false);
      expect(onClosed).not.toHaveBeenCalled();

      await act(async () => (sheet.props.onDidDisappear as () => void)());
      expect(onClosed).toHaveBeenCalledTimes(1);
      expect(getSheetHosts(screen)).toHaveLength(0);
      await act(() => jest.advanceTimersByTimeAsync(2000));
      expect(onClosed).toHaveBeenCalledTimes(1);
    });

    it("after a fallback when it never does", async () => {
      const onClosed = jest.fn();
      const screen = await renderWithPreferences(createElement(ClosingSheet, { onClosed }));
      await act(async () => (getSheetHosts(screen)[0].props.onDidAppear as () => void)());
      await fireEvent.press(screen.getByRole('button', { name: 'Close' }));
      await act(() => jest.advanceTimersByTimeAsync(500));
      expect(onClosed).not.toHaveBeenCalled();
      await act(() => jest.advanceTimersByTimeAsync(1500));
      expect(onClosed).toHaveBeenCalledTimes(1);
      expect(getSheetHosts(screen)).toHaveLength(0);
    });

    it('however long it takes to go, when closed while still opening', async () => {
      const onClosed = jest.fn();
      const screen = await renderWithPreferences(createElement(ClosingSheet, { onClosed }));
      // iOS finishes opening it, and only then closes it.
      await fireEvent.press(screen.getByRole('button', { name: 'Close' }));
      const [sheet] = getSheetHosts(screen);
      await act(() => jest.advanceTimersByTimeAsync(2000));
      expect(onClosed).not.toHaveBeenCalled();
      expect(getSheetHosts(screen)).toHaveLength(1);

      await act(async () => (sheet.props.onDidDisappear as () => void)());
      expect(onClosed).toHaveBeenCalledTimes(1);
      await act(() => jest.advanceTimersByTimeAsync(STILL_OPENING_FALLBACK_MS));
      expect(onClosed).toHaveBeenCalledTimes(1);
    });

    it('at once, when closed before it ever opened', async () => {
      const onClosed = jest.fn();
      let show: (visible: boolean) => void = () => {};
      function Reopened() {
        const [visible, setVisible] = useState(true);
        show = setVisible;
        return createElement(AppSheet, {
          children: createElement(Text, null, 'Finding this week’s lesson…'),
          closeLabel: 'Close',
          onClosed,
          onDismiss: () => setVisible(false),
          testID: 'test-sheet',
          title: 'Junior (ages 10–12)',
          visible,
        });
      }
      const screen = await renderWithPreferences(createElement(Reopened));
      await act(async () => show(false));
      await act(async () => (getSheetHosts(screen)[0].props.onDidDisappear as () => void)());
      expect(onClosed).toHaveBeenCalledTimes(1);

      // Asked for again too soon after closing (#905), it waits, and is closed.
      await act(async () => show(true));
      expect(getSheetHosts(screen)).toHaveLength(0);
      await act(async () => show(false));
      expect(onClosed).toHaveBeenCalledTimes(2);
    });

    it('on the web, once hidden', async () => {
      jest.replaceProperty(Platform, 'OS', 'web');
      const onClosed = jest.fn();
      const screen = await renderWithPreferences(createElement(ClosingSheet, { onClosed }));
      expect(onClosed).not.toHaveBeenCalled();
      await fireEvent.press(screen.getByRole('button', { name: 'Close' }));
      expect(onClosed).toHaveBeenCalledTimes(1);
    });
  });
});

describe('a sheet the phone closes opens again (#888)', () => {
  // The phone closes a sheet itself for Back, a swipe down or a tap on the
  // dim, and shows it again only once isOpen has gone from false to true. Its
  // content mounts once for each native sheet.
  const renderLists = async () => {
    const mounted = jest.fn();
    let openBooks = () => {};
    function Content() {
      useEffect(() => mounted(), []);
      return createElement(Text, null, 'Genesis');
    }
    // As on the Bible page, where several lists take turns in one sheet.
    function Lists() {
      const [list, setList] = useState<'chapter' | 'book' | null>('chapter');
      openBooks = () => setList('book');
      return createElement(AppSheet, {
        children: createElement(Content),
        closeLabel: 'Close',
        onDismiss: () => setList(null),
        testID: 'test-sheet',
        title: list === 'book' ? 'Book' : 'Chapter',
        visible: list !== null,
      });
    }
    const screen = await renderWithPreferences(createElement(Lists));
    await act(async () => (getSheetHosts(screen)[0].props.onDidAppear as () => void)());
    const closeByPhone = () => (getSheetHosts(screen)[0].props.onNativeDismiss as () => void)();
    return { closeByPhone, mounted, openBooks: () => openBooks(), screen };
  };

  it('in a new native sheet, when the next tap comes before React draws it closed', async () => {
    const { closeByPhone, mounted, openBooks, screen } = await renderLists();
    expect(mounted).toHaveBeenCalledTimes(1);
    // JavaScript was busy, so React handles both together, and isOpen stays true.
    await act(async () => {
      closeByPhone();
      openBooks();
    });
    expect(getSheetHosts(screen)).toHaveLength(1);
    expect(getSheetHosts(screen)[0].props.isOpen).toBe(true);
    expect(screen.getByText('Book')).toBeTruthy();
    expect(mounted).toHaveBeenCalledTimes(2);

    // And again, as often as it happens.
    await act(async () => {
      closeByPhone();
      openBooks();
    });
    expect(getSheetHosts(screen)[0].props.isOpen).toBe(true);
    expect(mounted).toHaveBeenCalledTimes(3);
  });

  it('otherwise once the last one has gone, as isOpen goes from false to true (#905)', async () => {
    jest.useFakeTimers();
    const { closeByPhone, mounted, openBooks, screen } = await renderLists();
    await act(async () => closeByPhone());
    expect(getSheetHosts(screen)[0].props.isOpen).toBe(false);
    await act(async () => openBooks());
    expect(getSheetHosts(screen)[0].props.isOpen).toBe(false);
    // The phone never said it had gone, so just after the fallback, in a new one.
    await act(() => jest.advanceTimersByTimeAsync(SHEET_REOPEN_GAP_MS));
    await act(() => jest.advanceTimersByTimeAsync(1));
    expect(getSheetHosts(screen)[0].props.isOpen).toBe(true);
    expect(mounted).toHaveBeenCalledTimes(2);
    jest.useRealTimers();
  });
});

describe('a sheet opens again only a second after it closed (#905)', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  // As on the Bible page: Reader languages closes, and Chapter opens soon after.
  const renderMenus = async () => {
    let show = (_menu: 'languages' | 'chapter' | null) => {};
    function Menus() {
      const [menu, setMenu] = useState<'languages' | 'chapter' | null>('languages');
      show = setMenu;
      return createElement(AppSheet, {
        children: createElement(Text, null, menu),
        closeLabel: 'Close',
        onDismiss: () => setMenu(null),
        testID: 'test-sheet',
        title: menu === 'chapter' ? 'Chapter' : 'Reader languages',
        visible: menu !== null,
      });
    }
    const screen = await renderWithPreferences(createElement(Menus));
    const isOpen = () => getSheetHosts(screen)[0]?.props.isOpen === true;
    const closeByPhone = async () => {
      await act(async () => (getSheetHosts(screen)[0].props.onNativeDismiss as () => void)());
      await act(async () => (getSheetHosts(screen)[0].props.onDidDisappear as () => void)());
    };
    const open = (menu: 'chapter' | null) => act(async () => show(menu));
    const wait = (ms: number) => act(() => jest.advanceTimersByTimeAsync(ms));
    return { closeByPhone, isOpen, open, screen, wait };
  };

  it.each(['android', 'ios'] as const)('waits out the rest of that second, then opens, on %s', async (os) => {
    jest.replaceProperty(Platform, 'OS', os);
    const { closeByPhone, isOpen, open, screen, wait } = await renderMenus();
    expect(isOpen()).toBe(true);
    await closeByPhone();
    await wait(300);
    await open('chapter');
    expect(isOpen()).toBe(false);
    await wait(699);
    expect(isOpen()).toBe(false);
    await wait(1);
    expect(isOpen()).toBe(true);
    expect(screen.getByText('chapter')).toBeTruthy();
  });

  it('opens at once a second or more after it closed', async () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    const { closeByPhone, isOpen, open, wait } = await renderMenus();
    await closeByPhone();
    await wait(SHEET_REOPEN_GAP_MS);
    await open('chapter');
    expect(isOpen()).toBe(true);
  });

  it('stays closed if it is closed again while it waits', async () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    const { closeByPhone, isOpen, open, wait } = await renderMenus();
    await closeByPhone();
    await open('chapter');
    await open(null);
    await wait(2000);
    expect(isOpen()).toBe(false);
  });

  it('opens at once the first time', async () => {
    const { isOpen } = await renderMenus();
    expect(isOpen()).toBe(true);
  });
});

describe('which popups are sheets (#867)', () => {
  const sources = (() => {
    const files: string[] = [];
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        const path = join(dir, name);
        if (statSync(path).isDirectory()) walk(path);
        else if (/\.tsx?$/.test(path)) files.push(path);
      }
    };
    ['app', 'components', 'features', 'hooks', 'services'].forEach(walk);
    return files.map((file) => [file, readFileSync(file, 'utf8')] as const);
  })();

  it("only AppSheet uses react-native-screens' experimental API, so it's swapped in one place", () => {
    const users = sources.filter(([, source]) => source.includes('react-native-screens/experimental'));
    expect(users.map(([file]) => file)).toEqual(['components/AppSheet.tsx']);
  });

  it('shows settings, pickers and details as sheets', () => {
    const sheets = sources.filter(([, source]) => /<AppSheet\b/.test(source)).map(([file]) => file);
    expect(sheets.sort()).toEqual(
      [
        'app/(tabs)/bible/index.tsx',
        'app/(tabs)/explore/sabbath-encouragement.tsx',
        'components/BulletinHymnSheet.tsx',
        'components/ChildrenLessonDialog.tsx',
        'components/ContrastDialog.tsx',
        'components/DafSponsorsDialog.tsx',
        'components/LanguageDialog.tsx',
        'components/OfflineBibleAudio.tsx',
        'components/ShareAppDialog.tsx',
        'components/TextSizeDialog.tsx',
        'components/ThemeDialog.tsx',
      ].sort(),
    );
  });

  it('keeps centred dialogs for questions and alerts, and full screens on purpose', () => {
    const popups = sources
      .filter(([, source]) => /<(Dialog|Modal)\b/.test(source))
      .map(([file]) => file)
      .sort();
    expect(popups).toEqual(
      [
        // The web's popups in place of sheets.
        'components/AppSheet.tsx',
        // showAppAlert's questions and notices.
        'components/AppAlert.tsx',
        // The Bible's question about interrupted audio, and saved verses,
        // which fill the screen (#750).
        'app/(tabs)/bible/index.tsx',
        // "No connection" (#801): an alert.
        'components/BibleAudioOfflinePopup.tsx',
        // The web's install question.
        'components/InstallPrompt.tsx',
        // First-launch setup and the contrast question after an update (#708).
        'components/SetupScreen.tsx',
      ].sort(),
    );
  });
});
