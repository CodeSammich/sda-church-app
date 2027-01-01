import React from 'react';
import { readFileSync } from 'node:fs';
import { fireEvent, render, within } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import {
  fitGridMenuCardTextScale,
  GRID_MENU_CARD_TEXT_MIN_SCALE,
  getGridMenuCardTextScale,
  getGridMenuCardTitleWidth,
  getGridMenuCardTitleWords,
  GridMenuCard,
} from '@/components/GridMenuCard';
import { HOME_CARD_TITLES, HomeCards } from '@/components/HomeCards';
import { TextSizeContext } from '@/constants/TextSizeContext';

jest.mock('@/constants/Themes', () => {
  const themes = jest.requireActual('@/constants/Themes');
  return { ...themes, useAppTheme: () => themes.customLightTheme };
});

// The phone's window: its width, in points, and its text size. (A spy on
// react-native's export doesn't reach the card, which React Native's own test
// window, at 2× text, would.)
let mockWindowDimensions = { fontScale: 1, height: 853, scale: 2, width: 384 };
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => mockWindowDimensions,
}));
const mockWindow = (width: number, fontScale = 1) => {
  mockWindowDimensions = { fontScale, height: 853, scale: 2, width };
};

jest.mock('@expo/vector-icons', () => {
  const React = require('react');
  const MockIcon = (props: { name: string }) =>
    React.createElement('MockIcon', { ...props, testID: `icon-${props.name}` });
  MockIcon.glyphMap = {};
  return { Ionicons: MockIcon, MaterialCommunityIcons: MockIcon };
});

jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('@/services/OfflineVideoNotice', () => ({ openVideoIfOnline: jest.fn() }));
jest.mock('@/constants/ExternalLinks', () => ({ openSabbathStream: jest.fn() }));

// The marks a Chinese title's words carry: a zero-width space between its
// words, and keepWordsWhole's word joiner between the characters of each.
const WORD_MARK = String.fromCharCode(0x200b);
const JOINER = String.fromCharCode(0x2060);
const marked = (...words: string[]) => words.join(WORD_MARK);

const renderCard = (textScale: number, props: Partial<React.ComponentProps<typeof GridMenuCard>> = {}) =>
  render(
    React.createElement(
      TextSizeContext.Provider,
      { value: { setTextScale: jest.fn(async () => {}), textScale: textScale as any } },
      React.createElement(GridMenuCard, {
        color: '#eeeeee',
        icon: 'video',
        onPress: jest.fn(),
        title: 'Watch Livestream',
        ...props,
      }),
    ),
  );

type View = Awaited<ReturnType<typeof renderCard>>;
const getMeasure = (view: View) => view.getByTestId('grid-menu-card-word-measure', { includeHiddenElements: true });
/** The scale the card's words are being measured at: their font size over 15, to a thousandth. */
const measuredAt = (view: View) => Math.round((StyleSheet.flatten(getMeasure(view).props.style).fontSize / 15) * 1000) / 1000;

/**
 * Lays a rendered card out `width` points wide, its grid's widest word as wide
 * as `wordAt` says at each scale the card tries, until it tries no other.
 */
const layOutWith = async (view: View, width: number, wordAt: (scale: number) => number) => {
  await fireEvent(view.getByRole('button'), 'layout', { nativeEvent: { layout: { height: 300, width, x: 0, y: 0 } } });
  const tried: number[] = [];
  for (let at = measuredAt(view); at !== tried.at(-1); at = measuredAt(view)) {
    tried.push(at);
    await fireEvent(getMeasure(view), 'textLayout', { nativeEvent: { lines: [{ width: wordAt(at) }] } });
  }
  return tried;
};
/** The same, with a font whose words grow in proportion: `word` points wide at the card's first scale. */
const layOut = (view: View, width: number, word: number) => {
  const first = measuredAt(view);
  return layOutWith(view, width, (at) => (word * at) / first);
};

