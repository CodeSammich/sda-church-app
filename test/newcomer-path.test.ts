import { readFileSync } from 'node:fs';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, waitFor, within } from '@testing-library/react-native';
import { type ComponentType, createElement, createRef } from 'react';
import { AccessibilityInfo, Animated, StyleSheet } from 'react-native';
import {
  NewcomerTimeline,
  type NewcomerTimelineControl,
  resetNewcomerTimelineMotionForTests,
} from '@/components/NewcomerTimeline';
import { getNewcomerChoiceRoom, NewcomerPathPicker } from '@/components/NewcomerPathPicker';
import { getGridMenuCardTitleWords } from '@/components/GridMenuCard';
import {
  chooseNewcomerPath,
  clearNewcomerSteps,
  countVisitedSteps,
  getNextStep,
  loadNewcomerProgress,
  markNewcomerStepVisited,
  NEWCOMER_PATH_STORAGE_KEY,
  NEWCOMER_PATHS,
  parseNewcomerProgress,
  resetNewcomerPathForTests,
  takeUnseenNewcomerSteps,
} from '@/services/NewcomerPath';
import { customLightTheme } from '@/constants/Themes';
import { renderWithPreferences as renderPlain } from './helpers/render-preferences';

const renderWithPreferences = (element: Parameters<typeof renderPlain>[0], options: Parameters<typeof renderPlain>[1] = {}) =>
  renderPlain(element, { theme: customLightTheme, ...options });

const mockPush = jest.fn();
let mockFocus: (() => void | (() => void)) | null = null;
jest.mock('expo-router', () => ({
  router: { push: (...args: unknown[]) => mockPush(...args) },
  Stack: { Screen: () => null },
  useLocalSearchParams: () => ({}),
  useFocusEffect: (effect: () => void | (() => void)) => {
    const { useEffect } = require('react');
    mockFocus = effect;
    useEffect(effect, [effect]);
  },
}));

jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);

const DiscoverScreen: ComponentType = require('@/app/(tabs)/home/discover').default;
const FirstVisitScreen: ComponentType = require('@/app/(tabs)/home/first-visit').default;
const { DISCOVER_LABELS } = require('@/app/(tabs)/home/discover');

const repoFile = (file: string) => readFileSync(file, 'utf8');

// What Android 14 and later draw at their largest font, 2×, in dp for a size in
// sp: straight lines between these (FontScaleConverterFactory in Android 16).
const ANDROID_LARGEST_FONT = [[8, 16], [10, 20], [12, 24], [14, 26], [18, 30], [20, 34], [24, 36], [30, 38], [100, 100]];
const atAndroidLargestFont = (sp: number) => {
  const end = ANDROID_LARGEST_FONT.findIndex(([from]) => sp <= from);
  if (end <= 0) return sp * 2;
  const [[fromSp, fromDp], [toSp, toDp]] = ANDROID_LARGEST_FONT.slice(end - 1, end + 1);
  return fromDp + ((sp - fromSp) / (toSp - fromSp)) * (toDp - fromDp);
};
// As large as it's drawn on a 1.875-pixel phone, in dp: a whole number of
// pixels, rounding up.
const inWholePixels = (dp: number) => Math.ceil(dp * 1.875 - 1e-6) / 1.875;
const onAndroid = (sp: number) => inWholePixels(atAndroidLargestFont(sp));
const fontSizeOf = (text: { props: Record<string, any> }): number => StyleSheet.flatten(text.props.style).fontSize;

type View = Awaited<ReturnType<typeof renderWithPreferences>>;
/**
 * Lays out the words measured out of sight as the phone would: `ems` wide,
 * each at the size `draw` gives its own. Those at smaller sizes, which appear
 * only once a word doesn't fit, are laid out next.
 */
const layOutWords = async (view: View, ems: Record<string, number>, draw: (size: number) => number = onAndroid) => {
  for (let pass = 0; pass < 2; pass += 1) {
    for (const word of view.getAllByTestId('word-measure', { includeHiddenElements: true })) {
      const em = ems[word.props.children];
      if (!em) continue;
      const { fontSize, lineHeight } = StyleSheet.flatten(word.props.style);
      const layout = { width: em * draw(fontSize), height: draw(lineHeight) };
      await fireEvent(word, 'layout', { nativeEvent: { layout } });
    }
  }
};
const countMeasured = (view: View) => view.getAllByTestId('word-measure', { includeHiddenElements: true }).length;

