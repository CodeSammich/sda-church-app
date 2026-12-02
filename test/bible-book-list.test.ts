import {
  ACROSS_TITLE_SIZES,
  BibleBookList,
  getAcrossTitleSize,
  getBookListColors,
  getRowPadding,
  getTitleShift,
  titlesFitBeside,
} from '@/components/BibleBookList';
import { SheetContext } from '@/components/SheetContext';
import type { TextScale } from '@/constants/AppPreferences';
import type { SupportedLanguage } from '@/constants/LanguageContext';
import { BIBLE_SECTIONS } from '@/constants/BibleSections';
import { CONTRAST_HIGH, CONTRAST_STANDARD, getAppTheme, type AppTheme } from '@/constants/Themes';
import { BIBLE_BOOK_NAMES } from '@/services/BibleService';
import { getPopupSurfaceStyle } from '@/styles/PopupStyles';
import { MIN_TAP_TARGET } from '@/styles/ReaderStyles';
import { act, fireEvent } from '@testing-library/react-native';
import { readFileSync } from 'node:fs';
import { createElement, useState } from 'react';
import { Platform, ScrollView, StyleSheet, type TextStyle, View, type ViewStyle } from 'react-native';
import { renderWithPreferences } from './helpers/render-preferences';
import { getRenderedNodes } from './helpers/sheets';

type Node = ReturnType<typeof getRenderedNodes>[number];

// The Bible's book list, with each group of books in a shaded box and its
// title in a panel down the side (#866).
const hidden = { includeHiddenElements: true } as const;
const TITLED = ['law', 'history', 'poetry', 'major-prophets', 'minor-prophets', 'gospels', 'pauls-letters', 'general-letters'];

const luminance = (hex: string) => {
  const [r, g, b] = hex
    .slice(1)
    .match(/.{2}/g)!
    .map((channel) => parseInt(channel, 16) / 255)
    .map((channel) => (channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4));
  return r * 0.2126 + g * 0.7152 + b * 0.0722;
};
const ratio = (a: string, b: string) => {
  const [lighter, darker] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (lighter + 0.05) / (darker + 0.05);
};

const renderList = async ({
  language = 'en',
  onSelect = jest.fn(),
  selectedId = 'PSA',
  sheet,
  textScale = 1,
  theme,
  translationLanguage = language,
}: {
  language?: SupportedLanguage;
  onSelect?: (book: { id: string; name: string }) => void;
  selectedId?: string;
  sheet?: string;
  textScale?: TextScale;
  theme?: AppTheme;
  translationLanguage?: SupportedLanguage;
} = {}) => {
  const books = Object.entries(BIBLE_BOOK_NAMES).map(([id, names]) => ({ id, name: names[translationLanguage] }));
  const list = createElement(BibleBookList<(typeof books)[number]>, {
    books,
    language,
    onSelect,
    selectedId,
    textScale,
    translationLanguage,
  });
  const screen = await renderWithPreferences(
    sheet ? createElement(SheetContext.Provider, { value: { surfaceColor: sheet } }, list) : list,
    { language, theme },
  );
  const get = (testID: string) => screen.getByTestId(testID, hidden);
  const style = (testID: string): ViewStyle => StyleSheet.flatten(get(testID).props.style as ViewStyle) ?? {};
  return {
    get,
    screen,
    style,
    layOut: (testID: string, layout: Partial<Record<'y' | 'width' | 'height', number>>) =>
      fireEvent(get(testID), 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 0, height: 0, ...layout } } }),
    scrollTo: (y: number, viewport = 330) =>
      fireEvent.scroll(get('book-list'), {
        nativeEvent: {
          contentOffset: { x: 0, y },
          contentSize: { height: 3600, width: 392 },
          layoutMeasurement: { height: viewport, width: 392 },
        },
      }),
    shift: (id: string) =>
      (style(`book-group-title-${id}`).transform as unknown as { translateY: number }[])[0].translateY,
    /** Which titled groups have a panel beside their books, and a band across the top. */
    titles: () => ({
      beside: TITLED.filter((id) => screen.queryByTestId(`book-group-panel-${id}`, hidden)),
      across: TITLED.filter((id) => screen.queryByTestId(`book-group-band-${id}`, hidden)),
    }),
  };
};

/** The text inside a node. */
const textOf = (node: Node): string =>
  (node.children ?? []).map((child) => (typeof child === 'string' ? child : textOf(child as Node))).join('');

/** What a screen reader finds, from the top down: "heading: Law", "button: Genesis". */
const getSpoken = (screen: Parameters<typeof getRenderedNodes>[0]) => {
  const spoken: string[] = [];
  const walk = (node: Node) => {
    const { accessibilityElementsHidden, accessibilityLabel, accessibilityRole, importantForAccessibility } = node.props;
    if (accessibilityElementsHidden && importantForAccessibility === 'no-hide-descendants') return;
    if (accessibilityRole === 'header' || accessibilityRole === 'button') {
      spoken.push(`${accessibilityRole === 'header' ? 'heading' : 'button'}: ${accessibilityLabel ?? textOf(node)}`);
      return;
    }
    if (node.type === 'Text') spoken.push(`text: ${textOf(node)}`);
    (node.children ?? []).forEach((child) => typeof child !== 'string' && walk(child as Node));
  };
  walk(getRenderedNodes(screen)[0]);
  return spoken;
};

