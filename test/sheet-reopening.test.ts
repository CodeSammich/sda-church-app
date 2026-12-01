import { AppSheet, type AppSheetHeight } from '@/components/AppSheet';
import { PopupFlatList } from '@/components/PopupScrollView';
import { SheetContext, type SheetContextValue } from '@/components/SheetContext';
import { act, fireEvent } from '@testing-library/react-native';
import { createElement, useContext, useState } from 'react';
import { Dimensions, FlatList, Platform, StyleSheet, Text } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import { renderWithPreferences } from './helpers/render-preferences';

// Opening a sheet again soon after it closed (#888). On Android each opening
// gets a native sheet of its own. One that was used again could rest in the
// wrong place: a one-chapter book's Chapter, after Reader languages, or after
// the book list at full height, opened half way up the screen.
//
// The native sheets here follow react-native-screens' Android code for when
// one shows, closes and says so (FormSheetPresentationManager). They don't
// follow where Material puts it, which only a phone shows.
type NativeSheet = {
  id: number;
  props: any;
  mounted: boolean;
  isOpen: boolean;
  // What it was last asked to do, by React or by the phone closing it.
  wanted: boolean;
  state: 'shown' | 'closing' | 'gone';
  timer?: ReturnType<typeof setTimeout>;
  // Each update it got while open: its detents, and its style.
  sent: number[][];
  styles: any[];
};
const mockSheets: NativeSheet[] = [];
const mockScreen = { most: 0 };
const mockAnimation = 250;
function mockCount() {
  const now = mockSheets.filter(({ mounted, state }) => mounted && state !== 'gone').length;
  mockScreen.most = Math.max(mockScreen.most, now);
}
function mockResolve(sheet: NativeSheet) {
  if (sheet.wanted && sheet.state === 'gone') {
    sheet.state = 'shown';
  } else if (!sheet.wanted && sheet.state === 'shown') {
    sheet.state = 'closing';
    sheet.timer = setTimeout(() => mockGone(sheet), mockAnimation);
  }
  mockCount();
}
function mockGone(sheet: NativeSheet) {
  sheet.state = 'gone';
  sheet.props.onDidDisappear();
  mockResolve(sheet);
}
jest.mock('react-native-screens/experimental', () => {
  const { useLayoutEffect, useState: useMockState } = jest.requireActual('react');
  return {
    FormSheet: (props: any) => {
      const [sheet] = useMockState((): NativeSheet => {
        const made: NativeSheet = {
          id: mockSheets.length + 1,
          props,
          mounted: true,
          isOpen: false,
          wanted: false,
          state: 'gone',
          sent: [],
          styles: [],
        };
        mockSheets.push(made);
        return made;
      });
      useLayoutEffect(() => {
        sheet.props = props;
        if (props.isOpen) {
          sheet.sent.push([...props.detents]);
          sheet.styles.push(props.style);
        }
        if (props.isOpen === sheet.isOpen) return;
        sheet.isOpen = props.isOpen;
        sheet.wanted = props.isOpen;
        mockResolve(sheet);
      });
      useLayoutEffect(
        () => () => {
          sheet.mounted = false;
          if (sheet.state !== 'closing') return;
          // Removed while it's still closing: its animation is cancelled,
          // which ends it, so it says again that it has gone.
          clearTimeout(sheet.timer);
          sheet.state = 'gone';
          queueMicrotask(() => sheet.props.onDidDisappear());
        },
        [],
      );
      return props.children;
    },
  };
});

// How a sheet closes. Back and a drag say it was closed and has gone at once;
// a tap on the dim says it was closed, then has gone once it has slid away.
const CLOSES = ['Back', 'a drag', 'the dim', 'the X'] as const;
type Close = (typeof CLOSES)[number];

