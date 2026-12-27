import { AppSheet, type AppSheetHeight, SHEET_REOPEN_GAP_MS } from '@/components/AppSheet';
import { act } from '@testing-library/react-native';
import { createElement, useState } from 'react';
import { Dimensions, Platform, StyleSheet, Text } from 'react-native';
import { renderWithPreferences } from './helpers/render-preferences';

// What each update React makes sends the native sheet. `sheet` numbers the
// native sheets, in the order they're made.
const mockSent: { sheet: number; isOpen: boolean; detents: number[] }[] = [];
type SheetEvents = Record<'onNativeDismiss' | 'onDidAppear' | 'onDidDisappear', () => void> & {
  onDetentChanged: (event: { nativeEvent: { index: number } }) => void;
};
const mockNative: { sheets: number; events: SheetEvents | null } = {
  sheets: 0,
  events: null,
};
jest.mock('react-native-screens/experimental', () => {
  const { useLayoutEffect, useState: useMockState } = jest.requireActual('react');
  return {
    FormSheet: (props: any) => {
      const [sheet] = useMockState(() => ++mockNative.sheets);
      mockNative.events = props;
      useLayoutEffect(() => {
        mockSent.push({ sheet, isOpen: props.isOpen, detents: [...props.detents] });
      });
      return props.children;
    },
  };
});

describe('a sheet that follows another opens at its own size', () => {
  // Reader languages is full height, and the book list opens at half. They
  // take turns in one sheet on the Bible page. Android sets where a sheet
  // rests only in the update that opens it. When that one still had Reader
  // languages' size, the book list's sheet opened at full height with its
  // content laid out for half, and stayed that way: the bottom half was blank.
  const LIST_HEIGHTS: Record<string, AppSheetHeight> = { languages: 'large', book: 'auto' };

  beforeEach(() => {
    jest.useFakeTimers();
    jest.replaceProperty(Platform, 'OS', 'android');
    mockNative.sheets = 0;
  });
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  const openAfter = async (
    first: string,
    second: string,
    // How long after Back, in ms, and whether timers have run meanwhile: when
    // JavaScript is busy, they run late. Or at once, in the same update.
    gap: number | 'at once',
    { timersRun = true } = {},
  ) => {
    let open: (list: string | null) => void = () => {};
    function Lists() {
      const [list, setList] = useState<string | null>(null);
      open = setList;
      return createElement(AppSheet, {
        children: createElement(Text, null, list),
        closeLabel: 'Close',
        height: list ? LIST_HEIGHTS[list] : 'auto',
        onDismiss: () => setList(null),
        testID: 'handover-sheet',
        title: list ?? '',
        visible: list !== null,
      });
    }
    await renderWithPreferences(createElement(Lists));
    await act(async () => open(first));
    await act(() => jest.advanceTimersByTimeAsync(500));
    await act(async () => mockNative.events?.onDidAppear());
    // Back: Android closes the sheet itself, then says so, and that it has gone.
    const back = () => {
      mockNative.events?.onNativeDismiss();
      mockNative.events?.onDidDisappear();
    };
    if (gap === 'at once') {
      mockSent.length = 0;
      await act(async () => {
        back();
        open(second);
      });
      const sent = mockSent.filter(({ sheet, isOpen }) => isOpen && sheet === mockNative.sheets);
      // Never waits: React drew no close, so it opens at the tap.
      return Object.assign(sent, { atTap: sent });
    }
    await act(async () => back());
    if (timersRun) await act(() => jest.advanceTimersByTimeAsync(gap));
    else jest.setSystemTime(Date.now() + gap);
    mockSent.length = 0;
    await act(async () => open(second));
    const atTap = mockSent.filter(({ isOpen }) => isOpen);
    // Whatever it waits for (#905), and the update that ends the wait.
    await act(() => jest.advanceTimersByTimeAsync(SHEET_REOPEN_GAP_MS));
    await act(() => jest.advanceTimersByTimeAsync(1));
    return Object.assign(mockSent.filter(({ isOpen }) => isOpen), { atTap });
  };

  it.each([
    ['the book list after Reader languages', 'languages', 'book', [0.5, 1]],
    ['Reader languages after the book list', 'book', 'languages', [1]],
  ])('%s soon after, once the first has gone, in a new native sheet (#905)', async (_name, first, second, detents) => {
    const opening = await openAfter(first, second, 400);
    // Not in the first one's native sheet, whose size and place could carry over.
    expect(opening.atTap).toEqual([]);
    expect(mockNative.sheets).toBe(2);
    expect(opening.length).toBeGreaterThan(0);
    opening.forEach((sent) => expect(sent).toEqual({ sheet: 2, isOpen: true, detents }));
  });

  it.each([
    ['the book list after Reader languages', 'languages', 'book', [0.5, 1]],
    ['Reader languages after the book list', 'book', 'languages', [1]],
  ])('%s, only once the first has gone, however late timers run', async (_name, first, second, detents) => {
    const opening = await openAfter(first, second, 10_000, { timersRun: false });
    expect(opening.atTap).toEqual([]);
    expect(mockNative.sheets).toBe(2);
    expect(opening.length).toBeGreaterThan(0);
    opening.forEach((sent) => expect(sent).toEqual({ sheet: 2, isOpen: true, detents }));
  });

  it.each([
    ['the book list after Reader languages', 'languages', 'book', [0.5, 1]],
    ['Reader languages after the book list', 'book', 'languages', [1]],
  ])('%s, in a new native sheet when React draws the close and the tap together', async (_name, first, second, detents) => {
    const opening = await openAfter(first, second, 'at once');
    expect(mockNative.sheets).toBe(2);
    expect(opening.length).toBeGreaterThan(0);
    opening.forEach((sent) => expect(sent).toEqual({ sheet: 2, isOpen: true, detents }));
  });

  it('the book list, in a native sheet of its own once the first has gone', async () => {
    const opening = await openAfter('languages', 'book', 1500);
    expect(mockNative.sheets).toBe(2);
    expect(opening.length).toBeGreaterThan(0);
    opening.forEach((sent) => expect(sent).toEqual({ sheet: 2, isOpen: true, detents: [0.5, 1] }));
  });
});

