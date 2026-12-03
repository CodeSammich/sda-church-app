import { readFileSync } from 'node:fs';
import { labelsFitSideBySide, labelWordsFit } from '@/components/WrappingActionButton';
import { COUNTDOWN_DAY_SCALE, getContentWidth, getCountdownFontSize } from '@/constants/Layout';

// Home's verse card: 24 points each side, the buttons' row 16 more, and 12
// between the two buttons.
const heroRow = (windowWidth: number, scale: number) => getContentWidth(windowWidth, scale) - 2 * 24 - 2 * 16;

describe("the verse card's buttons (#385, #324)", () => {
  it('fit a label only where its longest word fits on one line of the button', () => {
    // Measured in the web build: "Share" is 58 points wide at 150%, and a
    // 114-point button leaves 50 for its label.
    expect(labelWordsFit('Share Verse', 114, 1.5)).toBe(false);
    expect(labelWordsFit('Share Verse', 142, 1.5)).toBe(true);
    // "Compartir" is 84 points at 125%, more than a 142-point button's 72.
    expect(labelWordsFit('Compartir', 142, 1.25)).toBe(false);
    expect(labelWordsFit('Compartir', 174, 1.25)).toBe(true);
  });

  it('count a Chinese label whole, and the icon at its size on screen (#797)', () => {
    // At 150% on a 411-point Pixel, each button was 159.5 points: less its
    // padding, border, gap, and 33-point icon, 84.5 for 分享經文, 84 points
    // wide. Counted as breakable anywhere, with a 22-point icon, it seemed to
    // fit, and broke as 分享經 / 文.
    expect(labelWordsFit('分享經文', 159.5, 1.5)).toBe(false);
    // With a row of its own it fits, as it does at 125%.
    expect(labelWordsFit('分享經文', 331, 1.5)).toBe(true);
    expect(labelWordsFit('分享經文', 146, 1.25)).toBe(true);
    // Between spaces, a run of Chinese is one word; a number beside it is another.
    expect(labelWordsFit('中文 505', 120, 1.5, 1)).toBe(true);
    // The icon follows the app's text size alone, not the phone's.
    expect(labelWordsFit('Share Verse', 142, 1.5, 1)).toBe(true);
    expect(labelWordsFit('Share Verse', 128, 1.5, 1.5)).toBe(false);
  });

  it.each([
    ['English at 150% in a 320-point iPad window', ['Share Verse', 'Read Verse'], 320, 1.5, false],
    ['English at 150% on a 375-point iPhone', ['Share Verse', 'Read Verse'], 375, 1.5, true],
    // With its 38.5-point icon, a 141.5-point button leaves 61 points for
    // "Share", which measures about 67 at 175%.
    ['English at 175% on a 375-point iPhone', ['Share Verse', 'Read Verse'], 375, 1.75, false],
    ['English at 175% on a 440-point iPhone', ['Share Verse', 'Read Verse'], 440, 1.75, true],
    ['Spanish at 125% on a 375-point iPhone', ['Compartir', 'Leer Versículo'], 375, 1.25, false],
    ['Spanish at 125% on a 440-point iPhone', ['Compartir', 'Leer Versículo'], 440, 1.25, true],
    ['Spanish at 150% on a 402-point iPhone', ['Compartir', 'Leer Versículo'], 402, 1.5, false],
    ['Chinese at 150% in a 320-point iPad window', ['分享經文', '查閱經文'], 320, 1.5, false],
    ['Chinese at 150% on the 384-point Android phone', ['分享經文', '查閱經文'], 384, 1.5, false],
    ['Chinese at 150% on a 411-point Pixel', ['分享經文', '查閱經文'], 411, 1.5, false],
    ['Chinese at 150% on a 440-point iPhone', ['分享經文', '查閱經文'], 440, 1.5, true],
    ['Chinese at 125% on the 384-point Android phone', ['分享經文', '查閱經文'], 384, 1.25, true],
    ['Simplified Chinese at 150% on a 411-point Pixel', ['分享经文', '查阅经文'], 411, 1.5, false],
    ['English at 150% on the 13-inch iPad, in the content column', ['Share Verse', 'Read Verse'], 1032, 1.5, true],
  ])('sit side by side for %s: %p', (_case, labels, width, scale, sideBySide) => {
    expect(labelsFitSideBySide(labels as string[], heroRow(width as number, scale as number), 12, scale as number)).toBe(
      sideBySide,
    );
  });

  it('stack on Home wherever they would not fit side by side, as well as at 2× text', () => {
    const home = readFileSync('app/(tabs)/index.tsx', 'utf8');
    expect(home).toMatch(/stackHeroActions =\s*effectiveTextScale >= 2 \|\|\s*!labelsFitSideBySide\(/);
    // The icons follow the app's text size, as AppIcon does.
    expect(home).toMatch(/HERO_ACTIONS_GAP,\s*effectiveTextScale,\s*textScale,\s*\);/);
    expect(home).toMatch(/HERO_SIDE_PADDING = 24;\s*const HERO_ACTIONS_PADDING = 16;\s*const HERO_ACTIONS_GAP = 12;/);
  });
});