// The cards on Home and New Member & Visitor, two a row at every size (#387).
// Until 1.9.2 their titles stopped at the default 1.25× while their icons and
// the cards grew with the text size, so at 200% the icons were big and the
// titles small. Now title, icon and card grow together, up to the largest size
// at which the widest word of the grid's titles fits a card.
describe('grid menu card text size', () => {
  it.each([
    // app, phone, card's scale before it's fitted
    [1.25, 1, 1.25],
    [1, 1.2, 1.2],
    [1, 0.85, 0.85],
    [1.25, 1.5, 1.875],
    [1.5, 1, 1.5],
    [2, 1, 2],
    [1.6, 2, 3.2],
  ] as const)('scales card text to %s× app and %s× phone as %s×', (textScale, fontScale, scale) => {
    expect(getGridMenuCardTextScale(textScale, fontScale)).toBeCloseTo(scale, 5);
  });

  it.each([1, 1.25, 1.5, 2])('grows the title with its icon and the card at %s× text, while the words fit', async (textScale) => {
    mockWindow(384);
    const view = await renderCard(textScale);
    // Half the 384-point phone's row, and a word 60 points wide at 100%.
    await layOut(view, 172, 60 * textScale);
    const title = StyleSheet.flatten(view.getByText('Watch Livestream').props.style);
    const icon = view.getByTestId('icon-video');
    expect(title.fontSize).toBeCloseTo(15 * textScale, 5);
    expect(icon.props.size).toBeCloseTo(68 * textScale, 5);
    expect(StyleSheet.flatten(view.getByRole('button').props.style).minHeight).toBe(
      148 + Math.round((textScale - 1) * 64),
    );
  });

  it('stops the title, icon and card together at the largest size the widest word fits', async () => {
    // 200% app and 160% phone text: 3.2×, where "Denomination" is about 260
    // points, twice what a 172-point card's title has.
    mockWindow(384, 1.6);
    const view = await renderCard(2);
    await layOut(view, 172, 260);
    // 1.62, the 1.6246 that just fits rounded down to a whole percent.
    const cap = Math.floor(((3.2 * 132) / 260) * 100) / 100;
    const title = StyleSheet.flatten(view.getByText('Watch Livestream').props.style);
    const icon = view.getByTestId('icon-video');
    expect(title.fontSize).toBeCloseTo(15 * cap, 1);
    expect(icon.props.size).toBeCloseTo(68 * cap, 1);
    // The title stays in proportion to the icon, as at 100%.
    expect(title.fontSize / icon.props.size).toBeCloseTo(15 / 68, 2);
    expect(StyleSheet.flatten(view.getByRole('button').props.style).minHeight).toBe(148 + Math.round((cap - 1) * 64));
    // Larger than the 1.25× the title stopped at until 1.9.2.
    expect(cap).toBeGreaterThan(1.25);
  });

  it('applies the phone text size itself, in full, before the card knows its width', async () => {
    mockWindow(412, 1.6);
    const view = await renderCard(2, { subtitle: 'Live now' });
    const title = view.getByText('Watch Livestream');
    expect(StyleSheet.flatten(title.props.style).fontSize).toBeCloseTo(48, 5);
    // The card applies the phone's size itself, so React Native mustn't again.
    expect(title.props.allowFontScaling).toBe(false);
    const subtitle = view.getByText('Live now');
    expect(StyleSheet.flatten(subtitle.props.style).fontSize).toBeCloseTo(38.4, 5);
    expect(subtitle.props.allowFontScaling).toBe(false);
  });

  // A card on Home on the 384-point Android phone is 168 points wide, and its
  // title has all of it but the padding and border: 130 points, less 2 spare.
  it('keeps the size while the widest word fits, and stops where it no longer would', () => {
    expect(getGridMenuCardTitleWidth(168)).toBe(130);
    // A word this wide at 100%, in a font that grows in proportion.
    const word = (width: number) => (scale: number) => width * scale;
    expect(fitGridMenuCardTextScale(1.25, 168, word(128 / 1.25))).toBe(1.25);
    expect(fitGridMenuCardTextScale(1.25, 168, word(140 / 1.25))).toBe(1.14);
    // Chinese at 200%: 安息日學, 4 characters of 30 points, still fits.
    expect(fitGridMenuCardTextScale(2, 168, word(4 * 15))).toBe(2);
    // 本週安息日學課程 unmarked, one word of 8 characters, stopped Chinese at
    // about 107% even at the default 125%.
    expect(fitGridMenuCardTextScale(1.25, 168, word(8 * 15))).toBe(1.06);
    // No measurement yet keeps the size.
    expect(fitGridMenuCardTextScale(2, 0, word(160))).toBe(2);
    expect(fitGridMenuCardTextScale(2, 168, () => 0)).toBe(2);
    // Never below 80%, even in a very narrow window.
    expect(fitGridMenuCardTextScale(1.25, 140, word(320))).toBe(GRID_MENU_CARD_TEXT_MIN_SCALE);
  });

  // The iPhone's font is relatively wider at small sizes. Worked out from
  // "Livestream" at the largest text, the card's title broke it (#1011).
  it.each([1.25, 2, 3.57])('keeps a word whole in a font that is wider at small sizes, from %s×', async (scale) => {
    // 8% wider below 20 points, and 4% below 28.
    const wordAt = (at: number) => 82 * at * (15 * at < 20 ? 1.08 : 15 * at < 28 ? 1.04 : 1);
    const fit = fitGridMenuCardTextScale(scale as any, 168, wordAt);
    expect(wordAt(fit)).toBeLessThanOrEqual(128);
    expect(fit).toBeGreaterThan(1.3 * 0.9);

    mockWindow(384);
    const view = await renderCard(scale);
    const tried = await layOutWith(view, 168, wordAt);
    // Each size is measured before it's kept, and smaller than the last.
    expect(tried.at(-1)).toBeCloseTo(fit, 5);
    expect(tried).toEqual([...tried].sort((a, b) => b - a));
    expect(tried.length).toBeLessThanOrEqual(4);
    expect(StyleSheet.flatten(view.getByText('Watch Livestream').props.style).fontSize).toBeCloseTo(15 * fit, 2);
  });

  it('breaks a Chinese title only between the words marked in it', () => {
    const words = (title: string) => getGridMenuCardTitleWords(title).map((word) => word.split(JOINER).join(''));
    expect(words('About Denomination')).toEqual(['About', 'Denomination']);
    expect(words(marked('本週', '安息日學', '課程'))).toEqual(['本週', '安息日學', '課程']);
    expect(words(marked('新會友／', '訪客'))).toEqual(['新會友／', '訪客']);
    // Unmarked, the title is one word, which a phone may break anywhere.
    expect(words('本週安息日學課程')).toEqual(['本週安息日學課程']);
    // keepWordsWhole holds each word's characters together.
    expect(getGridMenuCardTitleWords(marked('本週', '安息日學'))[1]).toBe(['安', '息', '日', '學'].join(JOINER));
  });

  it("keeps every Chinese word of Home's cards to 4 characters", () => {
    // So Chinese titles grow to 200% on the 384-point phone, 120 points a word
    // (#797). A longer title marks its words with a zero-width space. New
    // Member & Visitor's grid became a list of steps in 1.10.0 (#823).
    const titles = Object.values(HOME_CARD_TITLES).flatMap((each) => Object.values(each));
    const chinese = titles.filter((title) => /\p{Script=Han}/u.test(title));
    // Six cards in each of two Chinese scripts.
    expect(chinese).toHaveLength(12);
    for (const title of chinese) {
      for (const word of getGridMenuCardTitleWords(title)) {
        expect([title, [...word.split(JOINER).join('')].length <= 4]).toEqual([title, true]);
      }
    }
  });

  it("keeps Home's cards two a row at every size", async () => {
    const view = await render(React.createElement(HomeCards, { language: 'en' }));
    const rows = view.getAllByTestId('grid-menu-card-row');
    // Three rows of two, by how they're built: a row never wraps, so no width
    // it was once laid out at can put six cards in one (#1011).
    expect(rows).toHaveLength(3);
    for (const row of rows) {
      expect(within(row).getAllByRole('button')).toHaveLength(2);
      const style = StyleSheet.flatten(row.props.style);
      expect(style.flexDirection).toBe('row');
      expect(style.flexWrap).toBeUndefined();
      for (const cell of row.children as unknown as { props: { style: object } }[]) {
        const { flexBasis, flexShrink, width } = StyleSheet.flatten(cell.props.style) as Record<string, unknown>;
        // Yoga works a percentage width out at each layout, a flexBasis once.
        expect([width, flexShrink, flexBasis]).toEqual(['50%', 1, undefined]);
      }
    }
    expect(view.getAllByRole('button').map((card) => card.props.accessibilityLabel)).toEqual(
      Object.values(HOME_CARD_TITLES.en),
    );
    // Every card measures the grid's words, so the cards keep one size.
    const measures = view.getAllByTestId('grid-menu-card-word-measure', { includeHiddenElements: true });
    expect(new Set(measures.map((measure) => measure.props.children)).size).toBe(1);
    // New Member & Visitor's steps are full-width rows now (#823), with no grid.
    expect(readFileSync('app/(tabs)/home/discover.tsx', 'utf8')).not.toMatch(/GridMenuCard/);
  });

  it('never sizes the cards by a width measured at another text size (#1011)', async () => {
    mockWindow(384);
    const card = (textScale: number, title = 'Livestream') =>
      React.createElement(
        TextSizeContext.Provider,
        { value: { setTextScale: jest.fn(async () => {}), textScale: textScale as any } },
        React.createElement(GridMenuCard, { color: '#eeeeee', icon: 'video', onPress: jest.fn(), title }),
      );
    const view = await render(card(2));
    const size = (title = 'Livestream') => StyleSheet.flatten(view.getByText(title).props.style).fontSize;
    await layOut(view, 172, 160);
    expect(size()).toBeCloseTo((15 * 2 * 132) / 160, 1);
    // From 200% to 150% and 100%, before the phone has measured the word again.
    await view.rerender(card(1.5));
    expect(size()).toBeCloseTo(15 * 1.5, 1);
    await view.rerender(card(1));
    expect(size()).toBeCloseTo(15, 1);
    // Another title's width never carries over to this one.
    await view.rerender(card(2, 'Hymnal'));
    expect(size('Hymnal')).toBeCloseTo(30, 1);
  });

  it("measures the grid's words at the size the card draws them", async () => {
    mockWindow(375);
    const fitTitles = ['About Denomination', 'Locations & History'];
    const view = await renderCard(1.25, { fitTitles, title: 'Locations & History' });
    const titleSize = () => StyleSheet.flatten(view.getByText('Locations & History').props.style).fontSize;
    expect(titleSize()).toBeCloseTo(18.75, 5);

    // Every word of the grid's titles, one a line, first at the reader's size.
    // Hidden from screen readers, so the query must ask for hidden elements.
    expect(getMeasure(view).props.children).toBe(['About', 'Denomination', 'Locations', '&', 'History'].join('\n'));
    expect(measuredAt(view)).toBeCloseTo(1.25, 5);
    await fireEvent(view.getByRole('button'), 'layout', { nativeEvent: { layout: { height: 200, width: 168, x: 0, y: 0 } } });
    await fireEvent(getMeasure(view), 'textLayout', { nativeEvent: { lines: [{ width: 52 }, { width: 117 }, { width: 80 }] } });
    // It fits the card's 128 points, so the text keeps its size.
    expect(titleSize()).toBeCloseTo(18.75, 5);

    // A wider word, as in a narrow window, stops it where that word fits, once
    // it's measured there too.
    await fireEvent(getMeasure(view), 'textLayout', { nativeEvent: { lines: [{ width: 140 }] } });
    expect([titleSize(), measuredAt(view)]).toEqual([17.1, 1.14]);
    await fireEvent(getMeasure(view), 'textLayout', { nativeEvent: { lines: [{ width: 130 }] } });
    expect([titleSize(), measuredAt(view)]).toEqual([16.8, 1.12]);
    await fireEvent(getMeasure(view), 'textLayout', { nativeEvent: { lines: [{ width: 127.5 }] } });
    expect(titleSize()).toBe(16.8);
  });

  it('reads a Chinese title aloud without the marks between its words', async () => {
    mockWindow(384);
    const view = await renderCard(1.5, { title: marked('本週', '安息日學', '課程') });
    expect(view.getByLabelText('本週安息日學課程')).toBeTruthy();
  });
});