describe('the book list’s colours (#866)', () => {
  const phone = (theme: AppTheme) => theme.colors.floatingSurface;
  // The web's popup is the page's colour in both contrast settings.
  const web = (theme: AppTheme) => getPopupSurfaceStyle(theme).backgroundColor;

  describe.each([
    ['light', 'high', 'phone', '#FFFFFF', '#FAF4EF', '#F2E6DF'],
    ['light', 'standard', 'phone', '#FAF4EF', '#EFE9E4', '#DDD8D3'],
    ['dark', 'high', 'phone', '#00405C', '#0C4963', '#20566D'],
    ['dark', 'standard', 'phone', '#211F18', '#2C2922', '#3C3A32'],
    ['light', 'high', 'web', '#F2E6DF', '#FAF4EF', '#D6CBC5'],
    ['light', 'standard', 'web', '#F2E6DF', '#FAF4EF', '#D6CBC5'],
    ['dark', 'high', 'web', '#080808', '#141313', '#272624'],
    ['dark', 'standard', 'web', '#080808', '#141313', '#272624'],
  ])('%s theme, %s contrast, %s', (kind, contrast, platform, sheet, box, panel) => {
    const theme = getAppTheme(
      kind === 'dark',
      false,
      1,
      contrast === 'high' ? CONTRAST_HIGH : CONTRAST_STANDARD,
    );
    const colors = getBookListColors(theme, sheet);

    it('are the theme’s, or mixed from them', () => {
      expect((platform === 'phone' ? phone : web)(theme)).toBe(sheet);
      expect([colors.box, colors.panel]).toEqual([box, panel]);
    });

    it('read at least 4.5:1 as drawn', () => {
      // Book names, the selected one and its check mark, titles, Testaments.
      expect(ratio(colors.book, colors.box)).toBeGreaterThanOrEqual(4.5);
      expect(ratio(colors.selected, colors.box)).toBeGreaterThanOrEqual(4.5);
      expect(ratio(colors.title, colors.panel)).toBeGreaterThanOrEqual(4.5);
      expect(ratio(colors.testament, sheet)).toBeGreaterThanOrEqual(4.5);
    });

    it('keep the sheet, a box and its panel apart, and the primary colour for the Testaments and the selected book', () => {
      expect(new Set([sheet, colors.box, colors.panel]).size).toBe(3);
      expect([colors.selected, colors.testament]).toEqual([theme.colors.primary, theme.colors.primary]);
      for (const color of [colors.book, colors.title, colors.box, colors.panel]) {
        expect(color).not.toBe(theme.colors.primary);
      }
    });
  });

  it.each([
    ['on a phone’s sheet', '#00405C', '#0C4963', '#20566D'],
    ['on the web’s popup', undefined, '#141313', '#272624'],
  ])('are drawn %s', async (_name, sheet, box, panel) => {
    const theme = getAppTheme(true);
    const { screen, style } = await renderList({ sheet, theme });
    for (const id of TITLED) {
      expect(style(`book-group-${id}`).backgroundColor).toBe(box);
      expect(style(`book-group-panel-${id}`).backgroundColor).toBe(panel);
    }
    const color = (text: string) => StyleSheet.flatten(screen.getByText(text, hidden).props.style).color;
    expect(color('Old Testament')).toBe(theme.colors.primary);
    expect(color('Psalms')).toBe(theme.colors.primary);
    expect(color('Proverbs')).toBe(theme.colors.onSurface);
    expect(color('Poetry and Wisdom')).toBe(theme.colors.onSurface);
  });

  it('are all in one place, with none written out', () => {
    const source = readFileSync('components/BibleBookList.tsx', 'utf8');
    expect(source).not.toMatch(/#[0-9a-f]{6}\b|rgba?\(/i);
    const outside = source.replace(/export const getBookListColors = [\s\S]*?\n};\n/, '');
    expect(outside).not.toBe(source);
    expect(outside).not.toContain('theme.colors');
    // The sheet's colour comes from where the sheet takes it.
    expect(source).toContain('useContext(SheetContext).surfaceColor ?? getPopupSurfaceStyle(theme).backgroundColor');
  });
});

describe('the book list’s groups (#866)', () => {
  it('are rounded boxes, each with a panel beside its books, except a group of one book', async () => {
    const { screen, style, titles } = await renderList();
    expect(titles()).toEqual({ beside: TITLED, across: [] });
    for (const id of ['acts', 'revelation']) {
      expect(style(`book-group-${id}`)).toMatchObject({ borderRadius: 18, overflow: 'hidden' });
      expect(style(`book-group-${id}`).flexDirection).toBeUndefined();
      expect(screen.queryByTestId(`book-group-panel-${id}`, hidden)).toBeNull();
    }
    // A row, so the panel is as tall as the books, and on the other side in a
    // right-to-left language.
    expect(style('book-group-history')).toMatchObject({ borderRadius: 18, flexDirection: 'row', overflow: 'hidden' });
    const source = readFileSync('components/BibleBookList.tsx', 'utf8');
    expect(source).not.toMatch(/\b(left|right)\s*:|\b(margin|padding|border)(Left|Right)|row-reverse/);
  });

  it.each<[SupportedLanguage, string, string]>([
    ['zh', '摩\n西\n五\n經', '詩\n歌\n智\n慧\n書'],
    ['zh-cn', '摩\n西\n五\n经', '诗\n歌\n智\n慧\n书'],
    ['en', 'Law', 'Poetry and Wisdom'],
    ['es', 'Pentateuco', 'Libros poéticos y sapienciales'],
  ])('in %s are titled %j', async (language, law, poetry) => {
    const { get, style } = await renderList({ language });
    const drawn = (id: string) => {
      const text = getRenderedNodes({ toJSON: () => get(`book-group-title-${id}`).toJSON() });
      return textOf(text[0]);
    };
    expect([drawn('law'), drawn('poetry')]).toEqual([law, poetry]);
    // Vertical titles need only a narrow panel. None is turned on its side.
    expect(style('book-group-panel-law')).toMatchObject(
      language.startsWith('zh') ? { minWidth: 56 } : { maxWidth: 180, width: '39%' },
    );
    expect(readFileSync('components/BibleBookList.tsx', 'utf8')).not.toContain('rotate');
  });

  it('put the check mark just after the selected book’s name, and nowhere else', async () => {
    const inRow = async (options: Parameters<typeof renderList>[0], label: string) => {
      const { screen } = await renderList(options);
      expect(screen.getAllByTestId('book-list-check', hidden)).toHaveLength(1);
      const row = getRenderedNodes(screen).find(({ props }) => props.accessibilityLabel === label)!;
      expect(row.props.accessibilityState).toMatchObject({ selected: true });
      return (row.children as Node[])
        .filter(({ props }) => props.testID !== 'book-list-current')
        .map((child) => child.props.testID ?? textOf(child));
    };
    expect(await inRow({}, 'Psalms')).toEqual(['Psalms', 'book-list-check']);
    // After both of its names, in an English app reading the CUV.
    expect(await inRow({ selectedId: 'GEN', translationLanguage: 'zh' }, '創世記 (Genesis)')).toEqual([
      '創世記',
      '(Genesis)',
      'book-list-check',
    ]);
  });

  it.each<TextScale>([1, 1.3])('let the check mark use the space at the row’s end, up to the panel, at %s', async (textScale) => {
    // It sat alone on a second line whenever its name left it less than this
    // much room, as 1 Thessalonians' did at 125% on a 360-point phone.
    const { screen, style } = await renderList({ textScale });
    const row = StyleSheet.flatten(screen.getByRole('button', { name: 'Psalms' }).props.style as ViewStyle) ?? {};
    const { marginEnd, marginStart } = style('book-list-check');
    expect(marginEnd).toBe(-Number(row.paddingHorizontal));
    expect(Number(marginStart)).toBeLessThan(0);
    // Not so close that it touches the name.
    expect(Number(marginStart) + Number(row.columnGap)).toBeGreaterThan(0);
  });

  it('choose a book from anywhere on its row, at least 44 points tall, and not from the panel', async () => {
    const onSelect = jest.fn();
    const { get, screen, style } = await renderList({ onSelect });
    const row = screen.getByRole('button', { name: 'Proverbs' });
    const { minHeight, flexWrap, paddingVertical } = StyleSheet.flatten(row.props.style);
    expect(minHeight).toBeGreaterThanOrEqual(MIN_TAP_TARGET);
    // A name that doesn't fit beside another goes to the next line whole.
    expect([flexWrap, paddingVertical]).toEqual(['wrap', 12]);
    // The rows fill everything beside the panel.
    const group = getRenderedNodes(screen).find(({ props }) => props.testID === 'book-group-poetry')!;
    // Without flexShrink, iOS pushed a long group's panel off the side (#876).
    expect(StyleSheet.flatten((group.children![0] as Node).props.style as ViewStyle)).toMatchObject({
      flex: 1,
      flexShrink: 1,
      minWidth: 0,
    });
    await fireEvent.press(row);
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onSelect).toHaveBeenCalledWith({ id: 'PRO', name: 'Proverbs' });

    expect(get('book-group-panel-poetry').props.pointerEvents).toBe('none');
    expect(screen.getAllByRole('button')).toHaveLength(66);
    expect(style('book-group-panel-poetry').justifyContent).toBe('center');
  });
});