beforeEach(async () => {
  resetNewcomerPathForTests();
  resetNewcomerTimelineMotionForTests();
  mockPush.mockClear();
  await AsyncStorage.clear();
});

describe('New Member & Visitor progress, kept on the phone (#827)', () => {
  it('reads what it understands and drops the rest', () => {
    expect(parseNewcomerProgress(null)).toEqual({ path: 'visiting', visited: [] });
    expect(parseNewcomerProgress('not json')).toEqual({ path: 'visiting', visited: [] });
    expect(
      parseNewcomerProgress(JSON.stringify({ path: 'new-here', visited: ['bible', 'bible', 'gone', 3] })),
    ).toEqual({ path: 'new-here', visited: ['bible'] });
    expect(parseNewcomerProgress(JSON.stringify({ path: 'elsewhere', visited: 'team' }))).toEqual({
      path: 'visiting',
      visited: [],
    });
  });

  it('counts a path’s own steps and finds the next one in order', () => {
    expect(NEWCOMER_PATHS.visiting).toEqual(['first-visit', 'sabbath', 'team', 'fellowship']);
    expect(NEWCOMER_PATHS['new-here']).toEqual(['fellowship', 'bible', 'about-sda', 'joining', 'locations']);
    // Fellowships is one page, on both paths.
    expect(countVisitedSteps('visiting', ['fellowship', 'bible'])).toBe(1);
    expect(countVisitedSteps('new-here', ['fellowship', 'bible'])).toBe(2);
    // Opened out of order, the next is still the first not yet opened.
    expect(getNextStep('visiting', ['team'])).toBe('first-visit');
    expect(getNextStep('visiting', NEWCOMER_PATHS.visiting)).toBeNull();
  });

  it('saves only the path and the steps opened: no dates, no counts', async () => {
    await markNewcomerStepVisited('first-visit');
    await markNewcomerStepVisited('first-visit');
    await chooseNewcomerPath('new-here');
    await markNewcomerStepVisited('bible');
    await waitFor(async () =>
      expect(JSON.parse((await AsyncStorage.getItem(NEWCOMER_PATH_STORAGE_KEY)) ?? '{}')).toEqual({
        path: 'new-here',
        visited: ['first-visit', 'bible'],
      }),
    );
    // Start again forgets the steps and keeps the path.
    await clearNewcomerSteps();
    await waitFor(async () =>
      expect(JSON.parse((await AsyncStorage.getItem(NEWCOMER_PATH_STORAGE_KEY)) ?? '{}')).toEqual({
        path: 'new-here',
        visited: [],
      }),
    );
  });

  it('marks a step that was just opened once, when the page shows again', async () => {
    await markNewcomerStepVisited('team');
    expect(takeUnseenNewcomerSteps()).toEqual(['team']);
    expect(takeUnseenNewcomerSteps()).toEqual([]);
    // Opened before, it isn't marked again.
    await markNewcomerStepVisited('team');
    expect(takeUnseenNewcomerSteps()).toEqual([]);
    resetNewcomerPathForTests();
    await AsyncStorage.setItem(NEWCOMER_PATH_STORAGE_KEY, JSON.stringify({ path: 'visiting', visited: ['team'] }));
    expect(await loadNewcomerProgress()).toEqual({ path: 'visiting', visited: ['team'] });
  });
});

const LABELS = {
  stepOf: (step: number, total: number) => `Step ${step} of ${total}`,
  visited: 'visited',
  notVisited: 'not yet visited',
};
const STEPS = ['Your first visit', 'The Sabbath and our name', 'Meet Our Team', 'Fellowship'].map((title, index) => ({
  id: `step-${index + 1}`,
  title,
  description: `About ${title}`,
  onPress: jest.fn(),
}));
const renderTimeline = (visited: string[], celebrate: string[] = [], controlRef = createRef<NewcomerTimelineControl>()) =>
  renderWithPreferences(createElement(NewcomerTimeline, { steps: STEPS, visited, celebrate, labels: LABELS, controlRef }));
const opacity = (element: { props: Record<string, any> }) => StyleSheet.flatten(element.props.style).opacity;

