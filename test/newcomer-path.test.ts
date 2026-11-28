import { readFileSync } from 'node:fs';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, waitFor } from '@testing-library/react-native';
import { type ComponentType, createElement, createRef } from 'react';
import { AccessibilityInfo, Animated, StyleSheet } from 'react-native';
import {
  NewcomerTimeline,
  type NewcomerTimelineControl,
  resetNewcomerTimelineMotionForTests,
} from '@/components/NewcomerTimeline';
import { fitNewcomerChoices, NewcomerPathPicker } from '@/components/NewcomerPathPicker';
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

const repoFile = (file: string) => readFileSync(file, 'utf8');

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
  next: 'Next',
  startHere: 'Start here',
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
      'Step 2 of 4, The Sabbath and our name, not yet visited, Next',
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

  it('starts the reader off calmly: a Start here chip, and nothing marked', async () => {
    const view = await renderTimeline([]);
    expect(view.getByText('Start here')).toBeTruthy();
    expect(view.queryByText('Next')).toBeNull();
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
    expect(view.getByText('New York Chinese Seventh-day Adventist Church')).toBeTruthy();
    expect(view.getAllByRole('button').filter((button) => /^Step \d of 4/.test(button.props.accessibilityLabel))).toHaveLength(4);
    expect(view.getByText('Contact the church')).toBeTruthy();
    expect(view.queryByTestId('newcomer-closing')).toBeNull();
    // Nothing opened yet, so nothing to start again.
    expect(view.queryByText('Start again')).toBeNull();
  });

  it('marks a step when its page opens, and shows it checked on coming back', async () => {
    const view = await renderWithPreferences(createElement(DiscoverScreen));
    await waitFor(() => expect(view.getByText('4 steps')).toBeTruthy());
    await fireEvent.press(view.getByLabelText('Step 1 of 4, Your first visit, not yet visited, Start here'));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/home/first-visit', params: { backTo: '/home/discover' } });
    // Coming back to the page.
    await act(async () => {
      mockFocus?.();
      await Promise.resolve();
    });
    await waitFor(() => expect(view.getByText('1 of 4 visited')).toBeTruthy());
    expect(view.getByLabelText('Step 1 of 4, Your first visit, visited')).toBeTruthy();
    expect(view.getByText('Next')).toBeTruthy();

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
    expect(view.getAllByText('Worship and sermon at 11:40\u00a0AM')).toHaveLength(2);
    expect(view.getByText('Thursdays, 6:30 – 9:00\u00a0PM')).toBeTruthy();
    expect(view.getByText('76-06 41st Ave, Elmhurst, Queens, NY 11373')).toBeTruthy();
    expect(view.getAllByText('Get Directions')).toHaveLength(3);
    expect(view.getByText('Please line up at the front: newcomers are served first.')).toBeTruthy();
    expect(view.getByText('Contact the church')).toBeTruthy();
  });

  it('writes Chinese times by hand', async () => {
    const view = await renderWithPreferences(createElement(FirstVisitScreen), { language: 'zh' });
    expect(view.getAllByText('每週六 上午10:00開始')).toHaveLength(2);
    expect(view.getAllByText('崇拜聚會與證道：上午11:40')).toHaveLength(2);
    expect(view.getByText('每週四 晚上6:30–9:00')).toBeTruthy();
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
  it('keeps its two choices two a row, shrinking only as much as the widest word needs', () => {
    // 384-point phone, 16 points each side: 352 for the row; each choice's
    // line is (352 - 10) / 2 - 2 × (12 + 2) - 2 = 141 points.
    expect(fitNewcomerChoices(352, 120, 2)).toBe(1);
    expect(fitNewcomerChoices(352, 170, 2)).toBeCloseTo(141 / 170, 5);
    // Never below 80% of the size at 100%, as Home's cards.
    expect(fitNewcomerChoices(352, 1000, 2)).toBeCloseTo(0.4, 5);
    // Unmeasured: full size.
    expect(fitNewcomerChoices(0, 170, 2)).toBe(1);
    expect(fitNewcomerChoices(352, 0, 2)).toBe(1);
  });

  const renderPicker = (language: 'en' | 'es') =>
    renderWithPreferences(
      createElement(NewcomerPathPicker, {
        label: 'Paths',
        selected: 'visiting',
        onSelect: jest.fn(),
        choices: [
          { id: 'visiting', label: language === 'es' ? 'Estoy de visita' : "I'm visiting", icon: 'hand-wave' },
          { id: 'new-here', label: language === 'es' ? 'Soy nuevo aquí' : "I'm new here", icon: 'account-heart-outline' },
        ],
      }),
      { language, textScale: 2 },
    );

  it('stays a row at 200%, and fits the label and its icon together to the widest word', async () => {
    const view = await renderPicker('en');
    const row = view.getByTestId('newcomer-path-picker');
    expect(StyleSheet.flatten(row.props.style).flexDirection).toBe('row');
    const label = () => view.getByText("I'm visiting");
    expect(StyleSheet.flatten(label().props.style).fontSize).toBe(34);
    await fireEvent(row, 'layout', { nativeEvent: { layout: { width: 352 } } });
    const [visiting] = view.getAllByText('visiting', { includeHiddenElements: true, exact: true });
    await fireEvent(visiting, 'layout', { nativeEvent: { layout: { width: 170 } } });
    await waitFor(() => expect(StyleSheet.flatten(label().props.style).fontSize).toBeCloseTo((34 * 141) / 170, 5));
    expect(StyleSheet.flatten(row.props.style).flexDirection).toBe('row');
  });

  it('keeps Spanish two a row at 200% at full size, its words fitting a half-width choice', async () => {
    const view = await renderPicker('es');
    const row = view.getByTestId('newcomer-path-picker');
    await fireEvent(row, 'layout', { nativeEvent: { layout: { width: 352 } } });
    // Its widest words, visita and nuevo, measure about 110 points at 200%.
    for (const word of ['Estoy', 'de', 'visita', 'Soy', 'nuevo', 'aquí']) {
      const [measured] = view.getAllByText(word, { includeHiddenElements: true, exact: true });
      await fireEvent(measured, 'layout', { nativeEvent: { layout: { width: word.length * 20 } } });
    }
    expect(StyleSheet.flatten(view.getByText('Estoy de visita').props.style).fontSize).toBe(34);
    expect(StyleSheet.flatten(row.props.style).flexDirection).toBe('row');
  });
});

