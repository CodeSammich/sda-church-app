import {
  fitPopupTitleScale,
  getPopupTitleWords,
  PopupHeader,
  POPUP_HEADER_CLOSE_GAP,
  POPUP_TITLE_MIN_SCALE,
} from '@/components/PopupHeader';
import { SheetTitleButton, showsIconButtonTooltip } from '@/components/SheetTitleButton';
import {
  fitVerseHymnTextScale,
  getShownVerseHymnCount,
  VERSE_HYMN_ROWS_MIN_SCALE,
  VerseHymnsSection,
} from '@/components/VerseHymnsSection';
import { keepLeadingNumber } from '@/constants/LineBreaks';
import { customDarkTheme } from '@/constants/Themes';
import { getHymnsForVerse } from '@/features/hymnal/HymnScripture';
import { act, fireEvent } from '@testing-library/react-native';
import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { AccessibilityInfo, Dimensions, Platform, StyleSheet } from 'react-native';
import { renderWithPreferences } from './helpers/render-preferences';
import { getRenderedNodes } from './helpers/sheets';

const labels = {
  title: 'Hymns on this verse',
  hymn: 'Hymn',
  hint: 'Opens the hymn in the hymnal',
  showAll: (count: number) => `Show all ${count} hymns`,
};

const renderHymns = (hymns = getHymnsForVerse('LUK', 2, 14, 'en'), onOpenHymn = jest.fn()) =>
  renderWithPreferences(createElement(VerseHymnsSection, { hymns, labels, language: 'en', onOpenHymn }));

type Screen = Awaited<ReturnType<typeof renderHymns>>;

const rowLabels = (screen: Screen) =>
  screen.queryAllByTestId('verse-hymn-row').map((row) => row.props.accessibilityLabel);

describe("a verse's hymns, at the foot of its sheet (#870)", () => {
  it('shows every hymn up to 4, and the first 3 and "Show all" from 5', async () => {
    expect([1, 2, 3, 4].map((count) => getShownVerseHymnCount(count, false))).toEqual([1, 2, 3, 4]);
    expect([5, 8, 9].map((count) => getShownVerseHymnCount(count, false))).toEqual([3, 3, 3]);
    expect(getShownVerseHymnCount(9, true)).toBe(9);
  });

  it('lists Luke 2:14\'s eight hymns as three rows and "Show all 8 hymns", which opens the rest in place', async () => {
    const screen = await renderHymns();
    expect(screen.getByRole('header', { name: 'Hymns on this verse' })).toBeTruthy();
    expect(rowLabels(screen)).toEqual([
      'Hymn 122, English: Hark! the Herald Angels Sing',
      'Hymn 130, English: It Came Upon the Midnight Clear',
      'Hymn 135, English: O Little Town of Bethlehem',
    ]);
    const showAll = screen.getByRole('button', { name: 'Show all 8 hymns' });
    expect(showAll.props.accessibilityState).toEqual({ expanded: false });

    const focus = jest.spyOn(AccessibilityInfo, 'sendAccessibilityEvent');
    await fireEvent.press(showAll);
    // A screen reader moves on to the first hymn it added.
    expect(focus).toHaveBeenCalledWith(expect.anything(), 'focus');
    focus.mockRestore();
    // The English hymns and their 505 twins keep a row each, one tap to one hymn.
    expect(rowLabels(screen)).toHaveLength(8);
    expect(rowLabels(screen)[5]).toMatch(/^Hymn 61, Chinese 505: /);
    expect(screen.queryByText('Show all 8 hymns')).toBeNull();
  });

  it('opens the rest on the web, which has no screen-reader focus event', async () => {
    jest.replaceProperty(Platform, 'OS', 'web');
    const focus = jest.spyOn(AccessibilityInfo, 'sendAccessibilityEvent');
    const screen = await renderHymns();
    await fireEvent.press(screen.getByRole('button', { name: 'Show all 8 hymns' }));
    expect(rowLabels(screen)).toHaveLength(8);
    expect(focus).not.toHaveBeenCalled();
    focus.mockRestore();
  });

  it('shows a short list whole, with no "Show all"', async () => {
    // Psalm 103:3: SDAH 1 and 4, and 505's 5, SDAH 1's twin.
    const screen = await renderHymns(getHymnsForVerse('PSA', 103, 3, 'en'));
    expect(rowLabels(screen)).toHaveLength(3);
    expect(screen.queryByTestId('verse-hymns-show-all')).toBeNull();
  });

  it('shows nothing for a verse no hymn names', async () => {
    const screen = await renderHymns(getHymnsForVerse('JHN', 3, 16, 'en'));
    expect(screen.queryByTestId('verse-hymns')).toBeNull();
  });

  it('opens the hymn a row names', async () => {
    const onOpenHymn = jest.fn();
    const hymns = getHymnsForVerse('LUK', 2, 14, 'en');
    const screen = await renderHymns(hymns, onOpenHymn);
    await fireEvent.press(screen.getByRole('button', { name: 'Hymn 130, English: It Came Upon the Midnight Clear' }));
    expect(onOpenHymn).toHaveBeenCalledWith(hymns[1]);
    expect(screen.getAllByTestId('verse-hymn-row')[1].props.accessibilityHint).toBe('Opens the hymn in the hymnal');
  });

  it('keeps each title on one line', async () => {
    const screen = await renderHymns();
    const title = screen.getByText('It Came Upon the Midnight Clear');
    expect(title.props.numberOfLines).toBe(1);
  });
});

