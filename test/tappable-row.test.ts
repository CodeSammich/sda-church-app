import { DIMMED_OPACITY } from '@/components/BulletinHymnSheet';
import {
  getTappableRowColors,
  getUnbreakableWords,
  IconTextRow,
  type IconTextLine,
  TAPPABLE_ROW_MIN_HEIGHT,
  TappableRow,
} from '@/components/TappableRow';
import { CONTRAST_HIGH, CONTRAST_STANDARD, getAppTheme } from '@/constants/Themes';
import type { TextScale } from '@/constants/AppPreferences';
import { act, fireEvent, type RenderResult } from '@testing-library/react-native';
import { createElement } from 'react';
import { StyleSheet, Text } from 'react-native';
import { renderWithPreferences } from './helpers/render-preferences';
import { getRenderedNodes } from './helpers/sheets';

// The rows that take the place of the bulletin's big buttons (#757).

type Channels = [number, number, number];
const channels = (hex: string) =>
  hex
    .slice(1)
    .match(/.{2}/g)!
    .map((channel) => parseInt(channel, 16)) as Channels;
const luminance = (colour: Channels) => {
  const [red, green, blue] = colour
    .map((channel) => channel / 255)
    .map((channel) => (channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4));
  return red * 0.2126 + green * 0.7152 + blue * 0.0722;
};
/** How `foreground` contrasts with `background`, drawn at `opacity` on it. */
const contrastRatio = (foreground: string, background: string, opacity = 1) => {
  const under = channels(background);
  const drawn = channels(foreground).map((channel, index) => channel * opacity + under[index] * (1 - opacity));
  const [lighter, darker] = [luminance(drawn as Channels), luminance(under)].sort((a, b) => b - a);
  return (lighter + 0.05) / (darker + 0.05);
};

