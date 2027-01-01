import { GRID_MENU_CARD_ID, GRID_MENU_CARD_TITLE_ID, getGridMenuCardTitleWords } from '@/components/GridMenuCard';
import { GRID_MENU_CARD_GAP } from '@/components/GridMenuCardGrid';
import { HOME_CARD_TITLES, HomeCards } from '@/components/HomeCards';
import { getEffectiveTextScale, TEXT_SCALE_MIN, type TextScale } from '@/constants/AppPreferences';
import type { SupportedLanguage } from '@/constants/LanguageContext';
import { getContentWidth } from '@/constants/Layout';
import { TextSizeContext } from '@/constants/TextSizeContext';
import { useAppTheme } from '@/constants/Themes';
import { recordForScreenshot } from '@/services/ScreenshotRoute';
import { useEffect, useRef, useState } from 'react';
import { Platform, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Text } from 'react-native-paper';

/**
 * Lays Home's six cards out on the phone itself at every text size, and checks
 * that they're two a row (#1011). Only a key-screens build has it, as Home's
 * `state=card-sweep`, for the home-card-sweep key screen on iOS and Android.
 *
 * A wrong width stuck to the cards until the app restarted, so each layout
 * first puts a grid already on screen through one of BAD_STATES, at another
 * text size and in another language, then gives it the real width, and
 * measures it as the phone laid it out. A few grids are made anew instead, as
 * at launch.
 */

// The phone's own text sizes, as React Native reports them: the iPhone's
// twelve (RCTFontSizeMultiplier in RCTUtils.mm), and Android's seven.
export const PHONE_TEXT_SIZES =
  Platform.OS === 'ios'
    ? [0.823, 0.882, 0.941, 1, 1.118, 1.235, 1.353, 1.786, 2.143, 2.643, 3.143, 3.571]
    : [0.85, 1, 1.15, 1.3, 1.5, 1.8, 2];

/** The app's text sizes, 100% to 200% in steps of 5%. */
export const APP_TEXT_SIZES = Array.from({ length: 21 }, (_, step) => (100 + 5 * step) / 100);

// Window widths, in points. The phone's display zoom changes its width, not
// its text size: 320 is an iPhone SE zoomed in, or a 360-point Android phone
// at a large display size. The tablet's include its split windows.
const PHONE_WINDOWS = Platform.OS === 'ios' ? [320, 375, 393, 402, 440] : [320, 360, 384, 411, 480];
const TABLET_WINDOWS = Platform.OS === 'ios' ? [320, 507, 744, 1032, 1376] : [320, 504, 800, 1280];

const LANGUAGES: SupportedLanguage[] = ['en', 'zh', 'zh-cn', 'es'];

/** The page's padding on each side of the cards. */
const PAGE_PADDING = 20;

type Width = number | 'unknown' | 'hidden';
type Layout = Readonly<{ width: Width; scale: number; language: SupportedLanguage }>;

// What a grid goes through before its real width: no width yet, widths too
// small for two cards, one wider than the phone, its content's own width, as
// while a page is measured, and not shown at all.
const BAD_STATES: readonly Width[] = [0, 1, 40, 110, 1336, 'unknown', 'hidden'];

/** Every size the phone's text and the app's make together, each once. */
export const getCombinedTextSizes = (phoneSizes: readonly number[] = PHONE_TEXT_SIZES) => [
  ...new Set(
    phoneSizes.flatMap((phone) =>
      APP_TEXT_SIZES.map((app) => Math.round(phone * getEffectiveTextScale(app as TextScale, phone) * 100) / 100),
    ),
  ),
];

/** Every layout to check: each text size in each window, in each language. */
const getLayouts = (tablet: boolean): Layout[] =>
  getCombinedTextSizes().flatMap((scale) =>
    (tablet ? TABLET_WINDOWS : PHONE_WINDOWS).flatMap((window) =>
      LANGUAGES.map((language) => ({
        width: getContentWidth(window, Math.max(TEXT_SCALE_MIN, scale)) - 2 * PAGE_PADDING,
        scale,
        language,
      })),
    ),
  );

type Box = Readonly<{ x: number; y: number; width: number; height: number }>;
type Element = { id?: string; childNodes: Iterable<Element>; getBoundingClientRect: () => Box };

const findAll = (element: Element, id: string): Element[] =>
  [...element.childNodes].flatMap((child) => (child.id === id ? [child] : child.childNodes ? findAll(child, id) : []));

// Two edges, each rounded to a pixel, can be this far off.
const near = (a: number, b: number) => Math.abs(a - b) < 0.8;

/** What's wrong with six cards, as laid out, or null when they're two a row. */
export const findCardProblem = (
  cards: readonly Box[],
  titles: readonly Box[],
  gridWidth: number,
  titleWords: readonly number[],
): string | null => {
  if (cards.length !== 6 || titles.length !== 6) return `${cards.length} cards`;
  const half = (gridWidth - GRID_MENU_CARD_GAP) / 2;
  const line = Math.min(...titles.map((title) => title.height));
  for (const [index, card] of cards.entries()) {
    const first = cards[index - (index % 2)];
    if (!near(card.width, half)) return `card ${index + 1} is ${Math.round(card.width)} wide, not ${Math.round(half)}`;
    if (!near(card.y, first.y)) return `card ${index + 1} isn't beside its pair`;
    if (!near(card.x - first.x, index % 2 ? half + GRID_MENU_CARD_GAP : 0)) return `card ${index + 1} is out of its column`;
    if (index >= 2 && !near(card.y, cards[index - 2].y + cards[index - 2].height + GRID_MENU_CARD_GAP)) {
      return `card ${index + 1} isn't under the one above`;
    }
    if (!near(card.height, cards[0].height)) return `card ${index + 1} is ${Math.round(card.height)} tall, not ${Math.round(cards[0].height)}`;
    // A word broken across lines makes more lines than the title has words.
    if (Math.round(titles[index].height / line) > titleWords[index]) return `title ${index + 1} breaks inside a word`;
  }
  return null;
};