describe('the book list, for screen readers (#866)', () => {
  it.each<[SupportedLanguage, string, string, string[]]>([
    ['en', 'Old Testament', 'Law', ['Genesis', 'Exodus']],
    ['zh', '舊約', '摩西五經', ['創世記', '出埃及記']],
    ['zh-cn', '旧约', '摩西五经', ['创世记', '出埃及记']],
    ['es', 'Antiguo Testamento', 'Pentateuco', ['Génesis', 'Éxodo']],
  ])('in %s reads each title once, whole, as a heading before its books', async (language, testament, law, books) => {
    const { layOut, screen, titles } = await renderList({ language });
    const beside = getSpoken(screen);
    expect(beside.slice(0, 4)).toEqual([
      `heading: ${testament}`,
      `heading: ${law}`,
      ...books.map((book) => `button: ${book}`),
    ]);
    // 2 Testaments, 8 groups and 66 books, and nothing else: not the panels'
    // titles, nor the words that are only measured.
    expect(beside).toHaveLength(76);
    expect(beside.filter((each) => each.startsWith('heading: '))).toHaveLength(10);
    expect(beside.filter((each) => each === `heading: ${law}`)).toHaveLength(1);
    const acts = beside.indexOf(`button: ${BIBLE_BOOK_NAMES.ACT[language]}`);
    expect(beside.slice(acts - 1, acts + 2)).toEqual([
      `button: ${BIBLE_BOOK_NAMES.JHN[language]}`,
      `button: ${BIBLE_BOOK_NAMES.ACT[language]}`,
      expect.stringMatching(/^heading: /),
    ]);

    // The same across the top.
    await layOut('book-group-law', { width: 372, height: 230 });
    await layOut('book-list-title-words', { width: 100, height: 22 });
    await layOut('book-list-book-words', { width: 400, height: 22 });
    expect(titles()).toEqual({ beside: [], across: TITLED });
    expect(getSpoken(screen)).toEqual(beside);
  });

  it('reads a title beside its books from above the first, not from where it’s drawn', async () => {
    const { screen, style } = await renderList({ language: 'zh' });
    const group = getRenderedNodes(screen).find(({ props }) => props.testID === 'book-group-history')!;
    const [books, panel] = group.children as Node[];
    expect((books.children as Node[])[0].props).toMatchObject({
      accessibilityLabel: '歷史書',
      accessibilityRole: 'header',
      accessible: true,
    });
    // A screen reader skips a view with no height, or one that's see-through.
    expect(style('book-group-heading-history')).toEqual({ height: 1 });
    expect(panel.props).toMatchObject({
      accessibilityElementsHidden: true,
      'aria-hidden': true,
      importantForAccessibility: 'no-hide-descendants',
    });
  });
});

