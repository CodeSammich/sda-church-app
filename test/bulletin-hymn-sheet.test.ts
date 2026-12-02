import { BulletinHymnSheet } from '@/components/BulletinHymnSheet';
import type { SupportedLanguage } from '@/constants/LanguageContext';
import { getSortedChinese505Hymns } from '@/features/hymnal/Chinese505Hymnal';
import { getEnglishHymnUrl } from '@/features/hymnal/EnglishHymnal';
import {
  type BulletinHymnPresentation,
  getBulletinHymnChoices,
  resolveBulletinHymnPresentation,
} from '@/services/BulletinHymnalService';
import { act, fireEvent, screen } from '@testing-library/react-native';
import { addNetworkStateListener, getNetworkStateAsync, type NetworkState } from 'expo-network';
import * as WebBrowser from 'expo-web-browser';
import { createElement, useState } from 'react';
import { AccessibilityInfo, Linking, Platform, StyleSheet } from 'react-native';
import { renderWithPreferences } from './helpers/render-preferences';
import { getSheetHosts } from './helpers/sheets';

// What a hymn in the bulletin opens (#757), and what it says offline (#805).

jest.mock('expo-network', () => ({
  getNetworkStateAsync: jest.fn(),
  addNetworkStateListener: jest.fn(),
}));

const OFFLINE = { isConnected: false, isInternetReachable: false } as NetworkState;
const ONLINE = { isConnected: true, isInternetReachable: true } as NetworkState;
let networkListeners: ((state: NetworkState) => void)[] = [];
let openURL: jest.SpyInstance;

beforeEach(() => {
  networkListeners = [];
  jest.mocked(addNetworkStateListener).mockImplementation((listener) => {
    networkListeners.push(listener);
    return {
      remove: () => {
        networkListeners = networkListeners.filter((each) => each !== listener);
      },
    } as ReturnType<typeof addNetworkStateListener>;
  });
  jest.mocked(getNetworkStateAsync).mockResolvedValue(ONLINE);
  openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
});

const hymn = (english: string, language: SupportedLanguage = 'en', chinese = '') =>
  resolveBulletinHymnPresentation({ english, chinese }, language);
const choiceIds = (presentation: BulletinHymnPresentation) =>
  getBulletinHymnChoices(presentation).map(({ id }) => id);

const JOYFUL = 'AH 12 Joyful, Joyful, We Adore Thee';

describe('the choices a hymn has', () => {
  it('are its hymnal, piano and singing for a hymn with a piano video', () => {
    expect(choiceIds(hymn(JOYFUL))).toEqual(['hymnal', 'piano', 'singing']);
    // The same hymn for a Chinese reader, 16 in the 505.
    expect(choiceIds(hymn(JOYFUL, 'zh'))).toEqual(['hymnal', 'piano', 'singing']);
  });

  it('leave out piano where the hymn, or its hymnal, has none', () => {
    // Not in the piano playlist.
    expect(choiceIds(hymn('SDAH 30'))).toEqual(['hymnal', 'singing']);
    // Only in the 506, which has no piano videos: its hymn 1 isn't the 505's.
    const only506 = hymn('', 'zh', '第1首 聖哉真神');
    expect(only506.destination?.hymnalId).toBe('chinese-hymnal-506');
    expect(choiceIds(only506)).toEqual(['hymnal', 'singing']);
  });

  it('are only the hymnal for a number its hymnal has no hymn for', () => {
    const known = new Set(getSortedChinese505Hymns().map(({ number }) => number));
    const missing = Array.from({ length: 505 }, (_, index) => index + 1)
      .filter((number) => !known.has(number))
      .map((number) => hymn('', 'zh', `${number}`))
      .find(({ destination }) => destination && destination.hymnNumber === undefined);
    // The case may go away as the hymnals' data fills in.
    expect(
      choiceIds(missing ?? { displayText: '1', destination: { hymnalId: 'chinese-hymnal-505', route: '/' } }),
    ).toEqual(['hymnal']);
  });

  it('are only a YouTube search for a song no hymnal has, and nothing for an empty slot', () => {
    expect(choiceIds(hymn('A Made-Up Song No Hymnal Has'))).toEqual(['search']);
    expect(choiceIds(hymn(''))).toEqual([]);
  });
});

