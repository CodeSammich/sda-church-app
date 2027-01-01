import { AppAlertHost, getAppAlertForTests, resetAppAlertsForTests } from '@/components/AppAlert';
import { customLightTheme } from '@/constants/Themes';
import type { SupportedLanguage } from '@/constants/LanguageContext';
import HomeScreen from '@/app/(tabs)/index';
import { createHymnRowStyles, HymnRow } from '@/features/hymnal/HymnRow';
import { OFFLINE_CHECK_LIMIT_MS, openVideoIfOnline } from '@/services/OfflineVideoNotice';
import { act, fireEvent } from '@testing-library/react-native';
import { getNetworkStateAsync, type NetworkState } from 'expo-network';
import { createElement } from 'react';
import { Linking, Platform } from 'react-native';
import { renderWithPreferences } from './helpers/render-preferences';

// Offline, the buttons that open YouTube say so in the app instead (#805).

jest.mock('expo-network', () => ({
  getNetworkStateAsync: jest.fn(),
  addNetworkStateListener: jest.fn(() => ({ remove: jest.fn() })),
}));
jest.mock('expo-router', () => ({
  router: { push: jest.fn() },
  Stack: { Screen: () => null },
  useLocalSearchParams: () => ({}),
}));
jest.mock('expo-web-browser', () => ({ openBrowserAsync: jest.fn() }));

const OFFLINE = { isConnected: false, isInternetReachable: false } as NetworkState;
const ONLINE = { isConnected: true, isInternetReachable: true } as NetworkState;
const MESSAGES: Record<SupportedLanguage, [title: string, message: string]> = {
  en: ['No connection', 'Videos need the internet. Connect, then tap again.'],
  zh: ['沒有網路', '影片需要網路。連上網路後，請再點一次。'],
  'zh-cn': ['没有网络', '视频需要网络。连接网络后，请再点一次。'],
  es: ['Sin conexión', 'Los videos necesitan internet. Conéctate y vuelve a tocar.'],
};
const CLOSE: Record<SupportedLanguage, string> = { en: 'Close', zh: '關閉', 'zh-cn': '关闭', es: 'Cerrar' };
const LANGUAGES = Object.keys(MESSAGES) as SupportedLanguage[];

let openURL: jest.SpyInstance;
beforeEach(() => {
  resetAppAlertsForTests();
  jest.mocked(getNetworkStateAsync).mockResolvedValue(ONLINE);
  openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
});

const alertText = () => {
  const alert = getAppAlertForTests();
  return alert && [alert.title, alert.message];
};

describe('openVideoIfOnline', () => {
  it('opens the video online, and again after the phone has been offline', async () => {
    const open = jest.fn();
    await openVideoIfOnline(open);
    expect(open).toHaveBeenCalledTimes(1);
    expect(alertText()).toBeNull();

    jest.mocked(getNetworkStateAsync).mockResolvedValue(OFFLINE);
    await openVideoIfOnline(open);
    expect(open).toHaveBeenCalledTimes(1);
    expect(getAppAlertForTests()?.message).toEqual(expect.objectContaining({ en: MESSAGES.en[1] }));

    // Back online: the next tap works, with nothing remembered.
    jest.mocked(getNetworkStateAsync).mockResolvedValue(ONLINE);
    await openVideoIfOnline(open);
    expect(open).toHaveBeenCalledTimes(2);
  });

  it.each(LANGUAGES)('says it in %s, as a notice with no buttons', async (language) => {
    jest.mocked(getNetworkStateAsync).mockResolvedValue(OFFLINE);
    const open = jest.fn();
    await openVideoIfOnline(open);
    const alert = getAppAlertForTests()!;
    expect(open).not.toHaveBeenCalled();
    expect(alert.buttons).toEqual([]);
    expect([(alert.title as any)[language], (alert.message as any)[language]]).toEqual(MESSAGES[language]);
  });

  it('opens it when the phone has no answer, or the check fails', async () => {
    const open = jest.fn();
    jest.mocked(getNetworkStateAsync).mockResolvedValue({} as NetworkState);
    await openVideoIfOnline(open);
    jest.mocked(getNetworkStateAsync).mockRejectedValue(new Error('no answer'));
    await openVideoIfOnline(open);
    jest.mocked(getNetworkStateAsync).mockResolvedValue(undefined as unknown as NetworkState);
    await openVideoIfOnline(open);
    expect(open).toHaveBeenCalledTimes(3);
    expect(alertText()).toBeNull();
  });
});