describe('the progress line (#827)', () => {
  it('is one button a step, never disabled, whatever has been opened', async () => {
    for (const visited of [[], ['step-3'], STEPS.map((step) => step.id)]) {
      const view = await renderTimeline(visited);
      const buttons = view.getAllByRole('button');
      expect(buttons).toHaveLength(STEPS.length);
      for (const button of buttons) expect(button.props.accessibilityState).toEqual({ disabled: false });
      // A later step opens as readily as the first.
      await fireEvent.press(buttons[3]);
      expect(STEPS[3].onPress).toHaveBeenCalled();
      STEPS[3].onPress.mockClear();
      await view.unmount();
    }
  });

  it('tells a screen reader each step’s number, name and state, and hides the line', async () => {
    const view = await renderTimeline(['step-1']);
    const labels = view.getAllByRole('button').map((button) => button.props.accessibilityLabel);
    expect(labels).toEqual([
      'Step 1 of 4, Your first visit, visited',
      'Step 2 of 4, The Sabbath and our name, not yet visited',
      'Step 3 of 4, Meet Our Team, not yet visited',
      'Step 4 of 4, Fellowship, not yet visited',
    ]);
    expect(view.getAllByRole('button')[0].props.accessibilityHint).toBe('About Your first visit');
    // The circles and the line are pictures only.
    expect(view.queryByText('1')).toBeNull();
    expect(view.getByText('1', { includeHiddenElements: true })).toBeTruthy();
    // Meaning never rests on colour: the opened step shows a check mark.
    expect(view.getByTestId('newcomer-step-check-step-1', { includeHiddenElements: true })).toBeTruthy();
    expect(view.queryByTestId('newcomer-step-check-step-2', { includeHiddenElements: true })).toBeNull();
  });

  it('marks no step with words, before any is opened or after', async () => {
    for (const visited of [[], ['step-1']]) {
      const view = await renderTimeline(visited);
      expect(view.queryByText(/^(Start here|Next)$/)).toBeNull();
      await view.unmount();
    }
  });

  it('pops a just-opened step’s check mark in, and any touch ends the movement', async () => {
    const parallel = Animated.parallel;
    const stops: jest.Mock[] = [];
    jest.spyOn(Animated, 'parallel').mockImplementation((animations, config) => {
      const composite = parallel(animations, config);
      const stop = jest.fn(composite.stop);
      stops.push(stop);
      return { ...composite, stop };
    });
    const view = await renderTimeline(['step-1'], ['step-1']);
    // It starts from an empty circle, and moves.
    expect(opacity(view.getByTestId('newcomer-step-check-step-1', { includeHiddenElements: true }))).toBe(0);
    expect(stops).toHaveLength(1);
    await fireEvent(view.getByTestId('newcomer-timeline'), 'touchStart');
    expect(stops[0]).toHaveBeenCalled();
  });

  it('shows the finished state at once with Reduce Motion or Remove animations on', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
    const first = await renderTimeline([]);
    await act(async () => {
      await Promise.resolve();
    });
    await first.unmount();
    const view = await renderTimeline(['step-1'], ['step-1']);
    expect(opacity(view.getByTestId('newcomer-step-check-step-1', { includeHiddenElements: true }))).toBe(1);
  });

  it('keeps every movement under a second', () => {
    const { NEWCOMER_TIMELINE_MOTION: motion } = require('@/components/NewcomerTimeline');
    expect(motion.popMs).toBeLessThan(1000);
    expect(motion.fillDelayMs + motion.fillMs).toBeLessThan(1000);
    expect(motion.ringDelayMs + motion.ringMs).toBeLessThan(1000);
  });
});

