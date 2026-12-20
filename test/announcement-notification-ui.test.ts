import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, screen } from '@testing-library/react-native';
import { createElement, type ComponentType } from 'react';

import type { SupportedLanguage } from '@/constants/LanguageContext';
import { customLightTheme } from '@/constants/Themes';
import {
  ANNOUNCEMENT_NOTIFICATIONS_STORAGE_KEY,
  getAnnouncementNotificationsOn,
  loadAnnouncementNotifications,
  resetAnnouncementNotificationsForTests,
} from '@/services/AnnouncementNotifications';
import { BULLETIN_LOCATION_STORAGE_KEY, type Bulletin, type BulletinLocation } from '@/services/BulletinService';
import { renderWithPreferences } from './helpers/render-preferences';

// Where the member turns the announcements' notice on or off (#709): a switch
// in the bulletin's Announcements box (#933), and one in the You tab, the same
// setting. Phones only.

jest.mock('expo-constants', () => ({ __esModule: true, default: { expoConfig: { version: '1.10.0' } } }));
jest.mock('expo-router', () => ({
  router: { push: jest.fn() },
  Stack: { Screen: () => null },
  useLocalSearchParams: () => ({}),
  usePathname: () => '/you',
}));
jest.mock('expo-network', () => ({
  addNetworkStateListener: () => ({ remove: () => undefined }),
  getNetworkStateAsync: async () => ({ isConnected: true, isInternetReachable: true }),
}));
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
jest.mock('@/features/sabbath-school/AdultLesson', () => ({ findAdultLesson: async () => null, formatAdultLesson: () => '' }));
jest.mock('@/app/_layout', () => ({
  UpdateContext: require('react').createContext({ onManualCheck: () => undefined, updateStatus: 'idle' }),
}));
jest.mock('@/hooks/useBibleAudioDownloads', () => ({ useDownloadedBibleAudioBytes: () => 0 }));

const mockPhone = {
  available: true,
  granted: false,
  // False once the member turned the phone's question down for good.
  canAsk: true,
  setChannel: jest.fn(async () => undefined),
  getPermission: jest.fn(async (): Promise<{ status: string; granted: boolean; canAskAgain: boolean }> => ({ status: mockPhone.granted ? 'granted' : 'undetermined', granted: mockPhone.granted, canAskAgain: !mockPhone.granted && mockPhone.canAsk })),
  requestPermission: jest.fn(async () => {
    mockPhone.granted = true;
    return { status: 'granted', granted: true, canAskAgain: false };
  }),
  isChannelOn: jest.fn(async () => true),
  schedule: jest.fn(async () => 'scheduled'),
  cancel: jest.fn(async () => undefined),
  getPosted: jest.fn(async () => []),
  openSettings: jest.fn(async () => undefined),
};
jest.mock('@/modules/announcement-notifications', () => ({
  getAnnouncementNotifications: () => (mockPhone.available ? mockPhone : null),
}));
jest.mock('@/services/AnnouncementNotificationTask', () => ({
  startAnnouncementCheck: async () => undefined,
  stopAnnouncementCheck: async () => undefined,
}));

const WeeklyBulletinScreen: ComponentType = require('@/app/(tabs)/home/bulletin').default;
const YouScreen: ComponentType = require('@/app/(tabs)/you/index').default;

const TUESDAY = new Date(2026, 7, 4, 10).getTime();
const place = (overrides: Partial<BulletinLocation> = {}): BulletinLocation => ({
  hymnOfPraise: { english: '', chinese: '' },
  sermonTitle: { english: 'The Good Shepherd', chinese: '好牧人' },
  hymnOfResponse: { english: '', chinese: '' },
  bibleVerses: '',
  sermon: 'Avery Lin',
  chairPastoralPrayer: '',
  offeringPrayer: '',
  ...overrides,
});
const BULLETIN: Bulletin = {
  date: '2026-08-08',
  quarter: '',
  specialRemark: '',
  tithePurpose: '',
  pastorTravel: '',
  queens: place({ announcements: [{ english: 'Fellowship lunch after the service.', chinese: '崇拜後有愛筵。' }] }),
  brooklyn: place(),
};

// Until the page and what a press started are done: time moves on, as the
// bulletin's stored copy and the check wait on timers.
const settle = async () => {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 100));
  });
};

const open = async (screenComponent: ComponentType, language: SupportedLanguage = 'en') => {
  jest.spyOn(global, 'fetch').mockResolvedValue({ ok: true, json: async () => ({ ok: true, bulletin: BULLETIN }) } as Response);
  await renderWithPreferences(createElement(screenComponent), { theme: customLightTheme, language });
  await settle();
};

const NOTE = 'Friday 9 am only';
const ALONE = 'Don’t miss future announcements, once every Friday 9 am';
const SETTINGS = 'Turning it on opens your phone’s settings.';
const bulletinSwitch = () => screen.getByTestId('announcement-notice-switch');