describe('a tap that waits for the phone', () => {
  afterEach(() => jest.useRealTimers());

  const never = () => new Promise<NetworkState>(() => undefined);

  it('opens the video after a second with no answer, and ignores a late one', async () => {
    jest.useFakeTimers();
    let answer: (state: NetworkState) => void = () => undefined;
    jest.mocked(getNetworkStateAsync).mockReturnValue(new Promise((resolve) => (answer = resolve)));
    const open = jest.fn();
    const tap = openVideoIfOnline(open);
    await jest.advanceTimersByTimeAsync(OFFLINE_CHECK_LIMIT_MS - 1);
    expect(open).not.toHaveBeenCalled();
    await jest.advanceTimersByTimeAsync(1);
    await tap;
    expect(open).toHaveBeenCalledTimes(1);

    // The answer arrives late, saying offline: nothing more happens.
    answer(OFFLINE);
    await jest.advanceTimersByTimeAsync(10);
    expect(open).toHaveBeenCalledTimes(1);
    expect(getAppAlertForTests()).toBeNull();
  });

  it('clears its timer when the answer comes in time', async () => {
    jest.useFakeTimers();
    jest.mocked(getNetworkStateAsync).mockResolvedValue(ONLINE);
    await openVideoIfOnline(jest.fn());
    expect(jest.getTimerCount()).toBe(0);
  });

  it('opens the video once for a double tap, then works again', async () => {
    jest.useFakeTimers();
    jest.mocked(getNetworkStateAsync).mockReturnValue(never());
    const open = jest.fn();
    const first = openVideoIfOnline(open);
    const second = openVideoIfOnline(open);
    await jest.advanceTimersByTimeAsync(OFFLINE_CHECK_LIMIT_MS);
    await Promise.all([first, second]);
    expect(open).toHaveBeenCalledTimes(1);

    jest.mocked(getNetworkStateAsync).mockResolvedValue(ONLINE);
    await openVideoIfOnline(open);
    expect(open).toHaveBeenCalledTimes(2);
  });

  it('keeps working when a video never finishes opening', async () => {
    jest.mocked(getNetworkStateAsync).mockResolvedValue(ONLINE);
    const stuck = jest.fn(() => new Promise<void>(() => undefined));
    void openVideoIfOnline(stuck);
    await new Promise((resolve) => setImmediate(resolve));
    expect(stuck).toHaveBeenCalledTimes(1);

    const next = jest.fn();
    await openVideoIfOnline(next);
    expect(next).toHaveBeenCalledTimes(1);
  });
});

describe('on the web', () => {
  const setOnLine = (value: boolean | undefined) =>
    Object.defineProperty(globalThis, 'navigator', { value: { onLine: value }, configurable: true });
  const originalOS = Platform.OS;
  beforeEach(() => {
    Platform.OS = 'web';
  });
  afterEach(() => {
    Platform.OS = originalOS;
  });

  it('opens the link during the tap, before anything is awaited', () => {
    setOnLine(true);
    const open = jest.fn();
    void openVideoIfOnline(open);
    expect(open).toHaveBeenCalledTimes(1);
    expect(getNetworkStateAsync).not.toHaveBeenCalled();
  });

  it('opens it when the browser does not say', () => {
    setOnLine(undefined);
    const open = jest.fn();
    void openVideoIfOnline(open);
    expect(open).toHaveBeenCalledTimes(1);
  });

  it('shows the notice, and opens nothing, only for an explicit false', () => {
    setOnLine(false);
    const open = jest.fn();
    void openVideoIfOnline(open);
    expect(open).not.toHaveBeenCalled();
    expect(getAppAlertForTests()?.message).toEqual(expect.objectContaining({ en: MESSAGES.en[1] }));
  });
});