describe('New Member & Visitor (#823)', () => {
  it('opens on the visitor’s path, its four steps, and Contact the church', async () => {
    const view = await renderWithPreferences(createElement(DiscoverScreen));
    await waitFor(() => expect(view.getByText('4 steps')).toBeTruthy());
    const [visiting, newHere] = view.getAllByRole('radio');
    expect(visiting.props.accessibilityLabel).toBe("I'm visiting");
    expect(visiting.props.accessibilityState).toEqual({ checked: true });
    expect(newHere.props.accessibilityState).toEqual({ checked: false });
    // The title alone: no church name over it, and no welcome line.
    expect(view.getByText('New Member & Visitor')).toBeTruthy();
    expect(view.queryByText(/^New York Chinese|^Welcome!/)).toBeNull();
    expect(view.getByLabelText('Choose a path')).toBeTruthy();
    expect(view.getAllByRole('button').filter((button) => /^Step \d of 4/.test(button.props.accessibilityLabel))).toHaveLength(4);
    expect(view.getByText('Contact the church')).toBeTruthy();
    expect(view.queryByTestId('newcomer-closing')).toBeNull();
    // Nothing opened yet, so nothing to start again.
    expect(view.queryByText('Start again')).toBeNull();
  });

  it('marks a step when its page opens, and shows it checked on coming back', async () => {
    const view = await renderWithPreferences(createElement(DiscoverScreen));
    await waitFor(() => expect(view.getByText('4 steps')).toBeTruthy());
    await fireEvent.press(view.getByLabelText('Step 1 of 4, Your first visit, not yet visited'));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/home/first-visit', params: { backTo: '/home/discover' } });
    // Coming back to the page.
    await act(async () => {
      mockFocus?.();
      await Promise.resolve();
    });
    await waitFor(() => expect(view.getByText('1 of 4 visited')).toBeTruthy());
    expect(view.getByLabelText('Step 1 of 4, Your first visit, visited')).toBeTruthy();
    // The title says enough: no church name over it, welcome line or chip.
    expect(view.queryByText(/^(Next|Start here|Welcome!.*|New York Chinese.*)$/)).toBeNull();

    await fireEvent.press(view.getByText('Start again'));
    await waitFor(() => expect(view.getByText('4 steps')).toBeTruthy());
  });

  it('switches to the new member’s path, remembers it, and closes with a word once all are opened', async () => {
    await AsyncStorage.setItem(
      NEWCOMER_PATH_STORAGE_KEY,
      JSON.stringify({ path: 'visiting', visited: NEWCOMER_PATHS['new-here'] }),
    );
    const view = await renderWithPreferences(createElement(DiscoverScreen));
    await waitFor(() => expect(view.getByText('1 of 4 visited')).toBeTruthy());
    await fireEvent.press(view.getByLabelText("I'm new here"));
    await waitFor(() => expect(view.getByText('5 of 5 visited')).toBeTruthy());
    expect(view.getByTestId('newcomer-closing')).toBeTruthy();
    expect(view.getByText("You've seen it all. We'd be glad to meet you this Sabbath.")).toBeTruthy();
    await waitFor(async () =>
      expect(JSON.parse((await AsyncStorage.getItem(NEWCOMER_PATH_STORAGE_KEY)) ?? '{}').path).toBe('new-here'),
    );
  });

  it('reads the same in every app language, with no grid of cards left', async () => {
    for (const language of ['zh', 'zh-cn', 'es'] as const) {
      const view = await renderWithPreferences(createElement(DiscoverScreen), { language });
      await waitFor(() => expect(view.getAllByRole('radio')).toHaveLength(2));
      expect(view.getAllByRole('button').filter((button) => /\d/.test(button.props.accessibilityLabel ?? '')).length).toBeGreaterThanOrEqual(4);
      await view.unmount();
    }
    expect(repoFile('app/(tabs)/home/discover.tsx')).not.toMatch(/GridMenuCard/);
  });
});

describe('Your first visit (#815)', () => {
  it('gives each place’s times from the shared schedule, its address and directions, and Contact the church', async () => {
    const view = await renderWithPreferences(createElement(FirstVisitScreen));
    expect(view.getAllByTestId('first-visit-location')).toHaveLength(3);
    expect(view.getAllByText('Saturdays from 10:00\u00a0AM')).toHaveLength(2);
    const [elmhurst, brooklyn] = view.getAllByTestId('first-visit-location');
    expect(within(elmhurst).getByText('Worship and sermon at 11:40\u00a0AM')).toBeTruthy();
    expect(within(brooklyn).getByText('Worship and sermon at 11:30\u00a0AM')).toBeTruthy();
    expect(view.getByText('Thursdays, 6:30 – 9:00\u00a0PM')).toBeTruthy();
    expect(view.getByText('76-06 41st Ave, Elmhurst, Queens, NY 11373')).toBeTruthy();
    expect(view.getAllByText('Get Directions')).toHaveLength(3);
    expect(view.getByText('Please line up at the front: newcomers are served first.')).toBeTruthy();
    expect(view.getByText('Contact the church')).toBeTruthy();
  });

  it('writes Chinese times by hand', async () => {
    const view = await renderWithPreferences(createElement(FirstVisitScreen), { language: 'zh' });
    expect(view.getAllByText('每週六 上午10:00開始')).toHaveLength(2);
    const [elmhurst, brooklyn] = view.getAllByTestId('first-visit-location');
    expect(within(elmhurst).getByText('崇拜聚會與證道：上午11:40')).toBeTruthy();
    expect(within(brooklyn).getByText('崇拜聚會與證道：上午11:30')).toBeTruthy();
    expect(view.getByText('每週四 晚上6:30–9:00')).toBeTruthy();
  });

  it('ends a Spanish sentence that closes with a time with one period, as in a. m.', async () => {
    const view = await renderWithPreferences(createElement(FirstVisitScreen), { language: 'es' });
    expect(view.getByText(/se reúne a las 10:30\sa\.\sm\.$/u)).toBeTruthy();
    expect(view.queryByText(/\.\./u)).toBeNull();
  });

  it('keeps its times in one place, and never names a WeChat group', () => {
    for (const file of [
      'app/(tabs)/home/discover.tsx',
      'app/(tabs)/home/first-visit.tsx',
      'app/(tabs)/home/sabbath-and-name.tsx',
      'app/(tabs)/home/worship.tsx',
      'components/ContactChurchCard.tsx',
    ]) {
      const source = repoFile(file);
      expect({ file, times: /\b1[01]:[0-5]0\b/.test(source) }).toEqual({ file, times: false });
      expect({ file, wechat: /wechat|微信/i.test(source) }).toEqual({ file, wechat: false });
    }
  });
});