describe('titles too large to go beside their books (#866)', () => {
  const groups = [
    { title: 'Law', books: Array(5).fill(0) },
    { title: undefined, books: [0] },
  ];
  // Beside 45 points of padding and gaps, a 372-point box has a 145-point
  // panel, with 129 for a title, and 195 for a book's name.
  const normal = {
    book: { width: 120, line: 22 },
    boxWidth: 372,
    direction: 'normal',
    groups,
    textScale: 1,
    title: { width: 110, line: 22 },
  } as const;

  it('keeps a normal title beside its books if its widest word fits on a line', () => {
    expect(titlesFitBeside(normal)).toBe(true);
    expect(titlesFitBeside({ ...normal, title: { width: 127, line: 22 } })).toBe(true);
    expect(titlesFitBeside({ ...normal, title: { width: 128, line: 22 } })).toBe(false);
    // A wider box, such as a tablet's, has a wider panel, up to a limit.
    expect(titlesFitBeside({ ...normal, boxWidth: 420, title: { width: 128, line: 22 } })).toBe(true);
    expect(titlesFitBeside({ ...normal, boxWidth: 620, title: { width: 163, line: 22 } })).toBe(false);
    expect(titlesFitBeside({ ...normal, boxWidth: 620, textScale: 1.5, title: { width: 163, line: 33 } })).toBe(true);
  });

  it('keeps a vertical title beside its books if it’s no taller than its own group', () => {
    const vertical = { ...normal, direction: 'vertical', title: { width: 18, line: 22 } } as const;
    const withTitle = (title: string, books: number, line = 22) =>
      titlesFitBeside({ ...vertical, groups: [...groups, { title, books: Array(books).fill(0) }], title: { width: 18, line } });
    // Two 46-point books have room for three characters, not four.
    expect(withTitle('歷史書', 2)).toBe(true);
    expect(withTitle('普通書信', 2)).toBe(false);
    expect(withTitle('普通書信', 8)).toBe(true);
    expect(withTitle('歷史書', 2, 26)).toBe(false);
    // A title that only another group has room for doesn't fit.
    expect(withTitle('詩歌智慧書', 1)).toBe(false);
  });

  it('keeps the books’ own words whole beside the panel', () => {
    expect(titlesFitBeside({ ...normal, book: { width: 192, line: 22 } })).toBe(true);
    expect(titlesFitBeside({ ...normal, book: { width: 194, line: 22 } })).toBe(false);
    // Beside a narrow vertical panel, there's more room.
    expect(
      titlesFitBeside({ ...normal, book: { width: 194, line: 22 }, direction: 'vertical', title: { width: 18, line: 22 } }),
    ).toBe(true);
  });

  it('waits until everything is measured', () => {
    expect(titlesFitBeside({ ...normal, boxWidth: 0, title: { width: 999, line: 22 } })).toBe(true);
    expect(titlesFitBeside({ ...normal, title: { width: 0, line: 0 } })).toBe(true);
    expect(titlesFitBeside({ ...normal, book: { width: 0, line: 0 }, title: { width: 999, line: 22 } })).toBe(true);
  });

  it.each<[SupportedLanguage, string, string[]]>([
    ['es', 'a word too wide', ['sapienciales', 'Libros']],
    ['zh', 'a title too tall', ['摩', '書']],
  ])('in %s, with %s, moves every title across the top, and back once they fit', async (language, _why, words) => {
    const { get, layOut, screen, style, titles } = await renderList({ language });
    const vertical = language === 'zh';
    const measured = textOf(getRenderedNodes({ toJSON: () => get('book-list-title-words').toJSON() })[0]).split('\n');
    expect(measured).toEqual(expect.arrayContaining(words));
    const measure = async (scale: number, boxWidth = 372) => {
      await layOut('book-group-law', { width: boxWidth, height: 230 });
      await layOut('book-list-book-words', { width: 110 * scale, height: 22 * scale });
      await layOut('book-list-title-words', {
        // Only the characters' height differs: a phone can enlarge it alone.
        width: vertical ? 18 : 108 * scale,
        height: measured.length * (vertical && scale > 1 ? 120 : 22 * scale),
      });
    };
    await measure(1);
    expect(titles()).toEqual({ beside: TITLED, across: [] });

    // Larger text.
    await measure(1.5);
    expect(titles()).toEqual({ beside: [], across: TITLED });
    // As normal text in a band the box's width, in full, at its full size.
    const band = screen.getByText(language === 'zh' ? '詩歌智慧書' : 'Libros poéticos y sapienciales');
    expect(band.props.numberOfLines).toBeUndefined();
    expect(StyleSheet.flatten(band.props.style)).toMatchObject({ fontSize: 17, lineHeight: 22 });
    expect(style('book-group-poetry').flexDirection).toBeUndefined();
    expect(style('book-group-band-poetry').backgroundColor).toBeTruthy();
    // A group of one book still has no title.
    expect(screen.queryByTestId('book-group-band-acts')).toBeNull();

    await measure(1);
    expect(titles()).toEqual({ beside: TITLED, across: [] });
    if (vertical) return;
    // A narrower window, and back.
    await measure(1, 300);
    expect(titles()).toEqual({ beside: [], across: TITLED });
    await measure(1);
    expect(titles()).toEqual({ beside: TITLED, across: [] });
  });

  it('narrows the padding for a word that still doesn’t fit across the top, and only there', async () => {
    const padding = (widest: number, beside = false) => getRowPadding({ beside, boxWidth: 382, widest });
    // 350 points between 16 at each end, 2 of them spare, and then down to 6:
    // with the box's 10-point margin, the 16 a name would have with no box.
    expect([100, 348, 349, 350, 360, 368, 369, 400].map((widest) => padding(widest))).toEqual([16, 16, 15, 15, 10, 6, 6, 6]);
    // Beside their books, every word fits as it is.
    expect(padding(400, true)).toBe(16);
  });

  it('centres the Testaments, larger than the names and titles, each word whole', async () => {
    const { layOut, screen } = await renderList({ language: 'es' });
    const heading = () =>
      StyleSheet.flatten(screen.getByText('Antiguo Testamento').props.style as TextStyle) ?? {};
    const full = heading().fontSize as number;
    expect(heading().textAlign).toBe('center');
    expect(full).toBeGreaterThan(17);
    await layOut('book-group-law', { width: 300, height: 230 });
    // "Testamento" is 330 points wide at its full size, and narrower as it shrinks.
    const layWords = async () => {
      for (const word of screen.getAllByTestId('word-measure', { includeHiddenElements: true })) {
        const { fontSize } = StyleSheet.flatten(word.props.style as TextStyle) ?? {};
        const width = (word.props.children === 'Testamento' ? 330 : 200) * ((fontSize as number) / full);
        await fireEvent(word, 'layout', { nativeEvent: { layout: { height: 24, width, x: 0, y: 0 } } });
      }
    };
    await layWords();
    await layWords();
    expect(heading().fontSize).toBeLessThan(full);
    expect((330 * (heading().fontSize as number)) / full).toBeLessThanOrEqual(298);
  });

  it('keeps the names, titles and check mark in line as it narrows, and goes back', async () => {
    const { layOut, screen, style, titles } = await renderList({ language: 'es' });
    const measure = async (title: number, word: number) => {
      await layOut('book-group-law', { width: 382, height: 230 });
      await layOut('book-list-title-words', { width: 300, height: 700 });
      await layOut('book-list-title-words-17', { width: title, height: 9000 });
      await layOut('book-list-book-words', { width: word, height: 3000 });
      const row = StyleSheet.flatten(screen.getByRole('button', { name: 'Salmos' }).props.style as ViewStyle) ?? {};
      expect(row.minHeight).toBeGreaterThanOrEqual(MIN_TAP_TARGET);
      expect(titles()).toEqual({ beside: [], across: TITLED });
      return [
        row.paddingHorizontal,
        style('book-list-check').marginEnd,
        style('book-group-band-law').paddingHorizontal,
      ];
    };
    // A name's word, then a title's.
    expect(await measure(100, 360)).toEqual([10, -10, 10]);
    expect(await measure(360, 300)).toEqual([10, -10, 10]);
    // Far too wide: the least padding, and no less.
    expect(await measure(100, 600)).toEqual([6, -6, 6]);
    // Everything fits with the usual padding again.
    expect(await measure(100, 300)).toEqual([16, -16, 16]);
  });

  it.each<[SupportedLanguage, SupportedLanguage]>([
    ['zh', 'zh'],
    ['zh-cn', 'zh-cn'],
    ['en', 'zh'],
  ])('in %s reading %s, moves the titles across the top rather than split a Chinese name', async (language, translationLanguage) => {
    const { get, layOut, titles } = await renderList({ language, translationLanguage });
    const words = textOf(getRenderedNodes({ toJSON: () => get('book-list-book-words').toJSON() })[0]).split('\n');
    expect(words).toContain(BIBLE_BOOK_NAMES['1TH'][translationLanguage]);
    // Its width at 260%, on a 360-point phone. 308 points are left across the box.
    await layOut('book-group-law', { width: 340, height: 600 });
    await layOut('book-list-title-words', { width: 47, height: 57 });
    await layOut('book-list-book-words', { width: 291, height: 57 * words.length });
    expect(titles()).toEqual({ beside: [], across: TITLED });
  });

  it('measures words out of sight, in a box with no height of its own', async () => {
    const { get, screen } = await renderList({ language: 'en', translationLanguage: 'zh' });
    const measure = getRenderedNodes(screen).find(({ children }) =>
      (children ?? []).some((child) => typeof child !== 'string' && (child as Node).props.testID === 'book-list-title-words'),
    )!;
    const style = StyleSheet.flatten(measure.props.style as ViewStyle);
    expect(style).toMatchObject({ opacity: 0, position: 'absolute', width: 4000 });
    // In a box 0 tall, a phone measures the words as 0 tall (#901).
    expect(style).not.toHaveProperty('height');
    expect(style).not.toHaveProperty('bottom');
    expect(measure.props).toMatchObject({ accessibilityElementsHidden: true, pointerEvents: 'none' });
    // One to a line, so the width is the widest word's. A Chinese name is one word.
    const words = (id: string) => textOf(getRenderedNodes({ toJSON: () => get(id).toJSON() })[0]).split('\n');
    expect(words('book-list-title-words')).toEqual(
      expect.arrayContaining(['Law', 'History', 'Poetry', 'and', 'Wisdom', 'Paul’s', 'Letters']),
    );
    expect(words('book-list-book-words')).toEqual(
      expect.arrayContaining(['Thessalonians)', '創世記', '帖撒羅尼迦前書']),
    );
    // As bold as the selected book, which is wider than the others.
    // Side by side, so a browser's hidden box isn't taller than its list.
    expect(style).toMatchObject({ flexDirection: 'row' });
    const bookWords = getRenderedNodes({ toJSON: () => get('book-list-book-words').toJSON() }).find(({ type }) => type === 'Text')!;
    expect(StyleSheet.flatten(bookWords.props.style as ViewStyle)).toMatchObject({ fontSize: 16, fontWeight: '700' });
  });
});