describe.each([
  ['light', 'high', false, CONTRAST_HIGH],
  ['light', 'standard', false, CONTRAST_STANDARD],
  ['dark', 'high', true, CONTRAST_HIGH],
  ['dark', 'standard', true, CONTRAST_STANDARD],
] as const)('in the %s theme, %s contrast', (_theme, _contrast, dark, contrast) => {
  const theme = getAppTheme(dark, false, 1, contrast);
  const row = getTappableRowColors(theme);
  const { bulletinSurface, floatingSurface, onTertiaryContainer, tertiaryContainer } = theme.colors;

  it('shows the icon and the › at 3:1 or more, on the page and on the hymn sheet', () => {
    expect(contrastRatio(row.icon, row.iconCircle)).toBeGreaterThanOrEqual(3);
    for (const surface of [bulletinSurface, floatingSurface]) {
      // The icon against the page too: its circle is only a shade off it.
      expect(contrastRatio(row.icon, surface)).toBeGreaterThanOrEqual(3);
      expect(contrastRatio(row.chevron, surface)).toBeGreaterThanOrEqual(3);
      expect(contrastRatio(row.text, surface)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(row.note, surface)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("keeps the item's words out of the headings' colour, and the › in it", () => {
    expect(row.text).toBe(theme.colors.onSurface);
    expect(row.text).not.toBe(theme.colors.primary);
    expect(row.chevron).toBe(theme.colors.primary);
  });

  it("can still be read offline: a dimmed choice's name, and why it's dimmed", () => {
    expect(contrastRatio(row.text, floatingSurface, DIMMED_OPACITY)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(onTertiaryContainer, tertiaryContainer)).toBeGreaterThanOrEqual(4.5);
  });
});

describe('what a line never breaks inside', () => {
  it('is a word, a number or a reference, and one Chinese character for all of them', () => {
    expect(getUnbreakableWords('12. Joyful, Joyful, We Adore Thee')).toEqual([
      '12.',
      'Joyful,',
      'We',
      'Adore',
      'Thee',
    ]);
    expect(getUnbreakableWords('詩篇 46:1-3')).toEqual(['46:1-3', '詩']);
    expect(getUnbreakableWords('')).toEqual([]);
  });
});

// The sizes the phone would report for the words and the row, in points.
const layOut = async (
  screen: RenderResult,
  { rowWidth, words }: { rowWidth: number; words: readonly { width: number; lineHeight: number }[] },
) => {
  const measured = screen.getAllByTestId('icon-text-row-words', { includeHiddenElements: true });
  for (const [index, { width, lineHeight }] of words.entries()) {
    const count = String(measured[index].props.children).split('\n').length;
    await fireEvent(measured[index], 'layout', {
      nativeEvent: { layout: { x: 0, y: 0, width, height: lineHeight * count } },
    });
  }
  let row = measured[0].parent;
  while (row && !row.props.onLayout) row = row.parent;
  await fireEvent(row!, 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: rowWidth, height: 60 } } });
};

describe('an icon, words, and an icon at the end', () => {
  const icons: { leading: number[]; trailing: number[] } = { leading: [], trailing: [] };
  const show = (textScale: TextScale, lines: readonly [IconTextLine, ...IconTextLine[]], alongside?: IconTextLine[]) => {
    icons.leading = [];
    icons.trailing = [];
    return renderWithPreferences(
      createElement(IconTextRow, {
        alongside,
        lines,
        leadingSize: 26,
        leading: (size: number) => {
          icons.leading.push(size);
          return createElement(Text, null, 'icon');
        },
        trailing: (size: number) => {
          icons.trailing.push(size);
          return createElement(Text, null, '›');
        },
      }),
      { textScale, theme: getAppTheme(false, false, textScale) },
    );
  };
  const line = (text: string): IconTextLine => ({ text, variant: 'bodyMedium', color: '#1A1A1A' });
  // In what order the icons and the words come.
  const order = (screen: RenderResult) =>
    getRenderedNodes(screen)
      .filter((node) => node.type === 'Text' && node.props.testID !== 'icon-text-row-words')
      .map((node) => String(node.children?.[0]));

  it.each([
    [1, 20, 26, 22],
    [1.25, 25, 33, 28],
    [1.5, 30, 39, 33],
    [2, 40, 52, 44],
  ] as const)('at %dx, grows both icons as the words grow', async (textScale, lineHeight, icon, chevron) => {
    const screen = await show(textScale, [line('Psalms 46:1-3')]);
    await layOut(screen, { rowWidth: 320, words: [{ width: 60, lineHeight }] });
    expect(icons.leading.at(-1)).toBe(icon);
    expect(icons.trailing.at(-1)).toBe(chevron);
  });

  it("follows the words as drawn, not the phone's text size, which Android doesn't apply evenly", async () => {
    // Android's largest font at the app's 200%: a 40-point line drawn at 48,
    // not 80.
    const screen = await show(2, [line('Psalms 46:1-3')]);
    await layOut(screen, { rowWidth: 320, words: [{ width: 60, lineHeight: 48 }] });
    expect(icons.leading.at(-1)).toBe(Math.round(26 * 2 * 1.2));
    expect(icons.trailing.at(-1)).toBe(Math.round(22 * 2 * 1.2));
  });

  it('lines both icons up with the middle of the first line', async () => {
    const screen = await show(1.25, [line('12. Joyful, Joyful, We Adore Thee')]);
    await layOut(screen, { rowWidth: 320, words: [{ width: 60, lineHeight: 25 }] });
    const heights = ['icon', '›'].map(
      (icon) => StyleSheet.flatten(screen.getByText(icon).parent!.props.style).height,
    );
    const words = StyleSheet.flatten(screen.getByText(/^12\. Joyful/).parent!.props.style);
    // Each icon is in the middle of a box this tall, level with the words'
    // first line, 25 points tall, below this padding.
    expect(heights).toEqual([33, 33]);
    expect(words.paddingTop + 25 / 2).toBe(33 / 2);
  });

  it('keeps the words beside the icons until a word has no room, then puts them underneath', async () => {
    const lines = [line('1 Tesalonicenses 5:16-18')] as const;
    // At 200%, 320 points less the icons (52 and 44) and two gaps of 10.
    const room = 320 - 52 - 44 - 20;
    const beside = await show(2, lines);
    await layOut(beside, { rowWidth: 320, words: [{ width: room - 2, lineHeight: 40 }] });
    expect(order(beside)).toEqual(['icon', '1 Tesalonicenses 5:16-18', '›']);
    await act(async () => beside.unmount());

    // A word exactly as wide as its line broke on Android, so two points are spare.
    const under = await show(2, lines);
    await layOut(under, { rowWidth: 320, words: [{ width: room - 1, lineHeight: 40 }] });
    expect(order(under)).toEqual(['icon', '›', '1 Tesalonicenses 5:16-18']);
    // The whole width, with nothing pushing the words down.
    const words = StyleSheet.flatten(under.getByText(/^1 Tesalonicenses/).parent!.props.style);
    expect(words.flex).toBeUndefined();
    expect(words.paddingTop).toBeUndefined();
  });

  it('puts every row under its icons where they would leave the words under 60% of it', async () => {
    // On a 320-point phone at 200%, "694. Praise God, …" was a column of
    // single words, though each of them fitted.
    const words = [{ width: 110, lineHeight: 40 }];
    const narrow = await show(2, [line('694. Praise God, From Whom All Blessings')]);
    await layOut(narrow, { rowWidth: 254, words });
    expect(order(narrow)[1]).toBe('›');
    await act(async () => narrow.unmount());

    const wide = await show(2, [line('694. Praise God, From Whom All Blessings')]);
    await layOut(wide, { rowWidth: 318, words });
    expect(order(wide)[2]).toBe('›');
  });

  it('measures the words in a box with no height of its own, which would make them 0 tall on a phone', async () => {
    const screen = await show(2, [line('Psalms 46:1-3')]);
    const box = screen.getByTestId('icon-text-row-measure', { includeHiddenElements: true });
    for (const words of screen.getAllByTestId('icon-text-row-words', { includeHiddenElements: true })) {
      // Directly in the box, with nothing between them to limit their height.
      expect(words.parent).toBe(box);
    }
    const { height, maxHeight, bottom, opacity, position, width } = StyleSheet.flatten(box.props.style);
    expect([height, maxHeight, bottom]).toEqual([undefined, undefined, undefined]);
    expect({ opacity, position }).toEqual({ opacity: 0, position: 'absolute' });
    expect(width).toBeGreaterThanOrEqual(1000);
  });

  it('gives a list one layout: a long word in another row puts these words underneath too', async () => {
    const screen = await show(2, [line('Cantado')], [line('Acompañamiento')]);
    await layOut(screen, {
      rowWidth: 320,
      words: [
        { width: 100, lineHeight: 40 },
        { width: 230, lineHeight: 40 },
      ],
    });
    expect(order(screen)).toEqual(['icon', '›', 'Cantado']);
  });
});

describe('a tappable row', () => {
  const show = (props: Partial<Parameters<typeof TappableRow>[0]> = {}) =>
    renderWithPreferences(
      createElement(TappableRow, {
        accessibilityLabel: 'Hymn 12, Joyful, Joyful, We Adore Thee',
        icon: 'music-note',
        onPress: jest.fn(),
        text: '12. Joyful, Joyful, We Adore Thee',
        ...props,
      }),
      { theme: getAppTheme(false) },
    );

  it('is one button at least 48 points tall, with the whole row as its tap target', async () => {
    const onPress = jest.fn();
    const screen = await show({ onPress, accessibilityHint: 'Shows what you can open for this hymn' });
    const row = screen.getByRole('button', { name: 'Hymn 12, Joyful, Joyful, We Adore Thee' });
    expect(row).toHaveProp('accessibilityHint', 'Shows what you can open for this hymn');
    expect(TAPPABLE_ROW_MIN_HEIGHT).toBe(48);
    expect(StyleSheet.flatten(row.props.style).minHeight).toBe(48);
    expect(StyleSheet.flatten(row.props.style).height).toBeUndefined();
    await fireEvent.press(screen.getByText('12. Joyful, Joyful, We Adore Thee'));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it("draws its words in the page's own colour, no heavier than normal, and lets them wrap", async () => {
    const screen = await show({ text: '497. 讚美上帝' });
    const words = screen.getByText('497. 讚美上帝');
    const { color, fontWeight } = StyleSheet.flatten(words.props.style);
    expect(color).toBe(getAppTheme(false).colors.onSurface);
    expect(Number(fontWeight ?? 400)).toBeLessThanOrEqual(400);
    expect(words.props.numberOfLines).toBeUndefined();
  });

  it('reads its note out with it, and can be a link', async () => {
    const screen = await show({ accessibilityRole: 'link', note: 'No Chinese version' });
    expect(
      screen.getByRole('link', { name: 'Hymn 12, Joyful, Joyful, We Adore Thee, No Chinese version' }),
    ).toBeTruthy();
    expect(screen.getByText('No Chinese version')).toBeTruthy();
  });
});