// The Pixel 9a's screen and insets, and what each list is like. A content
// height of 156 is a one-chapter book's.
const PIXEL = { width: 1080 / 2.625, height: 2424 / 2.625, scale: 2.625, fontScale: 1 };
const INSETS = { top: 141 / 2.625, bottom: 63 / 2.625, left: 0, right: 0 };
const LISTS: Record<string, { height: AppSheetHeight; content: number; detents: number[] }> = {
  languages: { height: 'large', content: 700, detents: [1] },
  book: { height: 'auto', content: 4000, detents: [0.5, 0.942] },
  chapter: { height: 'auto', content: 156, detents: [0.247, 0.249] },
};

let sheetNumber = 0;
const before = { window: Dimensions.get('window'), screen: Dimensions.get('screen') };
const turnTo = (size: typeof PIXEL) => act(async () => Dimensions.set({ window: size, screen: size }));
const wait = (ms: number) => act(() => jest.advanceTimersByTimeAsync(ms));

async function setUp(os: 'android' | 'ios' = 'android', { selectedIndex }: { selectedIndex?: number } = {}) {
  jest.replaceProperty(Platform, 'OS', os);
  await turnTo(PIXEL);
  mockSheets.length = 0;
  mockScreen.most = 0;
  // Its own name, so it has no saved size: as after a fresh start.
  sheetNumber += 1;
  const testID = `sheet-${sheetNumber}`;
  const onClosed = jest.fn();
  const onDismiss = jest.fn();
  const contexts: SheetContextValue[] = [];
  let setList: (list: string | null) => void = () => {};

  // One list with no key takes turns, as on the Bible page.
  function Rows({ list }: { list: string }) {
    contexts.push(useContext(SheetContext));
    return createElement(PopupFlatList<string>, {
      // Its name first, then enough rows to scroll to the current one.
      data: [list, ...Array.from({ length: selectedIndex === undefined ? 0 : 39 }, (_, row) => `${list}${row}`)],
      keyExtractor: (item) => item,
      selectedIndex,
      renderItem: ({ item }) => createElement(Text, null, item),
      testID: 'rows',
    });
  }
  function Lists() {
    const [list, set] = useState<string | null>(null);
    const [last, setLast] = useState('chapter');
    setList = (next) => {
      set(next);
      if (next) setLast(next);
    };
    return createElement(
      SafeAreaInsetsContext.Provider,
      { value: INSETS },
      createElement(AppSheet, {
        children: createElement(Rows, { list: last }),
        closeLabel: 'Close',
        height: LISTS[last].height,
        onClosed,
        onDismiss: () => {
          onDismiss();
          set(null);
        },
        testID,
        title: last,
        visible: list !== null,
      }),
    );
  }
  const screen = await renderWithPreferences(createElement(Lists));
  const shown = () => mockSheets.filter(({ mounted, state }) => mounted && state === 'shown');
  const newest = () => mockSheets[mockSheets.length - 1];

  const parts = () => {
    const hosts = (node: any) => node.children.filter((child: any) => typeof child !== 'string');
    const root: any = screen.getByTestId(testID);
    const body = hosts(root).find((child: any) => child.props.onLayout);
    return { root, body, inner: hosts(body)[0], rows: screen.getByTestId('rows') as any };
  };
  const layout = (height: number) => ({ nativeEvent: { layout: { height, width: 411 } } });
  // Its parts' sizes, which come once it's open.
  const layOut = async (list: string) => {
    const { root, body, inner, rows } = parts();
    await fireEvent(root, 'layout', layout(400));
    await fireEvent(body, 'layout', layout(310));
    await fireEvent(inner, 'layout', layout(60));
    await fireEvent(rows, 'layout', layout(60));
    await fireEvent(rows, 'contentSizeChange', 411, LISTS[list].content - 90);
    await wait(200);
  };
  const tap = (list: string) => act(async () => setList(list));
  const show = async (list: string, { expanded = false } = {}) => {
    await tap(list);
    await layOut(list);
    if (expanded) await act(async () => newest().props.onDetentChanged({ nativeEvent: { index: 1 } }));
    await wait(300);
  };
  // The start of a close, not in an act, so a tap can come in the same update.
  const startClose = (how: Close) => {
    const sheet = newest();
    if (how === 'the X') {
      onDismiss();
      setList(null);
      return;
    }
    sheet.wanted = false;
    if (how === 'the dim') {
      mockResolve(sheet);
      sheet.props.onNativeDismiss();
    } else {
      sheet.state = 'gone';
      sheet.props.onNativeDismiss();
      sheet.props.onDidDisappear();
    }
  };
  const close = (how: Close) => act(async () => startClose(how));
  // Back, and long enough that its content has been removed.
  const openBefore = async (list: string) => {
    await show(list);
    await close('Back');
    await wait(3000);
  };
  return {
    close,
    contentHeight: () => StyleSheet.flatten(parts().root.props.style).height as number,
    contexts,
    layOut,
    newest,
    onClosed,
    onDismiss,
    openBefore,
    parts,
    screen,
    setList: (list: string | null) => setList(list),
    show,
    shown,
    startClose,
    tap,
  };
}
type App = Awaited<ReturnType<typeof setUp>>;

