import { act, fireEvent, screen, within } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { createElement, type ComponentType } from 'react';
import { Linking, StyleSheet } from 'react-native';

import type { SupportedLanguage } from '@/constants/LanguageContext';
import { customLightTheme } from '@/constants/Themes';
import {
  getSabbathEncouragementPage,
  getSabbathEncouragementPageNumber,
  getSabbathEncouragementTitle,
} from '@/features/sabbath-encouragement/SabbathEncouragement';
import { cacheBulletin, setRefreshAvailableAt, type Bulletin } from '@/services/BulletinService';
import { getKeyScreensBulletinResponse } from '@/services/KeyScreensFixtures';
import { renderWithPreferences } from './helpers/render-preferences';
import { getSheetHosts } from './helpers/sheets';

// The bulletin page as a member reads it (#757, #836–#841): the made-up bulletin
// the key screens show, every name in it made up.

jest.mock('expo-constants', () => ({
  __esModule: true,
  default: { expoConfig: { version: '1.10.0' } },
}));

// The options the page gives its header, last first.
const mockScreenOptions: Array<{ title: string; showTitleChip: boolean }> = [];
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn() },
  Stack: {
    Screen: ({ options }: { options: { title: string; showTitleChip: boolean } }) => {
      mockScreenOptions.unshift(options);
      return null;
    },
  },
  useLocalSearchParams: () => mockParams,
}));
let mockParams: Record<string, string> = {};
// What the phone says about its connection, and who is listening.
let mockNetwork: unknown = { isConnected: true, isInternetReachable: true };
const mockNetworkListeners = new Set<(state: unknown) => void>();
jest.mock('expo-network', () => ({
  addNetworkStateListener: (listener: (state: unknown) => void) => {
    mockNetworkListeners.add(listener);
    return { remove: () => mockNetworkListeners.delete(listener) };
  },
  getNetworkStateAsync: async () => {
    if (mockNetwork instanceof Error) throw mockNetwork;
    return mockNetwork;
  },
}));

jest.mock('react-native-safe-area-context', () =>
  require('react-native-safe-area-context/jest/mock').default,
);

const mockLesson = jest.fn();
jest.mock('@/features/sabbath-school/AdultLesson', () => ({
  findAdultLesson: async () => mockLesson() ?? null,
  formatAdultLesson: ({ title }: { title: string }) => title,
}));

const WeeklyBulletinScreen: ComponentType = require('@/app/(tabs)/home/bulletin').default;

// Wednesday, November 25, 2026, 3:16 PM: this Sabbath is November 28.
const WEDNESDAY = new Date(2026, 10, 25, 15, 16).getTime();