describe('titles across the top that shrink to keep their words whole (#866)', () => {
  // As a phone may draw them: not all enlarged alike, as Android 14 and later
  // enlarge small text more than large. Worked out from 17's, 13's would be 78.
  const UNEVEN = [102, 101, 99, 97, 95, 93, 91, 89, 87];
  const proportional = (width: number) => ACROSS_TITLE_SIZES.map((size) => (width * size) / 17);
  const sizeFor = (options: Partial<Parameters<typeof getAcrossTitleSize>[0]>) =>
    getAcrossTitleSize({ beside: false, boxWidth: 100, rowPadding: 6, widths: UNEVEN, ...options });

  it('can be each half point from 17 to 13, the current headings’ size', () => {
    expect(ACROSS_TITLE_SIZES).toEqual([17, 16.5, 16, 15.5, 15, 14.5, 14, 13.5, 13]);
  });

  it('shrink by no more than needed, by what each size measured, and never below 13', () => {
    // 14 points beside the box's 100, 2 of them spare, leave 86 for a word.
    const room = (extra: number) => sizeFor({ boxWidth: 100 + extra });
    expect([16, 15, 14, 11, 9, 5, 3, 1, 0, -50].map(room)).toEqual([17, 16.5, 16, 15.5, 15, 14, 13.5, 13, 13, 13]);
    for (let boxWidth = 80; boxWidth < 500; boxWidth += 1) {
      for (const widths of [UNEVEN, proportional(102), proportional(364), proportional(303)]) {
        const size = sizeFor({ boxWidth, widths });
        const index = ACROSS_TITLE_SIZES.indexOf(size);
        const fits = (at: number) => widths[at] <= boxWidth - 14;
        // Whole wherever the least size leaves room for it, and no smaller than needed.
        if (fits(8)) expect(fits(index)).toBe(true);
        else expect(size).toBe(13);
        if (index > 0) expect(fits(index - 1)).toBe(false);
      }
    }
  });

  it('never shrink beside the books, while the padding can still narrow, or until every size is measured', () => {
    expect(sizeFor({ boxWidth: 50 })).toBe(13);
    expect(sizeFor({ boxWidth: 50, beside: true })).toBe(17);
    expect(sizeFor({ boxWidth: 50, rowPadding: 7 })).toBe(17);
    expect(sizeFor({ boxWidth: 50, widths: UNEVEN.map((width, index) => (index === 4 ? 0 : width)) })).toBe(17);
    // The padding alone is enough, all the way down to its least.
    for (let widest = 300; widest <= 368; widest += 1) {
      const rowPadding = getRowPadding({ beside: false, boxWidth: 382, widest });
      expect(sizeFor({ boxWidth: 382, rowPadding, widths: proportional(widest) })).toBe(17);
    }
    expect(sizeFor({ boxWidth: 382, rowPadding: 6, widths: proportional(369) })).toBe(16.5);
  });

  type List = Awaited<ReturnType<typeof renderList>>;
  /** What the list draws: each title's size, line height, weight and text. */
  const bands = ({ get, screen }: List) =>
    TITLED.map((id) => {
      const text = getRenderedNodes({ toJSON: () => get(`book-group-band-${id}`).toJSON() }).find(({ type }) => type === 'Text')!;
      const { color, fontSize, fontWeight, lineHeight } = StyleSheet.flatten(text.props.style as TextStyle) ?? {};
      expect(text.props).not.toMatchObject({ allowFontScaling: false });
      expect(text.props.numberOfLines ?? text.props.adjustsFontSizeToFit).toBeUndefined();
      expect(screen.queryByTestId(`book-group-panel-${id}`, hidden)).toBeNull();
      return { color, fontSize, fontWeight, lineHeight, text: textOf(text) };
    });
  // As wide as its words are at each size: at 100% in the browser, times the phone's.
  const measureAt = async ({ layOut }: List, phone: number, boxWidth: number, title: number, book: number, chars: number) => {
    await layOut('book-group-law', { width: boxWidth, height: 800 });
    await layOut('book-list-book-words', { width: book * phone, height: 2000 * phone });
    await layOut('book-list-title-words', { width: chars * phone, height: 300 * phone });
    for (const size of ACROSS_TITLE_SIZES) {
      await layOut(`book-list-title-words-${size}`, { width: (title * phone * size) / 17, height: 300 * phone });
    }
  };

  // The real titles: their widest word at 100%, the widest of the names', and
  // a vertical title's character, as measured in a browser.
  it.each<[SupportedLanguage, string, number, number, number, number, number, number]>([
    ['es', 'sapienciales', 102, 122, 102, 355, 15.5, 20.06],
    ['es', 'sapienciales', 102, 122, 102, 300, 13, 16.82],
    ['zh', '詩歌智慧書', 85, 112, 18, 300, 16, 20.71],
    ['zh-cn', '诗歌智慧书', 85, 112, 18, 300, 16, 20.71],
    ['en', 'Prophets', 69, 113, 69, 355, 17, 22],
  ])('in %s, all share one size at 357% where %s doesn’t fit at 17', async (language, widest, title, book, chars, boxWidth, size, lineHeight) => {
    const theme = getAppTheme(false);
    const list = await renderList({ language, sheet: theme.colors.floatingSurface, theme });
    const hiddenWords = (id: string) =>
      textOf(getRenderedNodes({ toJSON: () => list.get(id).toJSON() }).find(({ type }) => type === 'Text')!).split('\n');
    const real = new Set(BIBLE_SECTIONS.filter(({ books }) => books.length > 1).flatMap(({ name }) => name[language].split(' ')));
    for (const each of ACROSS_TITLE_SIZES) {
      // Every word of the real titles, at that size, bold, as it would be drawn.
      expect(new Set(hiddenWords(`book-list-title-words-${each}`))).toEqual(real);
      const text = getRenderedNodes({ toJSON: () => list.get(`book-list-title-words-${each}`).toJSON() }).find(({ type }) => type === 'Text')!;
      const { fontSize, fontWeight } = StyleSheet.flatten(text.props.style as TextStyle) ?? {};
      expect([fontSize, fontWeight]).toEqual([each, '700']);
    }
    expect(real).toContain(widest);
    const spokenBefore = getSpoken(list.screen);

    await measureAt(list, 3.571, boxWidth, title, book, chars);
    const drawn = bands(list);
    expect(drawn.map(({ text }) => text)).toEqual(
      BIBLE_SECTIONS.filter(({ books }) => books.length > 1).map(({ name }) => name[language]),
    );
    expect(new Set(drawn.map((each) => JSON.stringify([each.fontSize, each.fontWeight, each.lineHeight, each.color]))).size).toBe(1);
    expect(drawn[0]).toMatchObject({ fontSize: size, fontWeight: '700', lineHeight });
    expect(drawn[0].color).toBe(getBookListColors(theme, theme.colors.floatingSurface).title);
    // Only they shrink: a book's name keeps its size, and screen readers hear the same.
    const name = list.screen.getByText(BIBLE_BOOK_NAMES.PRO[language], hidden);
    expect(StyleSheet.flatten(name.props.style as TextStyle)).toMatchObject({ fontSize: 16, lineHeight: 22 });
    expect(getSpoken(list.screen)).toEqual(spokenBefore);
  });

  it('grow back in a wider window or at a smaller text size, and the same sizes never change what’s measured', async () => {
    const list = await renderList({ language: 'es' });
    const hiddenTexts = () =>
      ['book-words', 'title-words', ...ACROSS_TITLE_SIZES.map((size) => `title-words-${size}`)].map((id) => {
        const text = getRenderedNodes({ toJSON: () => list.get(`book-list-${id}`).toJSON() }).find(({ type }) => type === 'Text')!;
        return [textOf(text), StyleSheet.flatten(text.props.style as TextStyle), list.style(`book-list-${id}`)];
      });
    const before = hiddenTexts();
    const size = () => [...new Set(bands(list).map(({ fontSize }) => fontSize))];
    const at = async (phone: number, boxWidth: number) => measureAt(list, phone, boxWidth, 102, 122, 102);
    await at(3.571, 300);
    expect(size()).toEqual([13]);
    // Rotated, and back, and back to the first width again: the same each time.
    await at(3.571, 852);
    expect(size()).toEqual([17]);
    await at(3.571, 355);
    expect(size()).toEqual([15.5]);
    await at(3.571, 300);
    expect(size()).toEqual([13]);
    await at(3.571, 300);
    expect(size()).toEqual([13]);
    // A smaller text size, and then one that fits beside the books.
    await at(2.6, 355);
    expect(size()).toEqual([17]);
    await at(1, 372);
    expect(list.titles()).toEqual({ beside: TITLED, across: [] });
    // Nothing that's measured changed with where the titles went or their size.
    expect(hiddenTexts()).toEqual(before);
  });

  it('follow the app’s own text size, down to 13 points at 100%', async () => {
    const list = await renderList({ language: 'es', textScale: 1.2 });
    await measureAt(list, 2.643 * 1.2, 300, 102, 122, 102);
    expect(new Set(bands(list).map(({ fontSize }) => fontSize))).toEqual(new Set([18]));
    await measureAt(list, 2.643 * 1.2, 200, 102, 122, 102);
    expect(new Set(bands(list).map(({ fontSize }) => fontSize))).toEqual(new Set([15.6]));
  });
});

