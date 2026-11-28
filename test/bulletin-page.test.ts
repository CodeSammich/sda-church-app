import { act, fireEvent, screen } from '@testing-library/react-native';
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

beforeEach(() => {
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
