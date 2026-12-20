import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, screen } from '@testing-library/react-native';
import { createElement, type ComponentType } from 'react';

import type { SupportedLanguage } from '@/constants/LanguageContext';
import { customLightTheme } from '@/constants/Themes';
import {
  ANNOUNCEMENT_NOTIFICATIONS_STORAGE_KEY,
  ANNOUNCEMENT_OFFER_STORAGE_KEY,
  ANNOUNCEMENT_PROMPT_STORAGE_KEY,
  resetAnnouncementNotificationsForTests,
} from '@/services/AnnouncementNotifications';
import type { Bulletin, BulletinLocation } from '@/services/BulletinService';
import { renderWithPreferences } from './helpers/render-preferences';
import { getSheetHosts } from './helpers/sheets';

// Where the member meets the announcements' notice (#709): a one-time sheet
// the first time the Bulletin page opens (#933), offered once below the
// bulletin's announcements, and a switch in the You tab. Phones only.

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

const OFFER = 'Get the announcements for Queens as a notification on Friday mornings?';

beforeEach(async () => {
  jest.useFakeTimers({ now: TUESDAY, advanceTimers: true });
  resetAnnouncementNotificationsForTests();
  await AsyncStorage.clear();
  mockPhone.available = true;
  mockPhone.granted = false;
  mockPhone.canAsk = true;
});

const PROMPT = 'Get one notification a week, on Friday at 9 am, for church events and reminders. Nothing more.';
const promptSheet = (rendered: typeof screen) =>
  getSheetHosts(rendered).find((node) => findTestId(node, 'announcement-prompt-sheet'));
const findTestId = (node: unknown, id: string): boolean => {
  const element = node as { props?: Record<string, unknown>; children?: unknown[] | null } | string | null;
  if (!element || typeof element === 'string') return false;
  return element.props?.testID === id || (element.children ?? []).some((child) => findTestId(child, id));
};

describe('the Bulletin page’s one-time sheet (#933)', () => {
  it('comes up the first time, says what comes and when, and Turn on asks the phone once it has closed', async () => {
    await open(WeeklyBulletinScreen);
    expect(screen.getByText('Weekly Announcements')).toBeTruthy();
    expect(screen.getByText(PROMPT)).toBeTruthy();
    expect(screen.getByText('Your phone may ask you to allow notifications next.')).toBeTruthy();
    expect(promptSheet(screen)?.props.isOpen).toBe(true);
    expect(await AsyncStorage.getItem(ANNOUNCEMENT_PROMPT_STORAGE_KEY)).toBe('shown');
    expect(mockPhone.requestPermission).not.toHaveBeenCalled();

    // The banner's offer below the announcements has a Turn on too; the
    // sheet's comes after the page.
    const buttons = screen.getAllByText('Turn on');
    expect(buttons).toHaveLength(2);
    await fireEvent.press(buttons[1]);
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 1000));
    });
    expect(promptSheet(screen)?.props.isOpen ?? false).toBe(false);
    expect(mockPhone.requestPermission).toHaveBeenCalledTimes(1);
    expect(await AsyncStorage.getItem(ANNOUNCEMENT_NOTIFICATIONS_STORAGE_KEY)).toBe('on');
    expect(screen.queryByText(OFFER)).toBeNull();
  });

  it('closes with its X, asking nothing; the banner’s offer stays', async () => {
    await open(WeeklyBulletinScreen);
    await fireEvent.press(screen.getByRole('button', { name: 'Close' }));
    await settle();
    expect(promptSheet(screen)?.props.isOpen ?? false).toBe(false);
    expect(mockPhone.requestPermission).not.toHaveBeenCalled();
    expect(await AsyncStorage.getItem(ANNOUNCEMENT_NOTIFICATIONS_STORAGE_KEY)).toBeNull();
    expect(await AsyncStorage.getItem(ANNOUNCEMENT_PROMPT_STORAGE_KEY)).toBe('shown');
    expect(screen.getByText(OFFER)).toBeTruthy();
  });

  it('never comes back once it has come up, whatever the member chose', async () => {
    await AsyncStorage.setItem(ANNOUNCEMENT_PROMPT_STORAGE_KEY, 'shown');
    await open(WeeklyBulletinScreen);
    expect(screen.queryByText(PROMPT)).toBeNull();
    expect(screen.getByText(OFFER)).toBeTruthy();
  });

  it.each([
    ['notifications are already on', async () => {
      mockPhone.granted = true;
      await AsyncStorage.setItem(ANNOUNCEMENT_NOTIFICATIONS_STORAGE_KEY, 'on');
    }],
    ['the phone won’t ask again', async () => {
      mockPhone.canAsk = false;
    }],
    ['the member turned the You tab’s switch off', async () => {
      await AsyncStorage.setItem(ANNOUNCEMENT_NOTIFICATIONS_STORAGE_KEY, 'off');
    }],
    ['on the web', async () => {
      mockPhone.available = false;
    }],
  ])('doesn’t come up when %s', async (_case, arrange) => {
    await arrange();
    await open(WeeklyBulletinScreen);
    expect(screen.getByText('Fellowship lunch after the service.')).toBeTruthy();
    expect(screen.queryByText(PROMPT)).toBeNull();
    expect(await AsyncStorage.getItem(ANNOUNCEMENT_PROMPT_STORAGE_KEY)).toBeNull();
  });

  it('is in the reader’s language', async () => {
    await open(WeeklyBulletinScreen, 'zh');
    expect(screen.getByText('每週報告事項')).toBeTruthy();
    expect(screen.getByText('每週一則通知，於週五上午9時發送，告訴您教會活動與提醒。不會發送其他通知。')).toBeTruthy();
  });
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe('the bulletin’s offer', () => {
  // The one-time sheet has come and gone.
  beforeEach(async () => {
    await AsyncStorage.setItem(ANNOUNCEMENT_PROMPT_STORAGE_KEY, 'shown');
  });

  it('comes below the announcements, for the location shown, and Turn on asks the phone', async () => {
    await open(WeeklyBulletinScreen);
    expect(screen.getByText(OFFER)).toBeTruthy();
    expect(mockPhone.requestPermission).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByText('Turn on'));
    await settle();
    expect(mockPhone.requestPermission).toHaveBeenCalledTimes(1);
    expect(await AsyncStorage.getItem(ANNOUNCEMENT_NOTIFICATIONS_STORAGE_KEY)).toBe('on');
    expect(screen.queryByText(OFFER)).toBeNull();
  });

  it('goes for good after Not now, which asks nothing', async () => {
    await open(WeeklyBulletinScreen);
    await fireEvent.press(screen.getByText('Not now'));
    await settle();
    expect(screen.queryByText(OFFER)).toBeNull();
    expect(await AsyncStorage.getItem(ANNOUNCEMENT_OFFER_STORAGE_KEY)).toBe('answered');
    expect(await AsyncStorage.getItem(ANNOUNCEMENT_NOTIFICATIONS_STORAGE_KEY)).toBeNull();
    expect(mockPhone.requestPermission).not.toHaveBeenCalled();
  });

  it('is in the reader’s language', async () => {
    await open(WeeklyBulletinScreen, 'zh-cn');
    expect(screen.getByText('每周五早上以通知告诉您皇后区的报告事项？')).toBeTruthy();
    expect(screen.getByText('开启')).toBeTruthy();
  });

  it('isn’t there on the web', async () => {
    mockPhone.available = false;
    await open(WeeklyBulletinScreen);
    expect(screen.getByText('Fellowship lunch after the service.')).toBeTruthy();
    expect(screen.queryByText(OFFER)).toBeNull();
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