describe('where the titles go before the list is first drawn (#866)', () => {
  // With no layout event: those come later, once JavaScript is free (#888).
  type Sizes = Readonly<Record<string, readonly [width: number, height: number]>>;
  const measureAs = (sizes: Sizes) =>
    jest.spyOn(View.prototype as any, 'measure').mockImplementation(function (this: unknown, ...args: unknown[]) {
      const [width, height] = sizes[(this as { props: { testID?: string } }).props.testID ?? ''] ?? [0, 0];
      (args[0] as (...size: number[]) => void)(0, 0, width, height, 0, 0);
    });
  // It's React Native's own mock, not a spy, so restoreMocks would leave it.
  afterEach(() => {
    (View.prototype as any).measure.mockReset();
  });
  const wide: Sizes = { 'book-list-title-words': [300, 330], 'book-list-book-words': [120, 1500], 'book-group-law': [372, 230] };

  it('is measured on a phone, and so is their size', async () => {
    const atSizes = (width: number) =>
      Object.fromEntries(ACROSS_TITLE_SIZES.map((size) => [`book-list-title-words-${size}`, [(width * size) / 17, 300] as const]));
    measureAs({ ...wide, ...atSizes(400) });
    const { get } = await renderList({ language: 'es' });
    const band = getRenderedNodes({ toJSON: () => get('book-group-band-law').toJSON() }).find(({ type }) => type === 'Text')!;
    // 360 points beside the least padding, less 2 spare, for a word 400 wide at 17.
    expect(StyleSheet.flatten(band.props.style as TextStyle)).toMatchObject({ fontSize: 15 });
    measureAs(wide);
    expect((await renderList({ language: 'es' })).titles()).toEqual({ beside: [], across: TITLED });
    measureAs({ ...wide, 'book-list-title-words': [100, 330] });
    expect((await renderList({ language: 'es' })).titles()).toEqual({ beside: TITLED, across: [] });
  });

  it('is beside their books if a phone can’t measure them yet, until a layout event does', async () => {
    measureAs({ ...wide, 'book-list-title-words': [0, 0] });
    const { layOut, titles } = await renderList({ language: 'es' });
    expect(titles()).toEqual({ beside: TITLED, across: [] });
    await layOut('book-list-title-words', { width: 300, height: 330 });
    expect(titles()).toEqual({ beside: [], across: TITLED });
  });

  it('keeps what it measured if a phone then can’t, as when the text size changes', async () => {
    let setTextScale: (textScale: TextScale) => void = () => undefined;
    const books = Object.entries(BIBLE_BOOK_NAMES).map(([id, names]) => ({ id, name: names.es }));
    const List = () => {
      const [textScale, set] = useState<TextScale>(1);
      setTextScale = set;
      return createElement(BibleBookList<(typeof books)[number]>, {
        books,
        language: 'es',
        onSelect: jest.fn(),
        selectedId: 'PSA',
        textScale,
        translationLanguage: 'es',
      });
    };
    const measure = measureAs(wide);
    const screen = await renderWithPreferences(createElement(List), { language: 'es' });
    const across = () => TITLED.filter((id) => screen.queryByTestId(`book-group-band-${id}`, hidden));
    expect(across()).toEqual(TITLED);

    // Nothing has changed that a layout event would report.
    measureAs({});
    const calls = measure.mock.calls.length;
    await act(() => setTextScale(1.05));
    expect(measure.mock.calls.length).toBeGreaterThan(calls);
    expect(across()).toEqual(TITLED);
  });

  it('waits for a layout event in a browser, which measures only later', async () => {
    jest.replaceProperty(Platform, 'OS', 'web');
    const measure = measureAs(wide);
    const { layOut, titles } = await renderList({ language: 'es' });
    expect(measure).not.toHaveBeenCalled();
    expect(titles()).toEqual({ beside: TITLED, across: [] });
    for (const [testID, [width, height]] of Object.entries(wide)) await layOut(testID, { width, height });
    expect(titles()).toEqual({ beside: [], across: TITLED });
  });
});