const onOpenHymnal = jest.fn();

// The sheet as the bulletin shows it, which a choice closes.
function OpenSheet({ presentation }: Readonly<{ presentation: BulletinHymnPresentation }>) {
  const [visible, setVisible] = useState(true);
  return createElement(BulletinHymnSheet, {
    hymn: presentation,
    onDismiss: () => setVisible(false),
    onOpenHymnal,
    visible,
  });
}
const settle = () =>
  act(async () => {
    for (let step = 0; step < 10; step += 1) await Promise.resolve();
  });
const show = async (language: SupportedLanguage = 'en', presentation = hymn(JOYFUL, language)) => {
  await renderWithPreferences(createElement(OpenSheet, { presentation }), { language });
  await settle();
};
const sheetIsOpen = () => getSheetHosts(screen)[0]?.props.isOpen;
// The phone says the sheet has finished closing.
const sheetCloses = async () => {
  await act(async () => (getSheetHosts(screen)[0].props.onDidDisappear as () => void)());
  await settle();
};
const choose = async (id: string) => {
  await fireEvent.press(screen.getByTestId(`bulletin-hymn-${id}`));
  await settle();
};

describe('the sheet', () => {
  it("is titled with the hymn's number and name, with a Close button", async () => {
    await show();
    expect(screen.getByRole('header', { name: '12. Joyful, Joyful, We Adore Thee' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Close' })).toBeTruthy();
  });

  it.each([
    [
      'en',
      'Hymnal, The sheet music opens on a web page.',
      'Piano only, Accompaniment, on YouTube',
      'With singing, Recordings, on YouTube',
    ],
    ['zh', '詩歌本, 歌詞在網頁上開啟，只有簡體字版。', '鋼琴伴奏, YouTube 伴奏影片', '演唱, YouTube 演唱影片'],
    ['zh-cn', '诗歌本, 歌词在网页上打开。', '钢琴伴奏, YouTube 伴奏视频', '演唱, YouTube 演唱视频'],
    [
      'es',
      'Himnario, La partitura se abre en una página web.',
      'Solo piano, Acompañamiento, en YouTube',
      'Cantado, Grabaciones, en YouTube',
    ],
  ] as const)(
    'says in %s what each choice opens, and that the words are on a web page (#795)',
    async (language, hymnal, piano, singing) => {
      await show(language);
      // Each one leaves the app, so each is a link.
      expect(screen.getByRole('link', { name: hymnal })).toBeTruthy();
      expect(screen.getByRole('link', { name: piano })).toBeTruthy();
      expect(screen.getByRole('link', { name: singing })).toBeTruthy();
    },
  );

  it('says an outside page is in Simplified when an English reader gets a Chinese hymn', async () => {
    await show('en', hymn('', 'en', '第1首 聖哉真神'));
    expect(screen.getByText('The words open on a web page, in Simplified Chinese.')).toBeTruthy();
    expect(screen.queryByTestId('bulletin-hymn-piano')).toBeNull();
  });

  it.each([
    ['en', 'Search YouTube, This song isn’t in the app’s hymnals.'],
    ['zh', '在 YouTube 搜尋, 應用程式的詩歌本中沒有這首詩歌。'],
    ['zh-cn', '在 YouTube 搜索, 应用的诗歌本中没有这首诗歌。'],
    ['es', 'Buscar en YouTube, Este canto no está en los himnarios de la app.'],
  ] as const)('says why a song has only a YouTube search, in %s', async (language, label) => {
    await show(language, hymn('A Made-Up Song No Hymnal Has', language));
    expect(screen.getByRole('link', { name: label })).toBeTruthy();
    expect(screen.queryByTestId('bulletin-hymn-hymnal')).toBeNull();
  });

  it('draws its names in bold in English', async () => {
    await show();
    expect(StyleSheet.flatten(screen.getByText('Piano only').props.style).fontWeight).toBe('700');
  });

  it("never draws Chinese heavier than semibold", async () => {
    await show('zh');
    for (const text of ['詩歌本', '鋼琴伴奏', '演唱', '16. 快樂頌']) {
      const { fontWeight } = StyleSheet.flatten(screen.getByText(text).props.style);
      expect(Number(fontWeight ?? 400)).toBeLessThanOrEqual(600);
    }
  });

  it('opens the hymn’s own page of sheet music or words once the sheet has gone, a tap sooner (#795)', async () => {
    const openBrowser = jest.spyOn(WebBrowser, 'openBrowserAsync').mockResolvedValue({} as never);
    await show();
    await choose('hymnal');
    expect(sheetIsOpen()).toBe(false);
    expect(openBrowser).not.toHaveBeenCalled();
    await sheetCloses();
    // The page the hymnal's card for it opens, in the app's own browser,
    // without the hymnal on the way.
    expect(openBrowser).toHaveBeenCalledTimes(1);
    expect(openBrowser.mock.calls[0][0]).toBe(getEnglishHymnUrl(12));
    expect(onOpenHymnal).not.toHaveBeenCalled();
    openBrowser.mockRestore();
  });

  it('opens the hymnal in the app for a hymn it has no number for, which needs no connection', async () => {
    const presentation = { displayText: '1', destination: { hymnalId: 'chinese-hymnal-505', route: '/home/chinese-505-hymnal' } } as const;
    await show('en', presentation as never);
    expect(screen.getByRole('button', { name: 'Hymnal, Its page in this app.' })).toBeTruthy();
    await choose('hymnal');
    await sheetCloses();
    expect(onOpenHymnal).toHaveBeenCalledWith(presentation.destination);
    expect(openURL).not.toHaveBeenCalled();
  });

  it.each([
    ['piano', 'https://www.youtube.com/watch?v=NCIYV5vWaSc'],
    ['singing', expect.stringMatching(/^https:\/\/www\.youtube\.com\/results\?search_query=SDA%20Hymnal%201985/)],
  ] as const)("opens the hymn page's own %s link once the sheet has gone", async (id, url) => {
    await show();
    await choose(id);
    expect(openURL).not.toHaveBeenCalled();
    await sheetCloses();
    expect(openURL).toHaveBeenCalledTimes(1);
    expect(openURL).toHaveBeenCalledWith(url);
  });

  it('opens only once for a double tap', async () => {
    await show();
    const piano = screen.getByTestId('bulletin-hymn-piano');
    // The second before the first has heard whether the phone is online.
    await act(async () => {
      void fireEvent.press(piano);
      void fireEvent.press(piano);
    });
    await settle();
    await sheetCloses();
    expect(openURL).toHaveBeenCalledTimes(1);
  });
});

describe('the sheet offline (#805)', () => {
  it.each([
    ['en', 'No connection: the videos need the internet.', 'Piano only, Needs the internet', 'With singing, Needs the internet'],
    ['zh', '沒有網路連線：影片需要網路。', '鋼琴伴奏, 需要網路', '演唱, 需要網路'],
    ['zh-cn', '没有网络连接：视频需要网络。', '钢琴伴奏, 需要网络', '演唱, 需要网络'],
    ['es', 'Sin conexión: los videos necesitan internet.', 'Solo piano, Necesita internet', 'Cantado, Necesita internet'],
  ] as const)('says in %s that the videos need the internet, and opens none', async (language, note, piano, singing) => {
    jest.mocked(getNetworkStateAsync).mockResolvedValue(OFFLINE);
    await show(language);
    // Read out as it appears: by Android and the web as a live region.
    let region = screen.getByText(note).parent;
    while (region && !region.props.accessibilityLiveRegion) region = region.parent;
    expect(region?.props.accessibilityLiveRegion).toBe('polite');
    for (const name of [piano, singing]) {
      expect(screen.getByRole('link', { name, disabled: true })).toBeTruthy();
    }
    await choose('piano');
    await choose('singing');
    expect(sheetIsOpen()).toBe(true);
    expect(openURL).not.toHaveBeenCalled();
  });

  it("dims a video's name, but not why it's dimmed", async () => {
    jest.mocked(getNetworkStateAsync).mockResolvedValue(OFFLINE);
    await show();
    expect(StyleSheet.flatten(screen.getByText('Piano only').props.style).opacity).toBeLessThan(1);
    for (const reason of screen.getAllByText('Needs the internet')) {
      expect(StyleSheet.flatten(reason.props.style).opacity ?? 1).toBe(1);
    }
    expect(StyleSheet.flatten(screen.getByText('Hymnal').props.style).opacity).toBe(1);
  });

  it('still opens the hymn, in the app, and says so', async () => {
    jest.mocked(getNetworkStateAsync).mockResolvedValue(OFFLINE);
    await show();
    expect(screen.getByRole('button', { name: 'Hymnal, Its page in this app.' })).toBeTruthy();
    await choose('hymnal');
    await sheetCloses();
    expect(onOpenHymnal).toHaveBeenCalledTimes(1);
    expect(openURL).not.toHaveBeenCalled();
  });

  it("opens the hymn in the app when the phone has only just gone offline, though it said web page", async () => {
    await show();
    expect(screen.getByRole('link', { name: 'Hymnal, The sheet music opens on a web page.' })).toBeTruthy();
    jest.mocked(getNetworkStateAsync).mockResolvedValue(OFFLINE);
    await choose('hymnal');
    await sheetCloses();
    expect(onOpenHymnal).toHaveBeenCalledTimes(1);
    expect(openURL).not.toHaveBeenCalled();
  });

  it('covers a song with only a YouTube search', async () => {
    jest.mocked(getNetworkStateAsync).mockResolvedValue(OFFLINE);
    await show('en', hymn('A Made-Up Song No Hymnal Has'));
    expect(screen.getByRole('link', { name: 'Search YouTube, Needs the internet', disabled: true })).toBeTruthy();
    await choose('search');
    expect(openURL).not.toHaveBeenCalled();
  });

  it('says nothing for a hymn with no videos to open', async () => {
    jest.mocked(getNetworkStateAsync).mockResolvedValue(OFFLINE);
    await show('en', { displayText: '1', destination: { hymnalId: 'chinese-hymnal-505', route: '/' } });
    expect(screen.queryByText(/^No connection/)).toBeNull();
  });

  it('follows the connection while the sheet is open, and stops watching once it closes', async () => {
    await show();
    expect(networkListeners).toHaveLength(1);
    await act(async () => networkListeners[0](OFFLINE));
    expect(screen.getAllByText('Needs the internet')).toHaveLength(2);
    await act(async () => networkListeners[0](ONLINE));
    expect(screen.queryByText('Needs the internet')).toBeNull();
    expect(screen.getByRole('link', { name: 'Piano only, Accompaniment, on YouTube' })).toBeEnabled();

    await fireEvent.press(screen.getByRole('button', { name: 'Close' }));
    expect(networkListeners).toHaveLength(0);
  });

  it("asks the phone again at the tap, when the app hasn't heard it's offline", async () => {
    await show();
    // The connection goes, and no change has been reported.
    jest.mocked(getNetworkStateAsync).mockResolvedValue(OFFLINE);
    await choose('piano');
    expect(openURL).not.toHaveBeenCalled();
    expect(sheetIsOpen()).toBe(true);
    expect(screen.getByRole('link', { name: 'Piano only, Needs the internet', disabled: true })).toBeTruthy();
    expect(screen.getByText('No connection: the videos need the internet.')).toBeTruthy();

    // Back online, the same tap opens it.
    jest.mocked(getNetworkStateAsync).mockResolvedValue(ONLINE);
    await act(async () => networkListeners[0](ONLINE));
    await choose('piano');
    await sheetCloses();
    expect(openURL).toHaveBeenCalledTimes(1);
  });

  it("opens the video as before when the phone can't say whether it's online", async () => {
    jest.mocked(getNetworkStateAsync).mockRejectedValue(new Error('unknown'));
    await show();
    expect(screen.queryByText('Needs the internet')).toBeNull();
    await choose('piano');
    await sheetCloses();
    expect(openURL).toHaveBeenCalledTimes(1);
  });

  it('tells VoiceOver too, which has no live regions', async () => {
    jest.replaceProperty(Platform, 'OS', 'ios');
    const announce = jest
      .spyOn(AccessibilityInfo, 'announceForAccessibility')
      .mockImplementation(() => undefined);
    await show();
    expect(announce).not.toHaveBeenCalled();
    await act(async () => networkListeners[0](OFFLINE));
    expect(announce).toHaveBeenCalledTimes(1);
    expect(announce).toHaveBeenCalledWith('No connection: the videos need the internet.');
  });
});
