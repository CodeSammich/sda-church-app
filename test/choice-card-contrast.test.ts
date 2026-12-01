import { getChoiceCardColors } from '@/components/SettingChoices';
import { CONTRAST_HIGH, CONTRAST_STANDARD, getAppTheme } from '@/constants/Themes';

const luminance = (hex: string) => {
  const [r, g, b] = hex
    .slice(1)
    .match(/.{2}/g)!
    .map((channel) => parseInt(channel, 16) / 255)
    .map((channel) => (channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4));
  return r * 0.2126 + g * 0.7152 + b * 0.0722;
};
const ratio = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

// Language and theme choice cards on the sheet's surface (#867): the cards
// were the theme's own warm brown on night blue and looked muddy. Later, the
// whole sheet in night blue was too much blue, so now only the cards are.
describe.each([
  ['light', false, CONTRAST_HIGH],
  ['light', false, CONTRAST_STANDARD],
  ['dark', true, CONTRAST_HIGH],
  ['dark', true, CONTRAST_STANDARD],
] as const)('choice cards in the %s theme, %s contrast', (_name, isDark, contrast) => {
  const theme = getAppTheme(isDark, false, 1, contrast);
  const sheet = theme.colors.sheetSurface;

  it.each([false, true])('has a border and fill clear of the sheet (selected: %s)', (selected) => {
    const card = getChoiceCardColors(theme, selected, true);
    expect(ratio(card.border, sheet)).toBeGreaterThanOrEqual(3);
    expect(ratio(card.border, card.fill)).toBeGreaterThanOrEqual(3);
    expect(card.fill).not.toBe(sheet);
    expect(ratio(card.radio, card.fill)).toBeGreaterThanOrEqual(3);
  });

  it('reads its words on the card at 4.5:1', () => {
    for (const onSheet of [true, false]) {
      const { fill } = getChoiceCardColors(theme, false, onSheet);
      expect(ratio(theme.colors.onSurface, fill)).toBeGreaterThanOrEqual(4.5);
      expect(ratio(theme.colors.onSurfaceVariant, fill)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('shows the chosen card by its accent border, thicker, not by colour alone', () => {
    const on = getChoiceCardColors(theme, true);
    const off = getChoiceCardColors(theme, false);
    expect(on.border).toBe(theme.colors.primary);
    expect(on.border).not.toBe(off.border);
    expect(on.borderWidth).toBeGreaterThan(off.borderWidth);
  });
});

it('is night blue on a dark grey sheet in the dark theme’s high contrast, and only there', () => {
  const dark = getAppTheme(true, false, 1, CONTRAST_HIGH);
  expect([dark.colors.sheetSurface, getChoiceCardColors(dark, false, true).fill]).toEqual(['#242426', '#00405C']);
  // The bars, and setup's cards, keep their own.
  expect([dark.colors.floatingSurface, getChoiceCardColors(dark, false).fill]).toEqual(['#00405C', '#0B2C3D']);
  for (const [isDark, contrast] of [
    [false, CONTRAST_HIGH],
    [false, CONTRAST_STANDARD],
    [true, CONTRAST_STANDARD],
  ] as const) {
    const { colors } = getAppTheme(isDark, false, 1, contrast);
    expect([colors.sheetSurface, colors.sheetControl]).toEqual([colors.floatingSurface, colors.floatingSelected]);
  }
});

it('reads text and gold on the dark grey sheet more easily than on night blue', () => {
  const { colors } = getAppTheme(true, false, 1, CONTRAST_HIGH);
  for (const color of [colors.onSurface, colors.onSurfaceVariant, colors.primary]) {
    expect(ratio(color, colors.sheetSurface)).toBeGreaterThanOrEqual(4.5);
    expect(ratio(color, colors.sheetSurface)).toBeGreaterThan(ratio(color, colors.floatingSurface));
  }
});