describe('a long group’s title (#866)', () => {
  // Paul's Letters: 13 books of 46 points, with an 80-point title, in a sheet
  // at half height.
  const group = { top: 2000, height: 598, title: 80, viewport: 330 };
  const at = (offset: number) => getTitleShift({ ...group, offset });
  const FURTHEST = (598 - 80) / 2;
  // Where the title's middle is in the part of the panel that shows.
  const middle = (offset: number) => group.top + group.height / 2 + at(offset) - offset;

  it('stays in the middle of what shows of its panel, from its start to its end', () => {
    // At its start, with its first 330 points showing.
    expect(at(2000)).toBe(165 - 299);
    expect(middle(2000)).toBe(165);
    // In its middle, with the panel off both ends.
    expect(at(2134)).toBe(0);
    expect(middle(2100)).toBe(165);
    expect(middle(2200)).toBe(165);
    // At its end, with its last 330 points showing, and then its last 100.
    expect(at(2268)).toBe(299 - 165);
    expect(middle(2268)).toBe(165);
    expect(middle(2498)).toBe(50);
  });

  it('shows whole while enough of its panel does, and never leaves it', () => {
    for (let offset = 1500; offset <= 2800; offset += 1) {
      const shift = at(offset);
      expect(Math.abs(shift)).toBeLessThanOrEqual(FURTHEST);
      const titleTop = group.top + group.height / 2 + shift - group.title / 2;
      const shown = Math.min(group.top + group.height, offset + group.viewport) - Math.max(group.top, offset);
      if (shown < group.title) continue;
      expect(titleTop).toBeGreaterThanOrEqual(offset);
      expect(titleTop + group.title).toBeLessThanOrEqual(offset + group.viewport);
    }
    // Off the bottom, it waits at its panel's top, and off the top, at its foot.
    expect([at(0), at(5000)]).toEqual([-FURTHEST, FURTHEST]);
  });

  it('stays in the middle of a group that all shows, or that it fills, or before it’s measured', () => {
    expect(getTitleShift({ ...group, height: 184, offset: 1900 })).toBe(0);
    expect(getTitleShift({ ...group, title: 598, offset: 2200 })).toBe(0);
    expect(getTitleShift({ ...group, title: 700, offset: 2500 })).toBe(0);
    expect(getTitleShift({ ...group, title: 0, offset: 2500 })).toBe(0);
    expect(getTitleShift({ ...group, viewport: 0, offset: 2500 })).toBe(0);
  });

  const layOutPaulsLetters = async (list: Awaited<ReturnType<typeof renderList>>) => {
    await list.layOut('book-group-pauls-letters', { y: 2000, width: 372, height: 598 });
    await list.layOut('book-group-title-pauls-letters', { width: 129, height: 80 });
    await list.layOut('book-list', { width: 392, height: 330 });
  };

  it('is in the right place as soon as the sheet opens part of the way down, before anyone scrolls', async () => {
    const list = await renderList({ selectedId: 'PHM' });
    // Opening at Philemon: the list's own scroll to it, with no drag, comes
    // before or after the layout.
    await list.scrollTo(2268);
    await layOutPaulsLetters(list);
    expect(list.shift('pauls-letters')).toBe(134);

    const other = await renderList({ selectedId: 'PHM' });
    await layOutPaulsLetters(other);
    expect(other.shift('pauls-letters')).toBe(-FURTHEST);
    await other.scrollTo(2268);
    expect(other.shift('pauls-letters')).toBe(134);
  });

  it('moves only by a transform as the list scrolls or the sheet resizes, so no row moves', async () => {
    const list = await renderList();
    await layOutPaulsLetters(list);
    const rest = () => {
      const { transform: _transform, ...others } = list.style('book-group-title-pauls-letters');
      return [others, list.style('book-group-pauls-letters'), list.style('book-group-panel-pauls-letters')];
    };
    const before = rest();
    const shifts: number[] = [];
    for (const offset of [2000, 2134, 2268, 5000]) {
      await list.scrollTo(offset);
      shifts.push(list.shift('pauls-letters'));
      expect(rest()).toEqual(before);
    }
    expect(shifts).toEqual([-134, 0, 134, FURTHEST]);

    // The sheet expanded, and a late scroll event with its old height (#888).
    await list.scrollTo(2000);
    await list.layOut('book-list', { width: 392, height: 500 });
    expect(list.shift('pauls-letters')).toBe(250 - 299);
    await list.scrollTo(2000, 330);
    expect(list.shift('pauls-letters')).toBe(250 - 299);
  });
});