describe('the path picker (#823)', () => {
  it('gives each choice half the row, whatever the text size', () => {
    // 384-point phone, 16 points each side: 352 for the row.
    expect(getNewcomerChoiceRoom(352)).toBe((352 - 10) / 2 - 2 * (12 + 2));
    expect(getNewcomerChoiceRoom(0)).toBe(0);
  });

  const renderPicker = (language: 'en' | 'es' | 'zh', textScale: 1 | 1.6 | 2, labels: readonly [string, string]) =>
    renderWithPreferences(
      createElement(NewcomerPathPicker, {
        label: 'Paths',
        selected: 'visiting',
        onSelect: jest.fn(),
        choices: [
          { id: 'visiting', label: labels[0], icon: 'hand-wave' },
          { id: 'new-here', label: labels[1], icon: 'account-heart-outline' },
        ],
      }),
      { language, textScale },
    );

  it("stays a row and keeps its widest word whole at Android's largest font, both labels the same size", async () => {
    // One word of five characters, at the app's 160%, the most it goes to there.
    const view = await renderPicker('zh', 1.6, ['我是訪客', '我是新會友']);
    const row = view.getByTestId('newcomer-path-picker');
    const sizes = () => ['訪客', '新會友'].map((end) => fontSizeOf(view.getByText(new RegExp(`${[...end].join('\u2060?')}$`, 'u'))));
    expect(sizes()).toEqual([27.2, 27.2]);
    await fireEvent(row, 'layout', { nativeEvent: { layout: { width: 352 } } });
    const word = getGridMenuCardTitleWords('我是新會友')[0];
    await layOutWords(view, { [word]: 5 });
    await waitFor(() => expect(sizes()[1]).toBeLessThan(27.2));
    const [size, other] = sizes();
    expect(other).toBe(size);
    expect(5 * onAndroid(size)).toBeLessThanOrEqual(143 - 2);
    // Just enough: at most 2% smaller than it could be, and a pixel.
    expect(5 * (onAndroid(size / 0.98) + 1 / 1.875)).toBeGreaterThan(143 - 2);
    expect(StyleSheet.flatten(row.props.style).flexDirection).toBe('row');
  });

  it('never goes below 80% of its size at 100%, as Home’s cards, even where a smaller size would fit', async () => {
    const view = await renderPicker('en', 1, ["I'm visiting", "I'm new here"]);
    const sizeNow = () => fontSizeOf(view.getByText("I'm visiting"));
    // A choice's line of 107 points, and a word 10 ems wide. On the test's
    // phone, at 2×, it would fit from 5.2, but 17 × 0.8 is drawn from 6.8.
    await fireEvent(view.getByTestId('newcomer-path-picker'), 'layout', { nativeEvent: { layout: { width: 280 } } });
    await layOutWords(view, { visiting: 10 }, (size) => size * 2);
    await waitFor(() => expect(sizeNow()).toBeLessThan(17));
    expect(sizeNow()).toBeCloseTo((17 * 0.8) / 2, 5);
  });

  it('keeps Spanish two a row at full size where its words fit a half-width choice, and tries no smaller size', async () => {
    const view = await renderPicker('es', 2, ['Estoy de visita', 'Soy nuevo aquí']);
    const row = view.getByTestId('newcomer-path-picker');
    await fireEvent(row, 'layout', { nativeEvent: { layout: { width: 352 } } });
    const before = countMeasured(view);
    // The widest, nuevo, fits exactly with its two points spare.
    await layOutWords(view, { Estoy: 2, de: 1, visita: 2, Soy: 2, nuevo: 141 / 34, aquí: 2 }, (size) => size);
    expect(fontSizeOf(view.getByText('Estoy de visita'))).toBe(34);
    expect(countMeasured(view)).toBe(before);
    expect(StyleSheet.flatten(row.props.style).flexDirection).toBe('row');
  });
});