describe('step titles at the largest text (#828)', () => {
  it('keep their size until the widest word would break, then shrink just enough to keep it whole', () => {
    const { fitNewcomerTitle } = require('@/components/NewcomerTimeline');
    expect(fitNewcomerTitle(240, 200)).toBe(1);
    // "Denomination" 266 points wide at 200% in a 216-point title: 81%.
    expect(fitNewcomerTitle(216, 266)).toBeCloseTo(214 / 266, 5);
    // Not yet measured: full size.
    expect(fitNewcomerTitle(0, 266)).toBe(1);
    expect(fitNewcomerTitle(216, 0)).toBe(1);
  });

  it('work out the title’s room from the timeline’s width where the title’s own layout is missing, as on the web', () => {
    const { getNewcomerTitleRoom } = require('@/components/NewcomerTimeline');
    // 352 points of timeline at 200%: a 60-point circle, a 12-point gap,
    // 16 points of padding and the border each side, a 48-point arrow and its gap.
    expect(getNewcomerTitleRoom(352, 60, 48)).toBeCloseTo(352 - 60 - 12 - 2 * (16 + StyleSheet.hairlineWidth) - 48 - 8, 5);
    expect(getNewcomerTitleRoom(0, 60, 48)).toBe(0);
  });

  it('measure each word as it is drawn, then fit the title to the widest', async () => {
    const view = await renderWithPreferences(
      createElement(NewcomerTimeline, { steps: STEPS, visited: [], celebrate: [], labels: LABELS }),
      { textScale: 2 },
    );
    const title = () => view.getByText('Fellowship', { exact: true });
    const fullSize = StyleSheet.flatten(title().props.style).fontSize;
    expect(fullSize).toBe(36);
    // The title's room, and the widest word, laid out out of sight first.
    await fireEvent(view.getByTestId('newcomer-title-room'), 'layout', { nativeEvent: { layout: { width: 202 } } });
    const [measured] = view.getAllByText('Fellowship', { includeHiddenElements: true, exact: true });
    await fireEvent(measured, 'layout', { nativeEvent: { layout: { width: 250 } } });
    await waitFor(() => expect(StyleSheet.flatten(title().props.style).fontSize).toBeCloseTo((36 * 200) / 250, 5));
  });
});

describe('Sabbath Worship, from the shared schedule (#823)', () => {
  it('shows every time and floor as it did before the schedule moved to constants/ChurchData.ts', async () => {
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
      'Saturday, 11:40 AM - 12:30 PM • 3rd Floor',
      'Saturday, 12:30 - 1:00 PM • 3rd Floor',
    ]);
  });
});