beforeEach(async () => {
  jest.useFakeTimers({ now: TUESDAY, advanceTimers: true });
  resetAnnouncementNotificationsForTests();
  await AsyncStorage.clear();
  mockPhone.available = true;
  mockPhone.granted = false;
  mockPhone.canAsk = true;
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

// As the app's root does when it opens: the member's choice and the phone's.
const loadAtLaunch = async () => {
  jest.spyOn(global, 'fetch').mockRejectedValue(new Error('offline'));
  await act(async () => {
    await loadAnnouncementNotifications('en');
  });
  jest.restoreAllMocks();
};

describe('the switch in the bulletin’s Announcements box (#933)', () => {
  it('is under the announcements, off until turned on, and turning it on asks the phone', async () => {
    await open(WeeklyBulletinScreen);
    expect(screen.getByText('Fellowship lunch after the service.')).toBeTruthy();
    expect(screen.getByText('Notify me')).toBeTruthy();
    expect(screen.getByText(NOTE)).toBeTruthy();
    expect(screen.queryByText(SETTINGS)).toBeNull();
    expect(bulletinSwitch().props.accessibilityRole).toBe('switch');
    expect(bulletinSwitch().props.accessibilityState).toMatchObject({ checked: false });
    expect(mockPhone.requestPermission).not.toHaveBeenCalled();

    await fireEvent.press(bulletinSwitch());
    await settle();
    expect(mockPhone.requestPermission).toHaveBeenCalledTimes(1);
    expect(await AsyncStorage.getItem(ANNOUNCEMENT_NOTIFICATIONS_STORAGE_KEY)).toBe('on');
    expect(bulletinSwitch().props.accessibilityState).toMatchObject({ checked: true });
    // Still there once on, to turn them off again.
    expect(screen.getByText('Notify me')).toBeTruthy();
  });

  it('agrees with the You tab’s switch, and turning it off turns the notices off', async () => {
    mockPhone.granted = true;
    await AsyncStorage.setItem(ANNOUNCEMENT_NOTIFICATIONS_STORAGE_KEY, 'on');
    await loadAtLaunch();
    await open(WeeklyBulletinScreen);
    expect(bulletinSwitch().props.accessibilityState).toMatchObject({ checked: true });

    await fireEvent.press(bulletinSwitch());
    await settle();
    expect(await AsyncStorage.getItem(ANNOUNCEMENT_NOTIFICATIONS_STORAGE_KEY)).toBe('off');
    expect(mockPhone.cancel).toHaveBeenCalled();
    expect(bulletinSwitch().props.accessibilityState).toMatchObject({ checked: false });
    // What the You tab's switch shows, from the same setting.
    expect(getAnnouncementNotificationsOn()).toBe(false);
  });

  it('says it opens the phone’s settings where the phone won’t ask again, and opens them', async () => {
    mockPhone.canAsk = false;
    await loadAtLaunch();
    await open(WeeklyBulletinScreen);
    expect(screen.getByText(SETTINGS)).toBeTruthy();

    await fireEvent.press(bulletinSwitch());
    await settle();
    expect(mockPhone.requestPermission).not.toHaveBeenCalled();
    expect(mockPhone.openSettings).toHaveBeenCalledTimes(1);
    expect(bulletinSwitch().props.accessibilityState).toMatchObject({ checked: false });
  });

  it('is a line of its own in a week with no announcements', async () => {
    await AsyncStorage.setItem(BULLETIN_LOCATION_STORAGE_KEY, 'brooklyn');
    await open(WeeklyBulletinScreen);
    expect(screen.queryByText('Fellowship lunch after the service.')).toBeNull();
    expect(screen.getByText(ALONE)).toBeTruthy();
    expect(screen.queryByText('Notify me')).toBeNull();
    expect(bulletinSwitch()).toBeTruthy();
  });

  it('comes below the message when the bulletin couldn’t load', async () => {
    jest.spyOn(global, 'fetch').mockRejectedValue(new Error('JSON Parse error: Unexpected character: <'));
    await renderWithPreferences(createElement(WeeklyBulletinScreen), { theme: customLightTheme, language: 'en' });
    await settle();
    expect(screen.getByText(ALONE)).toBeTruthy();
    expect(bulletinSwitch()).toBeTruthy();
  });

  it('is in the reader’s language', async () => {
    await open(WeeklyBulletinScreen, 'zh');
    expect(screen.getByText('通知我')).toBeTruthy();
    expect(screen.getByText('只在週五上午9時')).toBeTruthy();
  });

  it('isn’t there on the web, where the announcements still are', async () => {
    mockPhone.available = false;
    await open(WeeklyBulletinScreen);
    expect(screen.getByText('Fellowship lunch after the service.')).toBeTruthy();
    expect(screen.queryByTestId('announcement-notice-switch')).toBeNull();
    expect(screen.queryByText('Notify me')).toBeNull();
  });
});

describe('the You tab’s switch', () => {
  it('is off until turned on, and turning it on asks the phone', async () => {
    await open(YouScreen);
    const row = screen.getByRole('switch', { name: /Announcement notifications/ });
    expect(row.props.accessibilityState).toMatchObject({ checked: false });
    expect(screen.getByText('On Friday mornings, when there are any')).toBeTruthy();

    await fireEvent.press(row);
    await settle();
    expect(mockPhone.requestPermission).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('switch', { name: /Announcement notifications/ }).props.accessibilityState).toMatchObject({
      checked: true,
    });
  });

  it('isn’t there on the web', async () => {
    mockPhone.available = false;
    await open(YouScreen);
    expect(screen.queryByText('Announcement notifications')).toBeNull();
  });
});
