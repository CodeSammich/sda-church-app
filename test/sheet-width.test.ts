import { AppSheet } from '@/components/AppSheet';
import { PopupFlatList } from '@/components/PopupScrollView';
import { ANDROID_SHEET_MAX_WIDTH } from '@/components/SheetDetents';
import { act, fireEvent } from '@testing-library/react-native';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createElement } from 'react';
import {
  Dimensions,
  FlatList,
  Platform,
  type StyleProp,
  StyleSheet,
  Text,
  useWindowDimensions,
  type ViewStyle,
} from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import { renderWithPreferences } from './helpers/render-preferences';
import { getSheetHosts } from './helpers/sheets';

describe("a sheet's content has its width from the start (#888)", () => {
  // Android's sheet tells React Native its size only once it's on screen, and
  // JavaScript takes that in when it's free. A sheet showed squeezed to under
  // half its width until then.
  const renderSheetIn = async (width: number, height: number, sides = { left: 0, right: 0 }) => {
    jest.spyOn(Dimensions, 'get').mockReturnValue({ width, height, scale: 2, fontScale: 1 });
    // The window's width as the sheet sees it, so a size it doesn't see fails.
    function WindowWidth() {
      return createElement(Text, null, `Window ${useWindowDimensions().width}`);
    }
    const sheet = createElement(AppSheet, {
      children: createElement(WindowWidth),
      closeLabel: 'Close',
      onDismiss: jest.fn(),
      testID: 'test-sheet',
      title: 'Book',
      visible: true,
    });
    const screen = await renderWithPreferences(
      createElement(SafeAreaInsetsContext.Provider, { value: { top: 0, bottom: 0, ...sides } }, sheet),
    );
    expect(screen.getByText(`Window ${width}`)).toBeTruthy();
    return StyleSheet.flatten(getSheetHosts(screen)[0].props.style as StyleProp<ViewStyle>) ?? {};
  };
  afterEach(() => jest.restoreAllMocks());

  it.each([
    ['a phone', 384, 853, 384],
    ['half a tablet, in split screen', 504, 1180, 504],
    ['a phone on its side', 853, 384, 640],
    ['a tablet, where Material stops a sheet at 640 dp', 1280, 800, 640],
  ])('on Android: %s', async (_name, width, height, sheetWidth) => {
    jest.replaceProperty(Platform, 'OS', 'android');
    const style = await renderSheetIn(width, height);
    expect(style.width).toBe(sheetWidth);
    // Its style takes the place of react-native-screens' own, which keeps
    // the sheet's content off the page's layout.
    expect(style).toEqual({ left: 0, position: 'absolute', top: 0, width: sheetWidth });
  });

  it.each([
    ['beside a system bar, which Material keeps it clear of', 600, { left: 0, right: 48 }, 552],
    ['between a system bar and a cutout', 600, { left: 30, right: 48 }, 522],
    ['in a window with room for its widest beside a bar', 853, { left: 0, right: 48 }, 640],
  ])('never wider than it could be, so its X shows: %s', async (_name, width, sides, sheetWidth) => {
    jest.replaceProperty(Platform, 'OS', 'android');
    expect((await renderSheetIn(width, 384, sides)).width).toBe(sheetWidth);
  });

  it("knows how wide Material's sheets can be", () => {
    // 640 dp comes from Material: react-native-screens' theme,
    // Theme.Material3.DayNight.NoActionBar, leads to Widget.Material3.BottomSheet.Modal,
    // whose android:maxWidth is material_bottom_sheet_max_width. If this
    // fails, look for that in the new Material or theme, and for a width
    // the sheet sets, then update ANDROID_SHEET_MAX_WIDTH.
    expect(ANDROID_SHEET_MAX_WIDTH).toBe(640);
    const android = join(__dirname, '..', 'node_modules', 'react-native-screens', 'android');
    expect(readFileSync(join(android, 'build.gradle'), 'utf8')).toContain("'com.google.android.material:material:1.13.0'");
    const formSheet = join(android, 'src/main/java/com/swmansion/rnscreens/gamma/modals/formsheet');
    const source = readdirSync(formSheet)
      .map((file) => readFileSync(join(formSheet, file), 'utf8'))
      .join('\n');
    expect(source.match(/R\.style\.\w+/g)).toEqual(['R.style.Theme_Material3_DayNight_NoActionBar']);
    expect(source).not.toMatch(/maxWidth/i);
  });

  it('and not on iOS, which sizes the content itself', async () => {
    jest.replaceProperty(Platform, 'OS', 'ios');
    expect((await renderSheetIn(390, 844)).width).toBeUndefined();
  });
});