describe("a sheet's content keeps the height its sheet is at", () => {
  // The phone keeps a sheet expanded when its window changes size, such as
  // when a tablet turns, and says nothing, as its state hasn't changed. React
  // went back to half height, which left the bottom half of the sheet blank.
  const screenOf = (width: number, height: number, fontScale = 1) => ({ width, height, scale: 2, fontScale });
  const turnTo = (...size: Parameters<typeof screenOf>) =>
    act(async () => Dimensions.set({ window: screenOf(...size), screen: screenOf(...size) }));
  const before = { window: Dimensions.get('window'), screen: Dimensions.get('screen') };
  // The sheet's room at full height: the screen less the drag handle's row.
  const FULL = (height: number) => height - 48;

  beforeEach(() => jest.replaceProperty(Platform, 'OS', 'android'));
  afterEach(async () => {
    await act(async () => Dimensions.set(before));
    jest.restoreAllMocks();
  });

  const openBook = async () => {
    await turnTo(800, 1280);
    const screen = await renderWithPreferences(
      createElement(AppSheet, {
        children: createElement(Text, null, 'rows'),
        closeLabel: 'Close',
        onDismiss: jest.fn(),
        testID: 'turned-sheet',
        title: 'Book',
        visible: true,
      }),
    );
    return () => StyleSheet.flatten(screen.getByTestId('turned-sheet').props.style).height;
  };

  it('when its window changes size, expanded or not, without another update', async () => {
    const contentHeight = await openBook();
    const half = contentHeight();
    await act(async () => mockNative.events?.onDetentChanged({ nativeEvent: { index: 1 } }));
    expect(contentHeight()).toBe(FULL(1280));
    expect(half).toBeLessThan(FULL(1280) / 2 + 48);

    mockSent.length = 0;
    await turnTo(1280, 800);
    expect(contentHeight()).toBe(FULL(800));
    // No more than the new size, and the detents for it: nothing loops.
    expect(mockSent.length).toBeLessThanOrEqual(2);

    await act(async () => mockNative.events?.onDetentChanged({ nativeEvent: { index: 0 } }));
    await turnTo(800, 1280);
    expect(contentHeight()).toBe(half);
  });

  it('when the text size changes, without another update', async () => {
    const contentHeight = await openBook();
    await act(async () => mockNative.events?.onDetentChanged({ nativeEvent: { index: 1 } }));
    mockSent.length = 0;
    await turnTo(800, 1280, 1.5);
    expect(contentHeight()).toBe(FULL(1280));
    expect(mockSent.length).toBeLessThanOrEqual(1);
  });
});