beforeEach(async () => {
  mockNetwork = { isConnected: true, isInternetReachable: true };
  mockNetworkListeners.clear();
  // Each test opens on Queens, not the church the last one chose.
  await AsyncStorage.clear();
  mockParams = {};
  mockLesson.mockReset();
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

// The made-up bulletin, changed for one test.
const changeBulletin = (change: (bulletin: Bulletin) => void) =>
  jest.spyOn(global, 'fetch').mockImplementation(async (url) => {
    const date = new URL(String(url)).searchParams.get('date')!;
    const body = await getKeyScreensBulletinResponse(date).json();
    change(body.bulletin);
    return { ok: true, status: 200, json: async () => body } as Response;
  });

describe('the section headings (#757)', () => {
  it.each([
    ['en', 'Worship Service', 'Worship Program'],
    ['zh', '崇拜聚會', '崇拜程序'],
    ['zh-cn', '崇拜聚会', '崇拜程序'],
    ['es', 'Culto de Adoración', 'Programa de Adoración'],
  ] as const)('call the worship service what it is, in %s', async (language, heading, before) => {
    await openBulletin(language);
    expect(screen.getByText(heading)).toBeTruthy();
    expect(screen.queryByText(before)).toBeNull();
  });
});

describe('rows that open something (#757)', () => {
  // Every tappable row: what a screen reader says it is.
  const tappable = (name: RegExp) =>
    [...screen.queryAllByRole('button', { name }), ...screen.queryAllByRole('link', { name })].map(
      (row) => row.props.accessibilityLabel as string,
    );
  const openSheet = () => getSheetHosts(screen).find((sheet) => sheet.props.isOpen);

  it("are the hymns, the Bible verses and the lesson, with no big buttons left", async () => {
    mockLesson.mockReturnValue({ number: 9, title: 'Lesson 9: A Made-Up Lesson', url: 'https://example.org/lesson' });
    await openBulletin();
    expect(tappable(/^Hymn |^Open |^Read /)).toEqual([
      'Hymn 1, Praise to the Lord',
      'Hymn 530, It Is Well With My Soul',
      'Hymn 694, Praise God, From Whom All Blessings',
      'Hymn 12, Joyful, Joyful, We Adore Thee',
      'Open Psalms 46:1-3 in the Bible reader',
      'Hymn 684, Hear Our Prayer, O Lord',
      'Hymn 348, The Church Has One Foundation',
      'Hymn 690, Dismiss Us, Lord, With Blessing',
      'Read Lesson 9: A Made-Up Lesson on the Sabbath School website',
      expect.stringMatching(/^Read this Sabbath’s Encouragement: \d+\. /),
    ]);
    for (const button of ['Open hymn', 'Read now', 'Read lesson', 'Search YouTube']) {
      expect(screen.queryByText(button)).toBeNull();
    }
  });

  it('leave people, empty slots and withheld names as plain text', async () => {
    changeBulletin(({ queens }) => {
      queens.hymnOfResponse = { english: '', chinese: '' };
      queens.bibleVerses = '';
      queens.sabbathSchoolHymns = [];
    });
    await openBulletin();
    // Opening Hymns, the Hymn of Response, the Bible Verses, and the lesson,
    // which isn't there either.
    expect(screen.getAllByText('Not set yet')).toHaveLength(4);
    for (const text of ['Not set yet', 'Not assigned yet', 'Name withheld', 'Jonathan P.', 'Local Church Budget']) {
      for (const plain of screen.getAllByText(text)) {
        let parent = plain.parent;
        while (parent && parent.props.accessibilityRole === undefined) parent = parent.parent;
        expect(parent?.props.accessibilityRole ?? null).toBeNull();
      }
    }
    expect(tappable(/^Hymn |^Open Psalms|^Read /)).toEqual([
      'Hymn 694, Praise God, From Whom All Blessings',
      'Hymn 12, Joyful, Joyful, We Adore Thee',
      'Hymn 684, Hear Our Prayer, O Lord',
      'Hymn 690, Dismiss Us, Lord, With Blessing',
      expect.stringMatching(/^Read this Sabbath’s Encouragement: \d+\. /),
    ]);
  });

  it.each([
    ['zh', '第 16 首，快樂頌', '顯示這首詩歌可以開啟的內容', '在聖經閱讀器中開啟 詩篇 46:1-3'],
    ['zh-cn', '第 16 首，快乐颂', '显示这首诗歌可以打开的内容', '在圣经阅读器中打开 诗篇 46:1-3'],
    [
      'es',
      'Himno 12, Joyful, Joyful, We Adore Thee',
      'Muestra lo que puede abrir de este himno',
      'Abrir Salmos 46:1-3 en el lector de la Biblia',
    ],
  ] as const)('are named for screen readers in %s', async (language, hymn, hint, verses) => {
    await openBulletin(language);
    expect(screen.getByRole('button', { name: hymn })).toHaveProp('accessibilityHint', hint);
    expect(screen.getByRole('button', { name: verses })).toBeTruthy();
  });

  // Offline only at the tap, so the bulletin itself downloads as usual.
  const openHymnalFromSheet = async (offlineAtTap = false) => {
    await openBulletin();
    expect(openSheet()).toBeUndefined();
    await fireEvent.press(screen.getByRole('button', { name: /^Hymn 12,/ }));
    await settle();
    expect(openSheet()).toBeTruthy();
    expect(screen.getByRole('header', { name: '12. Joyful, Joyful, We Adore Thee' })).toBeTruthy();
    expect(router.push).not.toHaveBeenCalled();

    if (offlineAtTap) mockNetwork = { isConnected: false, isInternetReachable: false };
    await fireEvent.press(screen.getByTestId('bulletin-hymn-hymnal'));
    await settle();
    await act(async () => (getSheetHosts(screen)[0].props.onDidDisappear as () => void)());
    await settle();
  };

  it("open a hymn's choices in a sheet, and Hymnal opens the hymn's sheet music at once (#795)", async () => {
    const openBrowser = jest.spyOn(WebBrowser, 'openBrowserAsync').mockResolvedValue({} as never);
    await openHymnalFromSheet();
    expect(openBrowser).toHaveBeenCalledTimes(1);
    expect(router.push).not.toHaveBeenCalled();
  });

  it("open the hymn's page in the app from Hymnal offline, with the way back", async () => {
    const openBrowser = jest.spyOn(WebBrowser, 'openBrowserAsync').mockResolvedValue({} as never);
    await openHymnalFromSheet(true);
    expect(openBrowser).not.toHaveBeenCalled();
    expect(router.push).toHaveBeenCalledTimes(1);
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/home/english-hymnal',
      params: { backTo: '/home/bulletin', hymnNum: '12' },
    });
  });

  it('open the hymn under a person, as in the Pastoral Prayer, not the person', async () => {
    await openBulletin();
    await fireEvent.press(screen.getByText('Michael H.'));
    await settle();
    expect(openSheet()).toBeUndefined();
    await fireEvent.press(screen.getByText('684. Hear Our Prayer, O Lord'));
    await settle();
    expect(openSheet()).toBeTruthy();
  });

  it('open the Bible verses in the reader at once, with no sheet', async () => {
    await openBulletin();
    await fireEvent.press(screen.getByText('Psalms 46:1-3'));
    await settle();
    expect(openSheet()).toBeUndefined();
    expect(router.replace).toHaveBeenCalledTimes(1);
    expect(router.replace).toHaveBeenCalledWith({
      pathname: '/bible',
      params: expect.objectContaining({ backTo: '/home/bulletin', bookId: 'PSA', chapter: '46' }),
    });
  });

  it("say both the Bible verses as typed and what opens, when the app can't read them", async () => {
    changeBulletin(({ queens }) => {
      queens.bibleVerses = 'John 3-5';
    });
    await openBulletin();
    expect(screen.getByText('John 3-5')).toBeTruthy();
    expect(
      screen.getByRole('button', { name: 'John 3-5, Open Genesis 1:1 in the Bible reader' }),
    ).toBeTruthy();
  });

  it('open the lesson on its website at once', async () => {
    const openBrowser = jest.spyOn(WebBrowser, 'openBrowserAsync').mockResolvedValue({} as never);
    mockLesson.mockReturnValue({ number: 9, title: 'Lesson 9: A Made-Up Lesson', url: 'https://example.org/lesson' });
    await openBulletin();
    await fireEvent.press(screen.getByRole('link', { name: /^Read Lesson 9/ }));
    await settle();
    expect(openSheet()).toBeUndefined();
    expect(openBrowser).toHaveBeenCalledWith('https://example.org/lesson', expect.anything());
  });

  it("ask before leaving for YouTube with a song no hymnal has, and never open it from the row", async () => {
    const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    changeBulletin(({ queens }) => {
      queens.hymnOfPraise = { english: 'A Made-Up Song No Hymnal Has', chinese: '' };
    });
    await openBulletin();
    await fireEvent.press(screen.getByRole('button', { name: 'A Made-Up Song No Hymnal Has' }));
    await settle();
    expect(openSheet()).toBeTruthy();
    expect(screen.getByRole('link', { name: /^Search YouTube/ })).toBeTruthy();
    expect(openURL).not.toHaveBeenCalled();
  });

  it('open the sheet from a key-screens path, and from no real link', async () => {
    mockParams = { popup: 'hymn' };
    await openBulletin();
    expect(openSheet()).toBeUndefined();
    await act(async () => screen.unmount());

    const before = process.env.EXPO_PUBLIC_KEY_SCREENS;
    process.env.EXPO_PUBLIC_KEY_SCREENS = '1';
    try {
      await openBulletin();
      expect(openSheet()).toBeTruthy();
      expect(screen.getByRole('header', { name: '12. Joyful, Joyful, We Adore Thee' })).toBeTruthy();
    } finally {
      if (before === undefined) delete process.env.EXPO_PUBLIC_KEY_SCREENS;
      else process.env.EXPO_PUBLIC_KEY_SCREENS = before;
    }
  });
});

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
    // Its row's one tap target says so too (#757).
    expect(
      screen.getByRole('button', { name: '第 100 首，Great Is Thy Faithfulness, 無中文版' }),
    ).toBeTruthy();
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
    for (const label of ['Prayer', 'Chair / Pastoral Prayer', 'Encouragement']) {
      expect(screen.getByText(label)).toBeTruthy();
    }
    // Its row, then the heading over the reading itself (#936).
    expect(screen.getAllByText('Sabbath Encouragement')).toHaveLength(2);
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