describe('step titles at the largest text (#828)', () => {
  // Each word's width in Roboto Bold, Android's font, in ems.
  const EMS = { Denomination: 6.27, Denominación: 6.45, Compañerismo: 6.86, Fellowship: 4.81 };

  it('work out their room from the timeline’s width, which the fit doesn’t change', () => {
    const { getNewcomerTitleRoom } = require('@/components/NewcomerTimeline');
    // 352 points of timeline: a 60-point circle, a 12-point gap, 16 points of
    // padding and the border each side, and the gap before the arrow.
    expect(getNewcomerTitleRoom(352, 60)).toBeCloseTo(352 - 60 - 12 - 2 * (16 + StyleSheet.hairlineWidth) - 8, 5);
    expect(getNewcomerTitleRoom(0, 60)).toBe(0);
    // Not from the title's own width, which the arrow's size changes: the two
    // went back and forth without end at about one size in seven.
    expect(repoFile('components/NewcomerTimeline.tsx').match(/onLayout=/gu)).toHaveLength(1);
  });

  it.each([
    ['en', 'Denomination'],
    ['es', 'Compañerismo'],
  ] as const)("keep every word whole at Android's largest font, all the same size, in %s", async (language, widest) => {
    const labels = DISCOVER_LABELS[language];
    const steps = NEWCOMER_PATHS['new-here'].map((id) => ({ id, ...labels.steps[id], onPress: jest.fn() }));
    const view = await renderWithPreferences(
      createElement(NewcomerTimeline, { steps, visited: [], celebrate: [], labels }),
      // 200% in the app, held to 160% by the combined limit.
      { language, textScale: 1.6 },
    );
    const titles = () => steps.map((step) => fontSizeOf(view.getByText(step.title)));
    const full = steps.map(() => 28.8);
    expect(titles()).toEqual(full);
    const timeline = view.getByTestId('newcomer-timeline');
    const layOutTimeline = (width: number) => fireEvent(timeline, 'layout', { nativeEvent: { layout: { width } } });
    // The test's window is wide, so the circle isn't held to a sixth of it: 72 points.
    const around = 72 + 12 + 2 * (16 + StyleSheet.hairlineWidth) + 8;
    const arrow = 24 * 1.6;

    // Where the widest word just fits beside its arrow, with two points
    // spare, they keep their size, and no smaller size is tried.
    await layOutTimeline(EMS[widest] * onAndroid(28.8) + arrow + 2 + around + 0.01);
    const before = countMeasured(view);
    await layOutWords(view, EMS);
    expect(titles()).toEqual(full);
    expect(countMeasured(view)).toBe(before);

    // The Galaxy A07's 384 points, less the page's sides.
    await layOutTimeline(352);
    await layOutWords(view, EMS);
    const room = 352 - around;
    await waitFor(() => expect(titles()[0]).toBeLessThan(28.8));
    const [size, ...others] = titles();
    expect(others).toEqual(others.map(() => size));
    const widthAt = (sp: number) => (EMS[widest] * onAndroid(sp) + (arrow * onAndroid(sp)) / onAndroid(28.8));
    expect(widthAt(size)).toBeLessThanOrEqual(room - 2);
    // Just enough: the next size up that was tried doesn't fit.
    expect(widthAt(size / 0.98)).toBeGreaterThan(room - 2);
    // Scaled as if the phone scaled all text alike, as it was, it would break.
    const alike = (28.8 * (room - 2)) / widthAt(28.8);
    expect(widthAt(alike)).toBeGreaterThan(room);
    // The card's other words go with the title.
    expect(fontSizeOf(view.getByText(steps[0].description)) / size).toBeCloseTo(15 / 18, 5);
  });

  it('keep each circle level with its title’s first line, as tall as the phone draws it', async () => {
    const view = await renderTimeline([]);
    const [word] = view.getAllByTestId('word-measure', { includeHiddenElements: true });
    await fireEvent(word, 'layout', { nativeEvent: { layout: { width: 100, height: 70 } } });
    const circle = StyleSheet.flatten(
      view.getByTestId('newcomer-step-number-step-1', { includeHiddenElements: true }).parent?.props.style,
    );
    const rail = view.getByTestId('newcomer-step-number-step-1', { includeHiddenElements: true }).parent?.parent;
    const lineAbove = StyleSheet.flatten((rail?.children[0] as { props: Record<string, any> }).props.style);
    expect(lineAbove.height).toBe(Math.round(16 + 70 / 2 - circle.height / 2));
  });

  it('mark the words of a Chinese name, four characters at most, so it can wrap and grow', async () => {
    for (const language of ['zh', 'zh-cn'] as const) {
      const { paths, steps } = DISCOVER_LABELS[language];
      const names: string[] = [...Object.values(paths), ...Object.values(steps).map((step: any) => step.title)] as string[];
      expect(names).toHaveLength(10);
      for (const name of names) {
        for (const word of getGridMenuCardTitleWords(name)) {
          expect([name, [...word.replace(/\u2060/gu, '')].length <= 4]).toEqual([name, true]);
        }
      }
    }
    // A screen reader hears none of the marks.
    const view = await renderWithPreferences(createElement(DiscoverScreen), { language: 'zh' });
    await waitFor(() => expect(view.getByLabelText('我是新會友')).toBeTruthy());
    expect(view.getByLabelText(/^第 2 步，共 4 步, 安息日與我們的名字, /)).toBeTruthy();
  });
});