// How many grids are laid out at once, and how long one may take to settle.
const GRIDS = 12;
const SETTLE_FRAMES = 90;
// A broken layout waits all those frames, so the sweep stops at this many
// rather than run out of time before it can name them.
const ENOUGH_FAILURES = 12;

const nextFrame = () => new Promise<void>((done) => requestAnimationFrame(() => done()));

export function HomeCardSweep() {
  const theme = useAppTheme();
  const { fontScale, width, height } = useWindowDimensions();
  const [layouts] = useState(() => getLayouts(Math.min(width, height) >= 600));
  const [shown, setShown] = useState<readonly (Layout & { made: number })[]>([]);
  const [{ checked, failures, done }, setProgress] = useState<{
    checked: number;
    failures: readonly string[];
    done: boolean;
  }>({ checked: 0, failures: [], done: false });
  const grids = useRef<(Element | null)[]>([]);

  useEffect(() => {
    let stopped = false;
    const total = layouts.length;
    const failures: string[] = [];
    const check = (index: number, layout: Layout) => {
      const grid = grids.current[index];
      if (!grid) return 'no grid';
      const titles = Object.values(HOME_CARD_TITLES[layout.language]);
      return findCardProblem(
        findAll(grid, GRID_MENU_CARD_ID).map((card) => card.getBoundingClientRect()),
        findAll(grid, GRID_MENU_CARD_TITLE_ID).map((title) => title.getBoundingClientRect()),
        layout.width as number,
        titles.map((title) => getGridMenuCardTitleWords(title).length),
      );
    };
    const run = async () => {
      const started = Date.now();
      let checked = 0;
      for (let start = 0; start < total && failures.length < ENOUGH_FAILURES; start += GRIDS) {
        const round = start / GRIDS;
        const batch = layouts.slice(start, start + GRIDS);
        // Every seventh round's grids are new ones.
        const made = Math.floor(round / 7);
        setShown(
          batch.map((_, index) => ({
            ...layouts[(start + index * 31 + 7) % layouts.length],
            width: BAD_STATES[(round + index) % BAD_STATES.length],
            made,
          })),
        );
        await nextFrame();
        await nextFrame();
        setShown(batch.map((layout) => ({ ...layout, made })));
        let problems: (string | null)[] = [];
        for (let frame = 0; frame < SETTLE_FRAMES && !stopped; frame += 1) {
          await nextFrame();
          problems = batch.map((layout, index) => check(index, layout));
          if (problems.every((problem) => !problem)) break;
        }
        if (stopped) return;
        const failed = problems.flatMap((problem, index) => {
          const { width: gridWidth, scale, language } = batch[index];
          return problem ? [`${language} ${Math.round(scale * 100)}% in ${gridWidth}: ${problem}`] : [];
        });
        failures.push(...failed);
        checked += batch.length;
        setProgress({ checked, failures: [...failures], done: false });
        // Now and then, so a capture that gives up can say how far it got.
        if (round % 20 === 0) recordForScreenshot('cards', { done: false, checked, total });
      }
      setProgress({ checked, failures: [...failures], done: true });
      recordForScreenshot('cards', {
        done: true,
        checked,
        total,
        failed: failures.length,
        failures: failures.slice(0, ENOUGH_FAILURES),
        seconds: Math.round((Date.now() - started) / 1000),
      });
    };
    void run();
    return () => {
      stopped = true;
    };
  }, [layouts]);

  return (
    <View style={[styles.page, { backgroundColor: theme.colors.background }]}>
      <Text variant="titleMedium" style={styles.result}>
        {!done
          ? `Checking ${checked} of ${layouts.length}`
          : failures.length > 0
            ? `${failures.length} of ${checked} card layouts failed`
            : `All ${layouts.length} card layouts passed`}
      </Text>
      {failures.slice(0, ENOUGH_FAILURES).map((failure) => (
        <Text key={failure} variant="bodyMedium">
          {failure}
        </Text>
      ))}
      <View style={styles.grids}>
        {shown.map(({ width: gridWidth, scale, language, made }, index) => (
          <View key={`${index}-${made}`} style={styles.slot}>
            <View
              ref={(grid) => {
                grids.current[index] = grid as unknown as Element | null;
              }}
              collapsable={false}
              style={
                gridWidth === 'unknown' ? styles.unknown : gridWidth === 'hidden' ? styles.hidden : { width: gridWidth }
              }
            >
              <TextSizeContext.Provider
                // The cards multiply this by the phone's own text size.
                value={{ setTextScale: async () => {}, textScale: (scale / fontScale) as TextScale }}
              >
                <HomeCards language={language} />
              </TextSizeContext.Provider>
            </View>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  page: {
    flex: 1,
    paddingHorizontal: PAGE_PADDING,
    paddingTop: 120,
  },
  result: {
    marginBottom: 12,
  },
  // Unseen, and on top of each other: only their measurements matter.
  grids: {
    flex: 1,
    opacity: 0,
    overflow: 'hidden',
  },
  slot: {
    left: 0,
    position: 'absolute',
    top: 0,
    width: 4000,
  },
  unknown: {
    position: 'absolute',
  },
  hidden: {
    display: 'none',
  },
});