describe('the hymn rows\' text size (#870)', () => {
  it('grows with the text size while every row fits on its line', async () => {
    // 300 points wide, at 200%: a 30-point number and a 200-point title fit.
    expect(fitVerseHymnTextScale(2, 300, 30, 200)).toBe(2);
    // Not measured yet: the text size as it is.
    expect(fitVerseHymnTextScale(2, 0, 30, 200)).toBe(2);
    expect(fitVerseHymnTextScale(2, 300, 0, 0)).toBe(2);
  });

  it('stops growing where the longest row would leave its line', async () => {
    // At 200%, a 40-point number and a 400-point title, and the arrow's 40.
    const scale = fitVerseHymnTextScale(2, 360, 40, 400);
    expect(scale).toBeLessThan(2);
    expect(scale).toBeGreaterThan(1);
    // At that size the number, title and arrow fill the room exactly.
    const drawn = ((40 + 400) * scale) / 2 + 20 * scale;
    expect(drawn).toBeCloseTo(360 - 12 - 8 - 4, 5);
  });

  it('draws the rows at least 80% of their 100% size, cutting a title too long even then in its middle', async () => {
    expect(fitVerseHymnTextScale(1.25, 200, 40, 600)).toBe(VERSE_HYMN_ROWS_MIN_SCALE);
    // The phone's own text size counts: 130% on the phone, 100% in the app.
    expect(fitVerseHymnTextScale(1.3, 200, 40, 600, 0.8 * 1.3)).toBeCloseTo(1.04, 5);
    // "When I Survey the Wondrous Cross (Rockingham Old)" keeps its tune's
    // name, which tells it from "(Hamburg)".
    const screen = await renderHymns(getHymnsForVerse('GAL', 6, 14, 'en'));
    expect(screen.getByText('When I Survey the Wondrous Cross (Rockingham Old)').props.ellipsizeMode).toBe('middle');
  });

  it('measures the verse\'s titles, and draws every row at the fitted size', async () => {
    const screen = await renderHymns();
    const layout = (testID: string, width: number) =>
      fireEvent(screen.getByTestId(testID, { includeHiddenElements: true }), 'layout', {
        nativeEvent: { layout: { width, height: 0, x: 0, y: 0 } },
      });
    const titleSize = () => StyleSheet.flatten(screen.getByText('Hark! the Herald Angels Sing').props.style).fontSize;
    // Before anything is measured: the app's 125% times the phone's size.
    const scale = 1.25 * Dimensions.get('window').fontScale;
    expect(titleSize()).toBeCloseTo(16 * scale, 1);
    await act(async () => {
      layout('verse-hymns', 330);
      layout('verse-hymns-number-measure', 36);
      layout('verse-hymns-title-measure', 330);
    });
    const fitted = fitVerseHymnTextScale(scale, 330, 36, 330, Math.min(scale, 0.8 * Dimensions.get('window').fontScale));
    expect(fitted).toBeLessThan(scale);
    expect(titleSize()).toBeCloseTo(16 * fitted, 1);
    // Every row the same size, and the numbers in a column as wide as the widest.
    const fontSize = (text: string) => StyleSheet.flatten(screen.getByText(text).props.style).fontSize;
    expect(fontSize('O Little Town of Bethlehem')).toBe(titleSize());
    expect(fontSize('130')).toBe(titleSize());
    expect(StyleSheet.flatten(screen.getByText('135').props.style).minWidth).toBe(
      Math.ceil((36 * fitted) / scale),
    );
  });
});