const hymnRow = (labelsLanguage: SupportedLanguage = 'en') =>
  createElement(HymnRow, {
    hymnalId: 'sdah-1985-en',
    hymn: { number: 12, title: 'Joyful, Joyful, We Adore Thee' },
    highlighted: false,
    labels: {
      hymnTitle: (_hymnalId, title) => title,
      opensOnWebPage: () => '',
      withSinging: `Sung ${labelsLanguage}`,
      pianoOnly: `Piano ${labelsLanguage}`,
      youtubeHint: '',
      scriptureHint: '',
      scriptureReference: (_hymnalId, reference) => reference,
      crossReference: (_hymnalId, number) => `${number}`,
      crossReferenceLabel: () => '',
      crossReferenceHint: '',
      noChineseVersion: '',
    },
    styles: createHymnRowStyles(1, 1, false),
    onOpenScripture: jest.fn(),
    onOpenCrossReference: jest.fn(),
  });

const press = async (view: { getByText: (text: string) => any }, text: string) => {
  await act(async () => {
    fireEvent.press(view.getByText(text));
  });
};

describe.each(LANGUAGES)('the hymnal page buttons in %s', (language) => {
  const hostAndRow = () => createElement('View', null, hymnRow(language), createElement(AppAlertHost));

  it.each(['Sung', 'Piano'])('%s opens YouTube online and shows the message offline', async (button) => {
    const view = await renderWithPreferences(hostAndRow(), { language });
    const text = `${button} ${language}`;

    await press(view, text);
    expect(openURL).toHaveBeenCalledTimes(1);
    openURL.mockClear();

    jest.mocked(getNetworkStateAsync).mockResolvedValue(OFFLINE);
    await press(view, text);
    expect(openURL).not.toHaveBeenCalled();
    expect(view.getByText(MESSAGES[language][1])).toBeTruthy();
    expect(view.getByText(MESSAGES[language][0])).toBeTruthy();
    await act(async () => fireEvent.press(view.getByRole('button', { name: CLOSE[language] })));
    expect(view.queryByText(MESSAGES[language][1])).toBeNull();

    jest.mocked(getNetworkStateAsync).mockResolvedValue(ONLINE);
    await press(view, text);
    expect(openURL).toHaveBeenCalledTimes(1);
  });
});

describe.each(LANGUAGES)('the Watch Livestream tile in %s', (language) => {
  const TILE: Record<SupportedLanguage, string> = {
    en: 'Watch Livestream',
    zh: '觀看直播',
    'zh-cn': '观看直播',
    es: 'Ver Transmisión',
  };

  it('opens YouTube online, and shows the message offline', async () => {
    const view = await renderWithPreferences(
      createElement('View', null, createElement(HomeScreen), createElement(AppAlertHost)),
      { language, theme: customLightTheme },
    );
    const tile = () => view.getByLabelText(new RegExp(`^${TILE[language]}`));

    await act(async () => fireEvent.press(tile()));
    expect(openURL).toHaveBeenCalledWith(expect.stringContaining('youtube.com'));
    openURL.mockClear();

    jest.mocked(getNetworkStateAsync).mockResolvedValue(OFFLINE);
    await act(async () => fireEvent.press(tile()));
    expect(openURL).not.toHaveBeenCalled();
    expect(view.getByText(MESSAGES[language][1])).toBeTruthy();
    await act(async () => fireEvent.press(view.getByRole('button', { name: CLOSE[language] })));

    jest.mocked(getNetworkStateAsync).mockResolvedValue(ONLINE);
    await act(async () => fireEvent.press(tile()));
    expect(openURL).toHaveBeenCalledTimes(1);
  });
});