describe('the book list opens at the current book (#866)', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  const inner = {};
  // Where the current book's view is in the list: from as far above its
  // 46-point row as the ⌄ covers to as far below it.
  const openAt = async (selectedId: string, rowTop: number) => {
    jest.spyOn(ScrollView.prototype as any, 'getInnerViewRef').mockReturnValue(inner);
    const scrollTo = jest.spyOn(ScrollView.prototype, 'scrollTo').mockImplementation(() => undefined);
    let top = rowTop;
    const measureLayout = jest
      .spyOn(View.prototype as any, 'measureLayout')
      .mockImplementation((...args: unknown[]) =>
        (args[1] as (x: number, y: number, width: number, height: number) => void)(0, top - MIN_TAP_TARGET, 227, 46 + 2 * MIN_TAP_TARGET),
      );
    const list = await renderList({ selectedId });
    const settle = () => act(() => jest.advanceTimersByTimeAsync(200));
    const layOut = async (content = 3600, viewport = 330) => {
      await list.layOut('book-list', { width: 392, height: viewport });
      await fireEvent(list.get('book-list'), 'contentSizeChange', 392, content);
      await list.layOut('book-list-current', { width: 227, height: 134 });
      await settle();
    };
    return { ...list, layOutAndSettle: layOut, measureLayout, moveRow: (to: number) => (top = to), scrollTo, scrollBy: list.scrollTo, settle };
  };

  it.each([
    ['PSA', 1000],
    ['PHM', 2552],
  ])('%s, in the middle', async (selectedId, rowTop) => {
    const list = await openAt(selectedId, rowTop);
    await list.layOutAndSettle();
    expect(list.measureLayout).toHaveBeenCalledWith(inner, expect.any(Function), expect.any(Function));
    expect(list.scrollTo).toHaveBeenLastCalledWith({ animated: false, y: rowTop + 23 - 165 });
  });

  it('even one that shows from the top, but under the ⌄ (#794)', async () => {
    // Its row ends 10 points above the sheet's foot, under the ⌄.
    const under = await openAt('1SA', 274);
    await under.layOutAndSettle();
    expect(under.scrollTo).toHaveBeenLastCalledWith({ animated: false, y: 132 });
  });

  it('and stays at the top for one that’s clear of the ⌄ there', async () => {
    const clear = await openAt('EXO', 100);
    await clear.layOutAndSettle();
    expect(clear.scrollTo).not.toHaveBeenCalled();
  });

  it('marks only the current book’s row to scroll to', async () => {
    const { screen, style } = await renderList({ selectedId: 'PHM' });
    expect(screen.getAllByTestId('book-list-current', hidden)).toHaveLength(1);
    expect(style('book-list-current')).toMatchObject({ bottom: -MIN_TAP_TARGET, position: 'absolute', top: -MIN_TAP_TARGET });
    const row = getRenderedNodes(screen).find(({ props }) => props.accessibilityLabel === 'Philemon')!;
    expect((row.children as Node[])[0].props.testID).toBe('book-list-current');
  });

  it('and returns to it at a new width, even if a late scroll event brings back the list’s old heights (#888)', async () => {
    const list = await openAt('PSA', 1000);
    await list.layOutAndSettle();
    const calls = list.scrollTo.mock.calls.length;
    // At a new width names wrap differently, so the rows above it move. The
    // heights the late event brings hide that. The row's new width doesn't.
    list.moveRow(900);
    await list.scrollBy(858);
    await list.layOut('book-list-current', { width: 100, height: 134 });
    await list.settle();
    expect(list.scrollTo).toHaveBeenCalledTimes(calls + 1);
    expect(list.scrollTo).toHaveBeenLastCalledWith({ animated: false, y: 900 + 23 - 165 });
  });

  it('and returns to it when the titles move across the top, unless the member has scrolled', async () => {
    const list = await openAt('PSA', 1000);
    await list.layOutAndSettle();
    const moveTitles = async (width: number) => {
      await list.layOut('book-group-law', { width: 372, height: 230 });
      await list.layOut('book-list-book-words', { width: 120, height: 22 });
      await list.layOut('book-list-title-words', { width, height: 22 });
    };
    await moveTitles(300);
    expect(list.titles().across).toEqual(TITLED);

    // Each title above the book now takes up a line of its own.
    list.moveRow(1126);
    await list.layOutAndSettle(3936);
    expect(list.scrollTo).toHaveBeenLastCalledWith({ animated: false, y: 1126 + 23 - 165 });

    // Their size, if it's measured later: the titles are shorter, so it returns again.
    for (const size of ACROSS_TITLE_SIZES) {
      await list.layOut(`book-list-title-words-${size}`, { width: (400 * size) / 17, height: 300 });
    }
    const band = getRenderedNodes({ toJSON: () => list.get('book-group-band-law').toJSON() }).find(({ type }) => type === 'Text')!;
    expect((StyleSheet.flatten(band.props.style as TextStyle) ?? {}).fontSize).toBeLessThan(17);
    list.moveRow(1100);
    await list.layOutAndSettle(3850);
    expect(list.scrollTo).toHaveBeenLastCalledWith({ animated: false, y: 1100 + 23 - 165 });

    const calls = list.scrollTo.mock.calls.length;
    await fireEvent(list.get('book-list'), 'scrollBeginDrag', { nativeEvent: {} });
    // Once the member has scrolled, neither brings it back.
    for (const size of ACROSS_TITLE_SIZES) {
      await list.layOut(`book-list-title-words-${size}`, { width: (300 * size) / 17, height: 300 });
    }
    list.moveRow(1126);
    await list.layOutAndSettle(3936);
    expect(list.scrollTo).toHaveBeenCalledTimes(calls);
    await moveTitles(100);
    expect(list.titles().beside).toEqual(TITLED);
    list.moveRow(1000);
    await list.layOutAndSettle();
    expect(list.scrollTo).toHaveBeenCalledTimes(calls);
  });
});

describe('the Bible’s other lists (#866)', () => {
  const bible = readFileSync('app/(tabs)/bible/index.tsx', 'utf8');
  const list = bible.slice(bible.indexOf('<PopupFlatList<(typeof'), bible.indexOf('</AppSheet>', bible.indexOf('<PopupFlatList<(typeof')));

  it('are still a list of rows, with a check mark at each one’s end', () => {
    expect(bible.match(/<BibleBookList\b/g)).toHaveLength(1);
    expect(list).toContain('selectedIndex={selectionRows.findIndex(isCurrentSelection)}');
    expect(list).toContain('getPickerItemName(');
    expect(list).toContain('getTranslationLabel(item)');
    expect(list).toContain('style={styles.pressRow}');
    // After the names, which fill the rest of the row.
    expect(list.lastIndexOf('name="check"')).toBeGreaterThan(list.lastIndexOf('style={styles.pressRowNames}'));
    expect(bible).toMatch(/pressRowText: \{\s*flex: 1,/);
    expect(bible).toMatch(/pressRowNames: \{\s*flex: 1,/);
    expect(bible).toMatch(/pressRow: \{\s*width: '100%',\s*minHeight: 44,\s*paddingHorizontal: 16,/);
  });

  it('leave the groups to the book list, and Offline Bible Audio’s sections as they were', () => {
    expect(list).not.toMatch(/BookGroup|BookListGroup|getBookListColors/);
    expect(readFileSync('components/OfflineBibleAudio.tsx', 'utf8')).not.toContain('BibleBookList');
  });

  it('keep choosing a book as it was: at its first chapter, with the audio still playing', () => {
    const start = bible.indexOf('<BibleBookList');
    const choose = bible.slice(start, bible.indexOf('/>', start));
    for (const step of [
      'if (isPlaying) setShouldAutoPlay(true);',
      'forgetPendingScrolls();',
      'setBook(nextBook);',
      'setChapterNum(1);',
      'closeModal();',
    ]) {
      expect(choose).toContain(step);
    }
  });
});