// The one sheet on screen is the newest, open and with its list: no dead
// menu, nothing closed by itself, and never two at once.
const expectOpen = (app: App, list: string) => {
  expect(app.shown()).toEqual([app.newest()]);
  expect(app.newest().props.isOpen).toBe(true);
  expect(app.screen.getAllByText(list).length).toBeGreaterThan(0);
  expect(mockScreen.most).toBe(1);
};

beforeEach(() => jest.useFakeTimers());
afterEach(async () => {
  await act(async () => Dimensions.set(before));
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe('each Android opening gets a native sheet of its own (#888)', () => {
  const PAIRS = [
    ['Reader languages', 'languages', false],
    ['the book list, expanded,', 'book', true],
  ] as const;
  const SAVED = [false, true];
  const GAPS = [0, 100, 400, 1000, 2500];
  const cases = PAIRS.flatMap(([name, first, expanded]) =>
    SAVED.flatMap((saved) => GAPS.map((gap) => ({ name, first, expanded, saved, gap }))),
  );

  it.each(cases)(
    'Chapter after $name $gap ms after Back (its size saved: $saved)',
    async ({ first, expanded, saved, gap }) => {
      const app = await setUp();
      if (saved) await app.openBefore('chapter');
      await app.show(first, { expanded });
      const old = app.newest();
      await app.close('Back');
      if (gap) await wait(gap);
      const made = mockSheets.length;
      await app.tap('chapter');

      expect(mockSheets).toHaveLength(made + 1);
      expect(app.newest()).not.toBe(old);
      expect(old.mounted).toBe(false);
      // It's open from its first update, at the width it should have (the
      // whole window's), and measured as usual.
      expect(app.newest().sent.length).toBeGreaterThan(0);
      for (const style of app.newest().styles) expect(StyleSheet.flatten(style).width).toBe(PIXEL.width);
      await app.layOut('chapter');
      expect(app.newest().sent.at(-1)).toEqual(LISTS.chapter.detents);
      expectOpen(app, 'chapter');
    },
  );

  it.each(CLOSES.flatMap((how) => [0, 100, 249, 400].map((gap) => ({ how, gap }))))(
    "never the one that's still closing: $how, $gap ms",
    async ({ how, gap }) => {
      const app = await setUp();
      await app.show('languages');
      const old = app.newest();
      await app.close(how);
      if (gap) await wait(gap);
      await app.tap('chapter');
      expect(app.newest()).not.toBe(old);
      expect(old.mounted).toBe(false);
      await wait(3000);
      expectOpen(app, 'chapter');
    },
  );

  it.each([
    ['full height, then half', 'languages', 'book', [0.5, 1]],
    ['half, then full height', 'book', 'languages', [1]],
    ['short, then tall', 'chapter', 'book', [0.247, 0.249]],
    ['tall, then short', 'book', 'chapter', [0.5, 0.942]],
    ['the same one twice', 'chapter', 'chapter', [0.247, 0.249]],
  ])('%s: the size it starts at in its first update, then its own', async (_name, first, second, starts) => {
    const app = await setUp();
    await app.show(first);
    await app.close('Back');
    await wait(400);
    await app.tap(second);
    const opened = app.newest();
    // Its first update has no other sheet's: [1] for full height, or the size
    // last saved, which the Bible's lists share, or the usual [0.5, 1].
    opened.sent.forEach((detents) => expect(detents).toEqual(starts));
    await app.layOut(second);
    expect(opened.sent.at(-1)).toEqual(LISTS[second].detents);
    expect(mockSheets).toHaveLength(2);
    expectOpen(app, second);
  });

  it("its list shows the current choice, even if the member scrolled the last one's", async () => {
    const scrollToIndex = jest.spyOn(FlatList.prototype, 'scrollToIndex').mockImplementation(() => undefined);
    const app = await setUp('android', { selectedIndex: 22 });
    await app.show('book');
    expect(scrollToIndex).toHaveBeenCalledTimes(1);
    await fireEvent(app.parts().rows, 'scrollBeginDrag', { nativeEvent: {} });
    await app.close('Back');
    await wait(400);

    await app.show('chapter');
    expect(scrollToIndex).toHaveBeenCalledTimes(2);
    expect(scrollToIndex).toHaveBeenLastCalledWith({ animated: false, index: 22, viewPosition: 0.5 });

    // But never once the member scrolls this one.
    await fireEvent(app.parts().rows, 'scrollBeginDrag', { nativeEvent: {} });
    await fireEvent(app.parts().rows, 'layout', { nativeEvent: { layout: { height: 90, width: 300 } } });
    await wait(400);
    expect(scrollToIndex).toHaveBeenCalledTimes(2);
  });

  it("doesn't make another as the sheet is measured, expanded or changes size", async () => {
    const app = await setUp();
    await app.show('book', { expanded: true });
    const tall = app.contentHeight();
    await turnTo({ ...PIXEL, width: PIXEL.height, height: PIXEL.width });
    await wait(500);
    await turnTo(PIXEL);
    await wait(500);
    expect(mockSheets).toHaveLength(1);
    expect(app.contentHeight()).toBe(tall);
    expectOpen(app, 'book');
  });

  it('and after the screen turns while one closes', async () => {
    const app = await setUp();
    await app.show('languages');
    await app.close('Back');
    await turnTo({ ...PIXEL, width: PIXEL.height, height: PIXEL.width });
    await wait(400);
    await app.tap('book');
    await wait(500);
    expect(mockSheets).toHaveLength(2);
    expectOpen(app, 'book');
  });
});

describe("a replaced sheet's late events don't reach the new one (#888)", () => {
  it.each(
    CLOSES.flatMap((how) => [
      { how, when: 'in the same update', gap: null },
      { how, when: 'before it has gone', gap: 100 },
      { how, when: 'after 400 ms', gap: 400 },
    ]),
  )('$how, then opened $when', async ({ how, gap }) => {
    const app = await setUp();
    await app.show('languages');
    const old = app.newest();
    const late = { ...old.props };
    const { root, body, inner, rows } = app.parts();
    const oldLayouts = [root, body, inner, rows].map((part) => part.props.onLayout);
    const oldContentSize = rows.props.onContentSizeChange;
    const oldReport = app.contexts.at(-1)?.reportScroll;

    if (gap === null) {
      await act(async () => {
        app.startClose(how);
        app.setList('chapter');
      });
    } else {
      await app.close(how);
      await wait(gap);
      Object.assign(late, { closing: { ...old.props } });
      await app.tap('chapter');
    }
    // With the X, React draws the two together: it never closes at all.
    const replaced = !(how === 'the X' && gap === null);
    expect(app.newest() !== old).toBe(replaced);
    await app.layOut('chapter');
    expectOpen(app, 'chapter');
    if (!replaced) return;

    const opened = app.newest();
    const height = app.contentHeight();
    const sent = opened.sent.length;
    const dismissed = app.onDismiss.mock.calls.length;
    // The dim's and the X's had already gone, 250 ms on, and said so: once.
    const closed = gap === 400 && (how === 'the dim' || how === 'the X') ? 1 : 0;
    expect(app.onClosed).toHaveBeenCalledTimes(closed);
    // What the old one was sent last, while open and while closing.
    for (const props of [late, (late as any).closing ?? old.props, old.props]) {
      await act(async () => {
        oldLayouts.forEach((onLayout) => onLayout?.({ nativeEvent: { layout: { height: 900, width: 300 } } }));
        oldContentSize?.(300, 5000);
        oldReport?.(500, 5000);
        props.onDetentChanged({ nativeEvent: { index: 1 } });
        props.onNativeDismiss();
        props.onDidDisappear();
      });
      await wait(200);
    }
    await wait(3000);

    expect(app.onDismiss).toHaveBeenCalledTimes(dismissed);
    expect(app.onClosed).toHaveBeenCalledTimes(closed);
    expect(app.newest()).toBe(opened);
    expect(app.contentHeight()).toBe(height);
    expect(opened.sent.slice(sent).every((detents) => String(detents) === String(LISTS.chapter.detents))).toBe(true);
    expectOpen(app, 'chapter');

    // Its own events still work.
    await act(async () => opened.props.onDetentChanged({ nativeEvent: { index: 1 } }));
    expect(app.contentHeight()).toBeGreaterThan(height);
    await app.close('Back');
    expect(app.newest().props.isOpen).toBe(false);
  });

  it('AppSheet listens for no other native events', async () => {
    const app = await setUp();
    await app.show('chapter');
    const listens = Object.keys(app.newest().props).filter((name) => /^on[A-Z]/.test(name));
    expect(listens.sort()).toEqual(['onDetentChanged', 'onDidDisappear', 'onNativeDismiss']);
  });
});

describe('a quick tap opens the next sheet once (#888)', () => {
  // The content is removed 1000 ms after Back or a drag, and as soon as it has
  // gone after the dim or the X, 250 ms on.
  it.each(
    CLOSES.flatMap((how) =>
      ['same update', 0, 1, 249, 250, 251, 999, 1000, 1001].map((gap) => ({ how, gap: gap as number | 'same update' })),
    ),
  )('$how, then a tap: $gap', async ({ how, gap }) => {
    const app = await setUp();
    await app.show('languages');
    const made = mockSheets.length;
    if (gap === 'same update') {
      await act(async () => {
        app.startClose(how);
        app.setList('book');
      });
    } else {
      await app.close(how);
      if (gap) await wait(gap);
      await app.tap('book');
    }
    // The second tap of a double tap.
    await app.tap('book');
    await wait(3000);
    expect(mockSheets.length - made).toBe(how === 'the X' && gap === 'same update' ? 0 : 1);
    expect(app.onClosed.mock.calls.length).toBeLessThanOrEqual(1);
    expectOpen(app, 'book');
  });

  it.each(CLOSES)('%s, 30 times over, at every stage', async (how) => {
    const app = await setUp();
    await app.show('languages');
    for (let round = 0; round < 30; round += 1) {
      await app.close(how);
      await wait([0, 1, 100, 249, 250, 251, 400, 999, 1000, 1001][round % 10]);
      await app.tap(round % 2 ? 'languages' : 'chapter');
      expectOpen(app, round % 2 ? 'languages' : 'chapter');
      // Long enough for what the last one left behind.
      await wait(round % 3 ? 60 : 1500);
      expectOpen(app, round % 2 ? 'languages' : 'chapter');
    }
  });
});

describe('closing is as it was (#888)', () => {
  it.each([
    ['Back', 1000],
    ['a drag', 1000],
    ['the dim', 250],
    ['the X', 250],
  ] as const)('after %s, onClosed comes once, after %i ms', async (how, ms) => {
    const app = await setUp();
    await app.show('chapter');
    await app.close(how);
    await wait(ms - 1);
    expect(app.onClosed).not.toHaveBeenCalled();
    // The whole closing animation shows: the sheet isn't removed before it ends.
    expect(app.newest().mounted).toBe(true);
    await wait(1);
    expect(app.onClosed).toHaveBeenCalledTimes(1);
    expect(app.newest().mounted).toBe(false);
    await wait(3000);
    expect(app.onClosed).toHaveBeenCalledTimes(1);
  });

  it.each(CLOSES)('after %s, one opened again first says so only when it closes in turn', async (how) => {
    const app = await setUp();
    await app.show('languages');
    await app.close(how);
    await wait(100);
    await app.tap('chapter');
    await wait(3000);
    expect(app.onClosed).not.toHaveBeenCalled();
    await app.close(how);
    await wait(3000);
    expect(app.onClosed).toHaveBeenCalledTimes(1);
    expect(app.shown()).toEqual([]);
  });

  it.each(CLOSES)('leaving the screen while it closes, with %s, does nothing more', async (how) => {
    const errors = jest.spyOn(console, 'error').mockImplementation(() => {});
    const app = await setUp();
    await app.show('languages');
    const old = app.newest();
    await app.close(how);
    await wait(100);
    await app.screen.unmount();
    await act(async () => {
      old.props.onDetentChanged({ nativeEvent: { index: 1 } });
      old.props.onDidDisappear();
    });
    await wait(3000);
    expect(mockSheets.filter(({ mounted }) => mounted)).toEqual([]);
    expect(app.onClosed.mock.calls.length).toBeLessThanOrEqual(1);
    expect(errors).not.toHaveBeenCalled();
  });

  it("two sheets, such as the audio's and the Bible's, take turns", async () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    mockSheets.length = 0;
    mockScreen.most = 0;
    let setOpen: (name: string | null) => void = () => {};
    const sheet = (name: string, open: string | null) =>
      createElement(AppSheet, {
        children: createElement(Text, null, `${name} rows`),
        closeLabel: 'Close',
        key: name,
        onDismiss: () => setOpen(null),
        testID: `turns-${name}`,
        title: name,
        visible: open === name,
      });
    function Page() {
      const [open, set] = useState<string | null>(null);
      setOpen = set;
      return ['audio', 'bible'].map((name) => sheet(name, open));
    }
    const screen = await renderWithPreferences(createElement(Page));
    for (const name of ['audio', 'bible', 'audio', 'bible', 'bible']) {
      await act(async () => setOpen(name));
      await wait(100);
      const shown = mockSheets.filter(({ mounted, state }) => mounted && state === 'shown');
      expect(shown).toHaveLength(1);
      expect(shown[0].id).toBe(mockSheets.length);
      expect(screen.getByText(`${name} rows`)).toBeTruthy();
      await act(async () => {
        shown[0].wanted = false;
        shown[0].state = 'gone';
        shown[0].props.onNativeDismiss();
        shown[0].props.onDidDisappear();
      });
      await wait(100);
    }
    expect(mockSheets).toHaveLength(5);
    expect(mockScreen.most).toBe(1);
  });
});

describe('iOS keeps its native sheet (#888)', () => {
  it.each([
    ['opened again', 400, 1],
    ['closed and opened in the same update', null, 2],
  ])('%s', async (_name, gap, sheets) => {
    const app = await setUp('ios');
    await app.show('languages');
    if (gap === null) {
      await act(async () => {
        app.startClose('Back');
        app.setList('chapter');
      });
    } else {
      await app.close('Back');
      await wait(gap);
      await app.tap('chapter');
    }
    await wait(3000);
    expect(mockSheets).toHaveLength(sheets);
    expectOpen(app, 'chapter');
  });
});
