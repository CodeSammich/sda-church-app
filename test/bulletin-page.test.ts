import { act, fireEvent, screen, within } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createElement, type ComponentType } from 'react';
import { StyleSheet } from 'react-native';

import type { SupportedLanguage } from '@/constants/LanguageContext';
import { customLightTheme } from '@/constants/Themes';
import { getKeyScreensBulletinResponse } from '@/services/KeyScreensFixtures';
import { renderWithPreferences } from './helpers/render-preferences';

// The bulletin page as a member reads it (#836–#841): the made-up bulletin
// the key screens show, every name in it made up.

jest.mock('expo-constants', () => ({
  __esModule: true,
  default: { expoConfig: { version: '1.10.0' } },
}));

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn() },
  Stack: { Screen: () => null },
  useLocalSearchParams: () => ({}),
}));

jest.mock('react-native-safe-area-context', () =>
  require('react-native-safe-area-context/jest/mock').default,
);

jest.mock('@/features/sabbath-school/AdultLesson', () => ({
  findAdultLesson: async () => null,
  formatAdultLesson: () => '',
}));

const WeeklyBulletinScreen: ComponentType = require('@/app/(tabs)/home/bulletin').default;

// Wednesday, November 25, 2026, 3:16 PM: this Sabbath is November 28.
const WEDNESDAY = new Date(2026, 10, 25, 15, 16).getTime();

beforeEach(async () => {
  // Each test opens on Queens, not the church the last one chose.
  await AsyncStorage.clear();
  jest.useFakeTimers({ now: WEDNESDAY });
  jest.spyOn(global, 'fetch').mockImplementation(async (url) => {
    const date = new URL(String(url)).searchParams.get('date')!;
    return getKeyScreensBulletinResponse(date) as Response;
  });
});

afterEach(() => {
  jest.useRealTimers();
});

const settle = () =>
  act(async () => {
    for (let step = 0; step < 20; step += 1) await Promise.resolve();
  });

const openBulletin = async (language: SupportedLanguage = 'en') => {
  await renderWithPreferences(createElement(WeeklyBulletinScreen), {
    language,
    theme: customLightTheme,
  });
  await settle();
};

// The bulletin row a piece of text is in: its nearest enclosing view.
type Element = ReturnType<typeof screen.getByText>;
const rowOf = (element: Element) => {
  let row = element.parent;
  while (row && row.type !== 'View') row = row.parent;
  return row!;
};

describe('the week and church tabs (#840)', () => {
  it('give each label the rest of its button, so a pixel short can never wrap it', async () => {
    await openBulletin();
    await fireEvent.press(screen.getByText('Next Week'));
    await settle();
    for (const label of ['This Week', 'Next Week', 'Queens', 'Brooklyn']) {
      expect(StyleSheet.flatten(screen.getByText(label).props.style)).toEqual(
        expect.objectContaining({ flexGrow: 1 }),
      );
    }
  });
});

describe('empty slots and withheld names (#838)', () => {
  it('says "Not assigned yet" for an empty slot, never TBD', async () => {
    await openBulletin();
    // The made-up Queens bulletin has no Youth Teacher or Flower Offering.
    expect(screen.getAllByText('Not assigned yet')).toHaveLength(2);
    expect(screen.queryByText('TBD')).toBeNull();
  });

  it.each([
    ['en', 'Name withheld', 'Some names are not shown in the app, for privacy.'],
    ['zh', '姓名保留', '為保護隱私，部分姓名不顯示。'],
    ['zh-cn', '姓名保留', '为保护隐私，部分姓名不显示。'],
  ] as const)('explains a withheld name once, under the first, in %s', async (language, withheld, note) => {
    await openBulletin(language);
    // Queens withholds three: the Chinese Teacher, the Offering Prayer and
    // the Translation.
    expect(screen.getAllByText(withheld)).toHaveLength(3);
    expect(screen.getAllByText(note)).toHaveLength(1);
    // The first is the Chinese Teacher's, in the Sabbath School.
    expect(within(rowOf(screen.getByText(note))).getByText(withheld)).toBeTruthy();
    expect(
      within(rowOf(screen.getByText(note))).getByText(language === 'en' ? 'Chinese Teacher' : language === 'zh' ? '中文教師' : '中文教师'),
    ).toBeTruthy();
  });

  it('explains it in Brooklyn too, whose one withheld name is in the roster', async () => {
    await openBulletin();
    await fireEvent.press(screen.getByText('Brooklyn'));
    await settle();
    expect(screen.getAllByText('Name withheld')).toHaveLength(1);
    expect(screen.getAllByText('Some names are not shown in the app, for privacy.')).toHaveLength(1);
  });
});

describe('a hymn with no Chinese version (#839)', () => {
  it('says so in the Chinese bulletin, under its English title', async () => {
    await openBulletin('zh');
    await fireEvent.press(screen.getByText('布魯克林'));
    await settle();
    // Brooklyn's Sabbath School hymn, 100, has none.
    expect(within(rowOf(screen.getByText('無中文版'))).getByText('100. Great Is Thy Faithfulness')).toBeTruthy();
    expect(screen.getAllByText('無中文版')).toHaveLength(1);
  });

  it('says nothing in the English bulletin', async () => {
    await openBulletin();
    await fireEvent.press(screen.getByText('Brooklyn'));
    await settle();
    expect(screen.getByText('100. Great Is Thy Faithfulness')).toBeTruthy();
    expect(screen.queryByText('No Chinese version')).toBeNull();
  });
});

describe('the Sabbath School hymns (#841)', () => {
  it('names them as the opening hymns, and says the closing sings the same', async () => {
    await openBulletin();
    const row = rowOf(screen.getByText('Opening Hymns'));
    expect(within(row).getByText('1. Praise to the Lord')).toBeTruthy();
    expect(within(row).getByText('530. It Is Well With My Soul')).toBeTruthy();
    expect(within(rowOf(screen.getByText('Same as the opening hymns'))).getByText('Closing Hymns')).toBeTruthy();
    expect(screen.queryByText('Opening & Closing Hymns')).toBeNull();
  });

  it("says one hymn in the singular, and leaves Brooklyn's other rows as they were", async () => {
    await openBulletin();
    await fireEvent.press(screen.getByText('Brooklyn'));
    await settle();
    expect(screen.getByText('Opening Hymn')).toBeTruthy();
    expect(screen.getByText('Closing Hymn')).toBeTruthy();
    expect(screen.getByText('Same as the opening hymn')).toBeTruthy();
    for (const label of ['Prayer', 'Sabbath Encouragement', 'Chair / Pastoral Prayer', 'Encouragement']) {
      expect(screen.getByText(label)).toBeTruthy();
    }
    expect(screen.getAllByText('Sabbath School')).toHaveLength(3);
  });

  it.each([
    ['zh', '開會詩歌', '結會詩歌', '同開會詩歌'],
    ['zh-cn', '开会诗歌', '结会诗歌', '同开会诗歌'],
  ] as const)('uses the printed bulletin\'s words in %s', async (language, opening, closing, same) => {
    await openBulletin(language);
    expect(screen.getByText(opening)).toBeTruthy();
    expect(screen.getByText(closing)).toBeTruthy();
    expect(screen.getByText(same)).toBeTruthy();
  });
});
