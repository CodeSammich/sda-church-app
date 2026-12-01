import { AppSheet, type AppSheetHeight } from '@/components/AppSheet';
import { act } from '@testing-library/react-native';
import { createElement, useState } from 'react';
import { Platform, Text } from 'react-native';
import { renderWithPreferences } from './helpers/render-preferences';

// What each update React makes sends the native sheet. `sheet` numbers the
// native sheets, in the order they're made.
const mockSent: { sheet: number; isOpen: boolean; detents: number[] }[] = [];
const mockNative: { sheets: number; events: Record<'onNativeDismiss' | 'onDidDisappear', () => void> | null } = {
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

  const openAfter = async (first: string, second: string, gap: number) => {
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
    // Back: Android closes the sheet itself, then says so, and that it has gone.
    await act(async () => {
      mockNative.events?.onNativeDismiss();
      mockNative.events?.onDidDisappear();
    });
    await act(() => jest.advanceTimersByTimeAsync(gap));
    mockSent.length = 0;
    await act(async () => open(second));
    return mockSent.filter(({ isOpen }) => isOpen);
  };

  it.each([
    ['the book list after Reader languages', 'languages', 'book', [0.5, 1]],
    ['Reader languages after the book list', 'book', 'languages', [1]],
  ])('%s, in the same native sheet', async (_name, first, second, detents) => {
    const opening = await openAfter(first, second, 400);
    // The first one's native sheet, so its size could carry over.
    expect(mockNative.sheets).toBe(1);
    expect(opening.length).toBeGreaterThan(0);
    opening.forEach((sent) => expect(sent).toEqual({ sheet: 1, isOpen: true, detents }));
  });

  it('the book list, in a native sheet of its own once the first has gone', async () => {
    const opening = await openAfter('languages', 'book', 1500);
    expect(mockNative.sheets).toBe(2);
    expect(opening.length).toBeGreaterThan(0);
    opening.forEach((sent) => expect(sent).toEqual({ sheet: 2, isOpen: true, detents: [0.5, 1] }));
  });
});