describe("Your first visit's lines at the largest text (#823)", () => {
  it("keep Spanish's widest word whole at Android's largest font, every line the same size", async () => {
    const view = await renderWithPreferences(createElement(FirstVisitScreen), { language: 'es', textScale: 1.6 });
    const [card] = view.getAllByTestId('first-visit-location');
    const layOutCard = (width: number) => fireEvent(card, 'layout', { nativeEvent: { layout: { width } } });
    const lines = () => [view.getByText(/^Jueves, /u), ...view.getAllByText(/^Culto y sermón/u)].map(fontSizeOf);
    // "Estacionamiento:" in Roboto Bold. Wide enough, it keeps its size.
    const ems = { 'Estacionamiento:': 7.8 };
    await layOutCard(500);
    await layOutWords(view, ems);
    expect(lines()).toEqual([24, 24, 24]);
    // The Galaxy A07's 384 points, less the page's sides: a point too narrow.
    await layOutCard(352);
    await layOutWords(view, ems);
    const room = 352 - 2 * (16 + StyleSheet.hairlineWidth) - 20 * 1.6 - 10;
    expect(7.8 * onAndroid(24)).toBeGreaterThan(room);
    await waitFor(() => expect(lines()[0]).toBeLessThan(24));
    const [size, ...others] = lines();
    expect(others).toEqual([size, size]);
    expect(7.8 * onAndroid(size)).toBeLessThanOrEqual(room - 2);
  });
});

describe('Sabbath Worship, from the shared schedule (#823)', () => {
  it('shows every time and floor, with Brooklyn worship at 11:30 and its lunch at 1:00', async () => {
    const WorshipScreen: ComponentType = require('@/app/(tabs)/home/worship').default;
    const view = await renderWithPreferences(createElement(WorshipScreen));
    const described = (await view.findAllByText(/^Saturday, /)).map((text) => text.props.children);
    expect(described).toEqual([
      'Saturday, 10:00 AM • 3rd Floor',
      'Saturday, 10:30 AM • 2nd Floor / 3rd Floor',
      'Saturday, 10:30 AM • 2nd Floor',
      'Saturday, 11:40 AM • 3rd Floor',
      'Saturday, 1:00 PM • Basement',
      'Saturday, 2:00 PM • 2nd Floor',
      'Saturday, 3:00 - 6:00 PM • 2nd Floor',
      'Saturday, 10:00 - 11:30 AM • 3rd Floor',
      'Saturday, 11:30 AM - 1:00 PM • 3rd Floor',
      'Saturday, 1:00 PM • 3rd Floor',
    ]);
  });
});