describe("the verse sheet's title row buttons (#870)", () => {
  afterEach(() => jest.useRealTimers());

  it('are icons with a screen-reader label, Save telling whether the verse is saved', async () => {
    const onPress = jest.fn();
    const screen = await renderWithPreferences(
      createElement(SheetTitleButton, { icon: 'bookmark', label: 'Save', onPress, selected: true, testID: 'save' }),
    );
    const save = screen.getByRole('button', { name: 'Save' });
    expect(save.props.accessibilityState).toEqual({ selected: true });
    // No visible word.
    expect(screen.queryByText('Save')).toBeNull();
    await fireEvent.press(save);
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('are at least 48 points across', async () => {
    const screen = await renderWithPreferences(
      createElement(SheetTitleButton, { icon: 'share-variant', label: 'Share Verse', onPress: jest.fn(), variant: 'filled' }),
    );
    const style = StyleSheet.flatten(
      (screen.getByRole('button', { name: 'Share Verse' }).props.style as any) ?? {},
    );
    expect(style.width).toBeGreaterThanOrEqual(48);
    expect(style.height).toBeGreaterThanOrEqual(48);
  });

  it('show their label as a tooltip on a long press on Android, as Material\'s icon buttons do', async () => {
    expect(showsIconButtonTooltip('android')).toBe(true);
    expect(showsIconButtonTooltip('ios')).toBe(false);
    jest.replaceProperty(Platform, 'OS', 'android');
    jest.useFakeTimers();
    const screen = await renderWithPreferences(
      createElement(SheetTitleButton, { icon: 'share-variant', label: 'Share Verse', onPress: jest.fn(), testID: 'share' }),
    );
    const share = screen.getByRole('button', { name: 'Share Verse' });
    // Screen readers have the label already, so the tooltip is hidden from them.
    const tooltip = () => screen.queryByTestId('share-tooltip', { includeHiddenElements: true });
    expect(tooltip()).toBeNull();
    await fireEvent(share, 'longPress');
    expect(tooltip()).not.toBeNull();
    expect(screen.getByText('Share Verse', { includeHiddenElements: true })).toBeTruthy();
    await fireEvent(share, 'pressOut');
    // It stays a moment after the finger lifts, then goes.
    await act(async () => jest.advanceTimersByTime(1000));
    expect(tooltip()).not.toBeNull();
    await act(async () => jest.advanceTimersByTime(600));
    expect(tooltip()).toBeNull();
  });

  it('show no tooltip on iOS, where VoiceOver reads the label', async () => {
    jest.replaceProperty(Platform, 'OS', 'ios');
    const screen = await renderWithPreferences(
      createElement(SheetTitleButton, { icon: 'share-variant', label: 'Share Verse', onPress: jest.fn(), testID: 'share' }),
    );
    await fireEvent(screen.getByRole('button', { name: 'Share Verse' }), 'longPress');
    expect(screen.queryByTestId('share-tooltip', { includeHiddenElements: true })).toBeNull();
  });

  it('fill Share in gold in the dark theme', async () => {
    const screen = await renderWithPreferences(
      createElement(SheetTitleButton, { icon: 'share-variant', label: 'Share Verse', onPress: jest.fn(), variant: 'filled' }),
      { theme: customDarkTheme },
    );
    const gradient = getRenderedNodes(screen).find((node) => Array.isArray(node.props.colors));
    expect(gradient?.props.colors).toHaveLength(customDarkTheme.gradients.metallicGold.length);
  });
});

describe("a title row with actions (#870)", () => {
  const actions = createElement(SheetTitleButton, { icon: 'share-variant', label: 'Share Verse', onPress: jest.fn() });
  const renderHeader = () =>
    renderWithPreferences(
      createElement(PopupHeader, { actions, centered: true, closeLabel: 'Close', onClose: jest.fn(), title: 'Luke 2:14' }),
    );
  const order = (screen: Awaited<ReturnType<typeof renderHeader>>) => {
    const nodes = getRenderedNodes(screen);
    return {
      close: nodes.findIndex((node) => node.props.accessibilityLabel === 'Close'),
      share: nodes.findIndex((node) => node.props.accessibilityLabel === 'Share Verse'),
      title: nodes.findIndex((node) => node.props.accessibilityRole === 'header'),
    };
  };

  it('on Android, starts with the title, and sets the X apart from the actions', async () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    const screen = await renderHeader();
    const { close, share, title } = order(screen);
    expect(title).toBeLessThan(share);
    expect(share).toBeLessThan(close);
    expect(screen.getByText('Luke 2:14')).not.toHaveStyle({ textAlign: 'center' });
    // At least 8 points beyond the 48-point targets, Material's least.
    expect(POPUP_HEADER_CLOSE_GAP).toBeGreaterThanOrEqual(8);
    const actionsRow = getRenderedNodes(screen).find(
      (node) => StyleSheet.flatten(node.props.style as any)?.marginRight === POPUP_HEADER_CLOSE_GAP,
    );
    expect(actionsRow).toBeDefined();
  });

  it('on iOS, puts the X first, the title centred, and the actions at the other end', async () => {
    jest.replaceProperty(Platform, 'OS', 'ios');
    const screen = await renderHeader();
    const { close, share, title } = order(screen);
    expect(close).toBeLessThan(title);
    expect(title).toBeLessThan(share);
    expect(screen.getByText('Luke 2:14')).toHaveStyle({ textAlign: 'center' });
  });
});

describe('a title beside actions (#870)', () => {
  it('breaks only where a line may: never inside "Luke 2:14" of "Luke 2:14 (Lucas)"', () => {
    expect(getPopupTitleWords('Luke\u00a02:14 (Lucas)')).toEqual(['Luke\u00a02:14', '(Lucas)']);
    expect(getPopupTitleWords('1 Corinthians 15:5')).toEqual(['1', 'Corinthians', '15:5']);
  });

  it('stays its size where it fits, and on one line down to 80%, as a page title does', () => {
    expect(fitPopupTitleScale(150, 80, 200, 0.5)).toBe(1);
    // 200 points wide in 172: drawn at about 85%, on one line.
    const oneLine = fitPopupTitleScale(200, 120, 172, 0.5);
    expect(oneLine).toBeCloseTo(168 / 200, 5);
    expect(oneLine).toBeGreaterThanOrEqual(POPUP_TITLE_MIN_SCALE);
    // Not measured yet: its full size.
    expect(fitPopupTitleScale(0, 0, 172, 0.5)).toBe(1);
  });

  it('wraps between its words past that, drawn smaller only where a word wouldn\'t fit whole', () => {
    // "Luke 2:14 (Lucas)" at 200%: 380 wide, its widest word 200, in 172.
    expect(fitPopupTitleScale(380, 160, 172, 0.5)).toBe(1);
    expect(fitPopupTitleScale(380, 200, 172, 0.5)).toBeCloseTo(168 / 200, 5);
    // Never below the floor, its size at 100%.
    expect(fitPopupTitleScale(900, 600, 172, 0.5)).toBe(0.5);
  });

  it('is drawn at the fitted size', async () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    const screen = await renderWithPreferences(
      createElement(PopupHeader, {
        actions: createElement(SheetTitleButton, { icon: 'share-variant', label: 'Share Verse', onPress: jest.fn() }),
        closeLabel: 'Close',
        onClose: jest.fn(),
        title: 'Luke 2:14',
      }),
    );
    const title = screen.getByRole('header', { name: 'Luke 2:14' });
    const fullSize = StyleSheet.flatten(title.props.style).fontSize;
    const layout = (element: Parameters<typeof fireEvent>[0], width: number) =>
      fireEvent(element, 'layout', { nativeEvent: { layout: { width, height: 0, x: 0, y: 0 } } });
    await act(async () => {
      layout(title, 172);
      layout(screen.getByTestId('popup-title-measure', { includeHiddenElements: true }), 200);
      layout(screen.getByTestId('popup-title-words-measure', { includeHiddenElements: true }), 110);
    });
    expect(StyleSheet.flatten(screen.getByRole('header', { name: 'Luke 2:14' }).props.style).fontSize).toBeCloseTo(
      (fullSize * 168) / 200,
      3,
    );
  });
});