describe('when the bulletin was updated, and what Refresh did (#836)', () => {
  const MINUTE = 60 * 1000;
  const madeUpBulletin = async (date: string): Promise<Bulletin> =>
    (await getKeyScreensBulletinResponse(date).json()).bulletin;
  const wait = async (ms: number) => {
    await act(async () => {
      jest.advanceTimersByTime(ms);
    });
    await settle();
  };
  const refresh = async () => {
    await fireEvent.press(screen.getByLabelText('Refresh'));
    await settle();
  };

  it('shows when the copy came, in the reader\'s language', async () => {
    await openBulletin();
    expect(screen.getByText('Updated 3:16 PM')).toBeTruthy();
  });

  it.each([
    ['zh', '最後更新：下午3:16'],
    ['zh-cn', '最后更新：下午3:16'],
    ['es', 'Actualizado: 15:16'],
  ] as const)('in %s too', async (language, updated) => {
    await openBulletin(language);
    expect(screen.getByText(updated)).toBeTruthy();
  });

  it('says Refresh found nothing new, and counts down the wait in words', async () => {
    await openBulletin();
    await wait(4 * MINUTE);
    await refresh();
    expect(screen.getByText('Updated 3:20 PM')).toBeTruthy();
    expect(screen.getByText('Up to date. Nothing has changed.')).toBeTruthy();
    expect(screen.getByText('Refresh again in 2:00')).toBeTruthy();
    await wait(MINUTE + 15 * 1000);
    expect(screen.getByText('Refresh again in 0:45')).toBeTruthy();
    await wait(45 * 1000);
    expect(screen.queryByText(/^Refresh again in/)).toBeNull();
    expect(screen.getByLabelText('Refresh')).not.toBeDisabled();
  });

  it('says when Refresh brought changes', async () => {
    await openBulletin();
    jest.spyOn(global, 'fetch').mockImplementation(async (url) => {
      const date = new URL(String(url)).searchParams.get('date')!;
      const bulletin = await madeUpBulletin(date);
      bulletin.queens.sermonTitle.english = 'A Made-Up Sermon Title';
      return { ok: true, status: 200, json: async () => ({ ok: true, bulletin }) } as Response;
    });
    await refresh();
    expect(screen.getByText('A Made-Up Sermon Title')).toBeTruthy();
    expect(screen.getByText('Up to date. Changes are shown.')).toBeTruthy();
  });

  it('says it couldn\'t update for want of a connection, and when the copy shown is from', async () => {
    // A copy from Monday, two days old.
    await cacheBulletin(await madeUpBulletin('2026-11-28'), WEDNESDAY - 2 * 24 * 60 * MINUTE);
    jest.spyOn(global, 'fetch').mockRejectedValue(new TypeError('Network request failed'));
    await openBulletin();
    expect(screen.getByText('Anna-Katharina R.')).toBeTruthy();
    expect(screen.getByText('Updated Nov 23, 3:16 PM')).toBeTruthy();
    expect(
      screen.getByText("Couldn't update: no connection. Showing the copy from Nov 23, 3:16 PM."),
    ).toBeTruthy();
    expect(screen.queryByText('This bulletin could not be loaded.')).toBeNull();
  });

  it('shows the wait from a Refresh before the app was closed', async () => {
    await setRefreshAvailableAt('2026-11-28', WEDNESDAY + 75 * 1000);
    await openBulletin();
    expect(screen.getByText('Refresh again in 1:15')).toBeTruthy();
    expect(screen.queryByText(/^Up to date/)).toBeNull();
  });
});

