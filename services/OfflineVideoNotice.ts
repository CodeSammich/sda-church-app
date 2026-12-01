import { Platform } from 'react-native';
import { showAppAlert, type LocalizedText } from '@/components/AppAlert';
import { isPhoneOffline } from '@/hooks/usePhoneOffline';

// What a button that opens a video says, instead of opening YouTube, when the
// phone is offline (#805). The title is the Bible audio popup's, which also
// says there is no connection (BibleAudioOfflineLine.ts).
const TITLE: LocalizedText = {
  en: 'No connection',
  zh: '沒有網路',
  'zh-cn': '没有网络',
  es: 'Sin conexión',
};
export const OFFLINE_VIDEO_MESSAGE: LocalizedText = {
  en: 'Videos need the internet. Connect, then tap again.',
  zh: '影片需要網路。連上網路後，請再點一次。',
  'zh-cn': '视频需要网络。连接网络后，请再点一次。',
  es: 'Los videos necesitan internet. Conéctate y vuelve a tocar.',
};

/** How long a tap waits for the phone to say whether it's online. */
export const OFFLINE_CHECK_LIMIT_MS = 1000;

const showNotice = () => showAppAlert(TITLE, OFFLINE_VIDEO_MESSAGE);

// A tap while the phone is still being asked does nothing. Only the question
// counts, not the opening: a link that never finished opening would leave
// every video button dead.
let asking = false;

/**
 * The phone's answer, or online if it takes longer than the limit. A late
 * answer is dropped: the race has ended, so it can't show a notice or open
 * anything. The timer is cleared as soon as the answer comes.
 */
const isOfflineWithinLimit = () =>
  new Promise<boolean>((resolve) => {
    const timer = setTimeout(() => resolve(false), OFFLINE_CHECK_LIMIT_MS);
    void isPhoneOffline().then((offline) => {
      clearTimeout(timer);
      resolve(offline);
    });
  });

/**
 * Runs `open`, which opens a video, unless the phone says it's offline. Then
 * it shows a notice in the app, since YouTube would only show its own error
 * after leaving the app. It asks the phone at each tap and keeps nothing, so
 * the next tap online works. If the phone can't say, or hasn't within a
 * second, `open` runs.
 *
 * On the web, a link opens in a new tab, which a browser only allows during
 * the tap itself, so there the answer is `navigator.onLine`, read at once with
 * no `await` before `open`. Only an explicit `false` counts as offline.
 */
export const openVideoIfOnline = (open: () => void | Promise<void>): Promise<void> | void => {
  if (Platform.OS === 'web') {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return showNotice();
    return open();
  }
  if (asking) return Promise.resolve();
  asking = true;
  return (async () => {
    const offline = await isOfflineWithinLimit().finally(() => {
      asking = false;
    });
    if (offline) showNotice();
    else await open();
  })();
};