describe("the Sabbath countdown's card (#593)", () => {
  const home = readFileSync('app/(tabs)/index.tsx', 'utf8');

  it('shows three lines, what it counts to, the timer, and the place, with no date', () => {
    const card = home.slice(home.indexOf('{/* Sabbath Countdown Widget */}'), home.indexOf('<View style={styles.grid}>'));
    expect(card.indexOf('labels.isSabbath : labels.sabbathStarts')).toBeLessThan(card.indexOf("countdown || '--:--:--'"));
    expect(card.indexOf("countdown.includes(days)")).toBeLessThan(card.indexOf('labels.locationDefault'));
    expect(card.indexOf("countdown || '--:--:--'")).toBeLessThan(card.indexOf('labels.locationDefault'));
    // The timer always has its own line, so nothing measures whether it fits
    // beside the words, and the date is gone: the timer already says when.
    expect(home).not.toMatch(/countdownFitsBeside|formatDisplayDate|timerRow|sabbathEnds/);
  });

  it('centres its three lines, like a clock', () => {
    const card = home.slice(home.indexOf('{/* Sabbath Countdown Widget */}'), home.indexOf('<View style={styles.grid}>'));
    expect(card.match(/textAlign: 'center'/g)).toHaveLength(2);
    expect(home).toMatch(/timerValueSubtle: \{[^}]*textAlign: 'center',/);
    expect(card).toContain('fontSize: countdownFontSize,');
    // The phone's text size applies on top, so it's divided out first.
    expect(home).toMatch(/getCountdownFontSize\(getContentWidth\(windowWidth, effectiveTextScale\), effectiveTextScale, days\) \/ fontScale;/);
  });

  it.each([
    ['100% on a 390-point iPhone', 390, 1, 22],
    ['150% on a 390-point iPhone', 390, 1.5, 33],
    ['150% on the 13-inch iPad', 1032, 1.5, 33],
  ])('sizes the timer 22 points a step at %s', (_case, width, scale, size) => {
    expect(getCountdownFontSize(getContentWidth(width, scale), scale)).toBe(size);
  });

  it.each([
    ['200% on a 375-point iPhone', 375, 2],
    ["the iPhone's largest text, 3.2×, on a 375-point iPhone", 375, 3.2],
    ['150% in a 320-point iPad window', 320, 1.5],
  ])('keeps the widest timer, "6d 23:59:59", on one line at %s', (_case, width, scale) => {
    const contentWidth = getContentWidth(width, scale);
    expect(11 * 0.6 * getCountdownFontSize(contentWidth, scale)).toBeLessThanOrEqual(contentWidth - 2 * 20 - 2 * 16);
  });

  it.each([
    ['200% on a 375-point iPhone', 375, 2],
    ["the iPhone's largest text, 3.2×, on a 375-point iPhone", 375, 3.2],
    ['150% in a 320-point iPad window', 320, 1.5],
  ])('keeps the widest Chinese timer, "6天 23:59:59", on one line at %s (#799)', (_case, width, scale) => {
    const contentWidth = getContentWidth(width, scale);
    // 天 is a full em at COUNTDOWN_DAY_SCALE of the size, and the other ten
    // characters are 0.6 em each.
    const drawn = (10 * 0.6 + COUNTDOWN_DAY_SCALE) * getCountdownFontSize(contentWidth, scale, '天');
    expect(drawn).toBeLessThanOrEqual(contentWidth - 2 * 20 - 2 * 16 + 1e-9);
    // No smaller than the English one where both have room.
    expect(getCountdownFontSize(1032, 1, '天')).toBe(getCountdownFontSize(1032, 1));
  });

  it("draws 天 as the days' unit: smaller, lighter and grey, set off from the number", () => {
    const card = home.slice(home.indexOf('{/* Sabbath Countdown Widget */}'), home.indexOf('<View style={styles.grid}>'));
    expect(COUNTDOWN_DAY_SCALE).toBeLessThanOrEqual(0.7);
    expect(card).toContain("{days === '天' && countdown.includes(days) ? (");
    const unit = card.slice(card.indexOf('<NativeText'), card.indexOf('</NativeText>'));
    expect(unit).toContain('fontSize: countdownFontSize * COUNTDOWN_DAY_SCALE');
    expect(unit).toContain("fontWeight: 'normal'");
    expect(unit).toContain('color: theme.colors.secondary');
    // A thin space before 天, and the space after it at 天's size.
    expect(unit).toContain('{`\\u2009${days} `}');
    expect(card).toContain('countdown.slice(countdown.indexOf(days) + days.length).trimStart()');
  });

  it('counts days with 天 in Chinese, and starts again when the language changes (#799)', () => {
    expect(home).toContain("const days = language === 'zh' || language === 'zh-cn' ? '天' : 'd';");
    expect(home).toContain("const dStr = d > 0 ? `${d}${days} ` : '';");
    expect(home).toContain('}, [days, useGps, sunsets]);');
  });

  it('greets the Sabbath during the Sabbath, in every language, as it did before #593', () => {
    for (const label of ["isSabbath: 'Happy Sabbath!'", "isSabbath: '安息日快樂！'", "isSabbath: '安息日快乐！'", "isSabbath: '¡Feliz Sábado!'"]) {
      expect(home).toContain(label);
    }
  });

  it("names its place in each language's own words, Spanish's too (#729)", () => {
    // One per language, in Home's labels: a new language adds its own here.
    const places = [...home.matchAll(/locationDefault: '([^']*)'/g)].map((match) => match[1]);
    expect(places).toEqual(['New York, NY', '紐約', '纽约', 'Nueva York, NY']);
  });
});