describe('a list shows its current choice again at a new width (#888)', () => {
  // At a new width names wrap differently, so the rows above the current one
  // move. A scroll event sent before the list's new size can come after it,
  // with its old height, so the height alone can look unchanged: the book
  // list opened at Jeremiah instead of Psalms.
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  const renderBooks = async () => {
    const scrollToIndex = jest.spyOn(FlatList.prototype, 'scrollToIndex').mockImplementation(() => undefined);
    const screen = await renderWithPreferences(
      createElement(PopupFlatList<number>, {
        testID: 'books',
        data: Array.from({ length: 40 }, (_, index) => index),
        keyExtractor: String,
        renderItem: ({ item }) => createElement(Text, null, item),
        selectedIndex: 22,
      }),
    );
    const list = screen.getByTestId('books');
    const layOut = async (width: number, content: number, height = 300) => {
      await fireEvent(list, 'layout', { nativeEvent: { layout: { height, width } } });
      await fireEvent(list, 'contentSizeChange', width, content);
      await act(() => jest.advanceTimersByTimeAsync(200));
    };
    return { layOut, list, screen, scrollToIndex };
  };

  it('at the same height', async () => {
    const { layOut, scrollToIndex } = await renderBooks();
    await layOut(163, 3600);
    expect(scrollToIndex).toHaveBeenCalledTimes(1);

    await layOut(384, 2400);
    expect(scrollToIndex).toHaveBeenCalledTimes(2);
    expect(scrollToIndex).toHaveBeenLastCalledWith({ animated: false, index: 22, viewPosition: 0.5 });
  });

  it('not when only more rows are drawn below it', async () => {
    const { layOut, scrollToIndex } = await renderBooks();
    await layOut(384, 2400);
    await layOut(384, 3000);
    expect(scrollToIndex).toHaveBeenCalledTimes(1);
  });

  // A scroll event sent before the list's new size can arrive after it, with
  // the height the list had.
  const staleScroll = (list: Parameters<typeof fireEvent>[0]) =>
    fireEvent.scroll(list, {
      nativeEvent: {
        contentOffset: { x: 0, y: 1200 },
        contentSize: { height: 3600, width: 163 },
        layoutMeasurement: { height: 233, width: 163 },
      },
    });

  it.each(['before', 'after'])('when a scroll event with its old height comes %s the new size', async (order) => {
    const { layOut, list, scrollToIndex } = await renderBooks();
    await layOut(163, 3600, 233);
    expect(scrollToIndex).toHaveBeenCalledTimes(1);

    if (order === 'before') await staleScroll(list);
    await fireEvent(list, 'layout', { nativeEvent: { layout: { height: 298, width: 384 } } });
    if (order === 'after') await staleScroll(list);
    await act(() => jest.advanceTimersByTimeAsync(200));
    expect(scrollToIndex.mock.calls.length).toBeGreaterThan(1);
    expect(scrollToIndex).toHaveBeenLastCalledWith({ animated: false, index: 22, viewPosition: 0.5 });
  });

  describe('but never once the member has scrolled it', () => {
    it('by hand', async () => {
      const { layOut, list, scrollToIndex } = await renderBooks();
      await layOut(163, 3600);
      await fireEvent(list, 'scrollBeginDrag', { nativeEvent: {} });
      await layOut(384, 2400);
      expect(scrollToIndex).toHaveBeenCalledTimes(1);
    });

    it('with the ⌄', async () => {
      const { layOut, scrollToIndex, screen } = await renderBooks();
      await layOut(163, 3600);
      await fireEvent.press(screen.getByTestId('popup-scroll-more', { includeHiddenElements: true }));
      await layOut(384, 2400);
      expect(scrollToIndex).toHaveBeenCalledTimes(1);
    });

    it('while it waits to try again for a row not drawn yet', async () => {
      const { layOut, list, scrollToIndex } = await renderBooks();
      await layOut(384, 2400);
      expect(scrollToIndex).toHaveBeenCalledTimes(1);
      jest.spyOn(FlatList.prototype, 'scrollToOffset').mockImplementation(() => undefined);
      await fireEvent(list, 'scrollToIndexFailed', { averageItemLength: 48, highestMeasuredFrameIndex: 10, index: 22 });
      await fireEvent(list, 'scrollBeginDrag', { nativeEvent: {} });
      await act(() => jest.advanceTimersByTimeAsync(400));
      expect(scrollToIndex).toHaveBeenCalledTimes(1);
    });
  });
});
