import { AppSheet } from '@/components/AppSheet';
import { PopupFlatList } from '@/components/PopupScrollView';
import { act, fireEvent } from '@testing-library/react-native';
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
import { renderWithPreferences } from './helpers/render-preferences';
import { getSheetHosts } from './helpers/sheets';

describe("a sheet's content has its width from the start (#888)", () => {
  // Android's sheet tells React Native its size only once it's on screen, and
  // JavaScript takes that in when it's free. A sheet showed squeezed to under
  // half its width until then.
  const renderSheetIn = async (width: number, height: number) => {
    jest.spyOn(Dimensions, 'get').mockReturnValue({ width, height, scale: 2, fontScale: 1 });
    // The window's width as the sheet sees it, so a size it doesn't see fails.
    function WindowWidth() {
      return createElement(Text, null, `Window ${useWindowDimensions().width}`);
    }
    const screen = await renderWithPreferences(
      createElement(AppSheet, {
        children: createElement(WindowWidth),
        closeLabel: 'Close',
        onDismiss: jest.fn(),
        testID: 'test-sheet',
        title: 'Book',
        visible: true,
      }),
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

  it('and not on iOS, which sizes the content itself', async () => {
    jest.replaceProperty(Platform, 'OS', 'ios');
    expect((await renderSheetIn(390, 844)).width).toBeUndefined();
  });
});

describe('a list shows its current choice again at a new width (#888)', () => {
  // At a new width names wrap differently, so the rows above the current one
  // move, though the list's own height may not change: the book list opened
  // at Jeremiah instead of Psalms.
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
    const layOut = async (width: number, content: number) => {
      await fireEvent(list, 'layout', { nativeEvent: { layout: { height: 300, width } } });
      await fireEvent(list, 'contentSizeChange', width, content);
      await act(() => jest.advanceTimersByTimeAsync(200));
    };
    return { layOut, list, scrollToIndex };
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

  it('not once the member has scrolled it', async () => {
    const { layOut, list, scrollToIndex } = await renderBooks();
    await layOut(163, 3600);
    await fireEvent(list, 'scrollBeginDrag', { nativeEvent: {} });
    await layOut(384, 2400);
    expect(scrollToIndex).toHaveBeenCalledTimes(1);
  });
});