describe("the Bible's verse sheet (#870)", () => {
  const bible = readFileSync('app/(tabs)/bible/index.tsx', 'utf8');

  it('shows Save as a filled or outline bookmark, and selected once saved', async () => {
    expect(bible).toContain("icon={selectedVerseSaved ? 'bookmark' : 'bookmark-outline'}");
    expect(bible).toContain('selected={selectedVerseSaved}');
    expect(bible).toContain("headerActions={sheetType === 'verse-detail' ? verseSheetActions : undefined}");
  });

  it("keeps a numbered book's number with its name in the title", async () => {
    expect(keepLeadingNumber('1 Corinthians 15:5')).toBe('1\u00a0Corinthians 15:5');
    expect(getPopupTitleWords(keepLeadingNumber('1 Corinthians 15:5'))).toEqual(['1\u00a0Corinthians', '15:5']);
    expect(keepLeadingNumber('Luke 2:14')).toBe('Luke 2:14');
    expect(bible).toMatch(/keepLeadingNumber\(\s*formatBookReference\(book,/);
  });

  it('lists the hymns in the sheet itself, with no second view', async () => {
    expect(bible).not.toContain("'verse-hymns'");
    expect(bible).toContain('<VerseHymnsSection');
  });

  it('says "Show all N hymns" in each language', async () => {
    for (const text of [
      'Show all ${count} hymns',
      '顯示全部 ${count} 首詩歌',
      '显示全部 ${count} 首诗歌',
      'Ver los ${count} himnos',
    ]) {
      expect(bible).toContain(`showAllHymns: (count: number) => \`${text}\``);
    }
  });
});