describe('a saved copy shown while the phone is offline (#805)', () => {
  const MINUTE = 60 * 1000;
  const OFFLINE = { isConnected: false, isInternetReachable: false };
  const LINE = 'Offline: showing the saved copy.';
  const madeUpBulletin = async (date: string): Promise<Bulletin> =>
    (await getKeyScreensBulletinResponse(date).json()).bulletin;
  // A copy from a minute ago: fresh, so the page shows it without downloading.
  const saveCopies = async () => {
    for (const date of ['2026-11-28', '2026-12-05']) await cacheBulletin(await madeUpBulletin(date), WEDNESDAY - MINUTE);
  };
  const goTo = async (state: unknown) => {
    mockNetwork = state;
    await act(async () => mockNetworkListeners.forEach((listener) => listener(state)));
    await settle();
  };

  it('says so under "Updated", without the time again, and downloads nothing', async () => {
    await saveCopies();
    mockNetwork = OFFLINE;
    const fetchSpy = jest.spyOn(global, 'fetch');
    await openBulletin();
    expect(screen.getByText(LINE)).toBeTruthy();
    expect(screen.getByText('Updated 3:15 PM')).toBeTruthy();
    expect(screen.getByText(LINE).props.accessibilityLiveRegion).toBe('polite');
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(screen.queryByText(/^Couldn't update/)).toBeNull();
  });

  it.each([
    ['zh', '離線：顯示已儲存的版本。'],
    ['zh-cn', '离线：显示已保存的版本。'],
    ['es', 'Sin conexión: se muestra la copia guardada.'],
  ] as const)('says it in %s', async (language, line) => {
    await saveCopies();
    mockNetwork = OFFLINE;
    await openBulletin(language);
    expect(screen.getByText(line)).toBeTruthy();
  });

  it('follows the connection, without a download', async () => {
    await saveCopies();
    const fetchSpy = jest.spyOn(global, 'fetch');
    await openBulletin();
    expect(screen.queryByText(LINE)).toBeNull();
    await goTo(OFFLINE);
    expect(screen.getByText(LINE)).toBeTruthy();
    await goTo({ isConnected: true, isInternetReachable: true });
    expect(screen.queryByText(LINE)).toBeNull();
    await goTo(OFFLINE);
    expect(screen.getByText(LINE)).toBeTruthy();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('says nothing online, or when the phone can\'t say', async () => {
    await saveCopies();
    await openBulletin();
    expect(screen.queryByText(LINE)).toBeNull();
  });

  it.each([
    ['no answer', {}],
    ['a failed check', new Error('no answer')],
  ])('says nothing for %s', async (_case, answer) => {
    await saveCopies();
    mockNetwork = answer;
    await openBulletin();
    expect(screen.getByText('Updated 3:15 PM')).toBeTruthy();
    expect(screen.queryByText(LINE)).toBeNull();
  });

  it('gives way to the failed-update notice, never both', async () => {
    await cacheBulletin(await madeUpBulletin('2026-11-28'), WEDNESDAY - 2 * 24 * 60 * MINUTE);
    jest.spyOn(global, 'fetch').mockRejectedValue(new TypeError('Network request failed'));
    mockNetwork = OFFLINE;
    await openBulletin();
    expect(screen.getByText(/^Couldn't update: no connection/)).toBeTruthy();
    expect(screen.queryByText(LINE)).toBeNull();
  });

  it('says nothing for a bulletin just downloaded', async () => {
    mockNetwork = OFFLINE;
    await openBulletin();
    expect(screen.getByText('Updated 3:16 PM')).toBeTruthy();
    expect(screen.queryByText(LINE)).toBeNull();
  });

  it('is there on each week and church the member switches to', async () => {
    await saveCopies();
    mockNetwork = OFFLINE;
    await openBulletin();
    await fireEvent.press(screen.getByText('Next Week'));
    await settle();
    expect(screen.getByText(LINE)).toBeTruthy();
    await fireEvent.press(screen.getByText('Brooklyn'));
    await settle();
    expect(screen.getByText(LINE)).toBeTruthy();
  });
});

describe('the floating title, once the page scrolls (#837)', () => {
  const scrollTo = async (y: number) => {
    await fireEvent.scroll(screen.getByTestId('bulletin-scroll'), {
      nativeEvent: { contentOffset: { x: 0, y }, contentSize: { height: 4000, width: 400 }, layoutMeasurement: { height: 800, width: 400 } },
    });
    await settle();
  };

  it('names the church and the Sabbath, and follows the tabs', async () => {
    await openBulletin();
    expect(mockScreenOptions[0]).toEqual({ title: 'Queens · Nov 28', showTitleChip: false });
    await scrollTo(400);
    expect(mockScreenOptions[0]).toEqual({ title: 'Queens · Nov 28', showTitleChip: true });
    await fireEvent.press(screen.getByText('Brooklyn'));
    await settle();
    expect(mockScreenOptions[0].title).toBe('Brooklyn · Nov 28');
    await fireEvent.press(screen.getByText('Next Week'));
    await settle();
    expect(mockScreenOptions[0].title).toBe('Brooklyn · Dec 5');
  });

  it.each([
    ['zh', '皇后區 · 11月28日'],
    ['zh-cn', '皇后区 · 11月28日'],
    ['es', 'Queens · 28 nov'],
  ] as const)('in %s too', async (language, title) => {
    await openBulletin(language);
    expect(mockScreenOptions[0].title).toBe(title);
  });
});

describe('the Sabbath Encouragement in the bulletin (#936)', () => {
  it.each([
    ['en', 'Read the whole reading', /^\d+\. /, 'Queens', 'Brooklyn'],
    ['zh', '閱讀全文', /^[一二三四五六七八九十]+、\S/, '皇后區', '布魯克林'],
  ] as const)('shows Queens and Brooklyn the reading for that Sabbath in %s, and opens all of it', async (language, read, title, ...locations) => {
    await openBulletin(language);
    for (const location of locations) {
      await fireEvent.press(screen.getAllByText(location)[0]);
      await settle();
      await fireEvent.press(screen.getByText(read));
      const [[{ pathname, params }]] = (router.push as jest.Mock).mock.calls.slice(-1);
      expect(pathname).toBe('/home/sabbath-encouragement');
      expect(params).toEqual({ date: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/), backTo: '/home/bulletin' });
      const page = getSabbathEncouragementPage(getSabbathEncouragementPageNumber(params.date));
      const shown = getSabbathEncouragementTitle(page, language);
      expect(shown).toMatch(title);
      expect(screen.getByText(shown)).toBeTruthy();
    }
    expect(router.push).toHaveBeenCalledTimes(2);
  });
});
