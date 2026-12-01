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

/**
 * Runs `open`, which opens a video, unless the phone says it's offline. Then
 * it shows a notice in the app, since YouTube would only show its own error
 * after leaving the app. It asks the phone at each tap and keeps nothing, so
 * the next tap online works. If the phone can't say, or hasn't yet, `open` runs.
 */
export const openVideoIfOnline = async (open: () => void | Promise<void>) => {
  if (await isPhoneOffline()) {
    showAppAlert(TITLE, OFFLINE_VIDEO_MESSAGE);
    return;
  }
  await open();
};
