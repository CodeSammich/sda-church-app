import { CHURCH_LATITUDE, CHURCH_LONGITUDE } from '@/constants/ExternalLinks';
import type { SupportedLanguage } from '@/constants/LanguageContext';
import { getAnnouncementNotifications } from '@/modules/announcement-notifications';
import {
  BULLETIN_LOCATION_STORAGE_KEY,
  fetchBulletin,
  getBulletinAnnouncements,
  getUpcomingSabbathDates,
  readCachedBulletin,
  type Bulletin,
} from '@/services/BulletinService';
import { getSunTimes } from '@/services/SunTimesService';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Linking } from 'react-native';

/**
 * The notice of a week's announcements (#709), the app's second kind of
 * notification. docs/UI_UX.md has the policy every notification follows, and
 * docs/feature_designs/announcements.md the design.
 *
 * - On Friday morning, of the coming Sabbath's announcements as the bulletin
 *   has them: what staff typed in the sheet's Announcements cell. No one
 *   presses anything to send it, and an edit before Friday morning changes
 *   what goes out. An empty cell sends nothing.
 * - Off until the member turns it on, since phones ask first: the Bulletin
 *   page's one-time sheet explains it before the phone's question (#933), the
 *   bulletin offers it below the announcements, once, and You → Announcement
 *   notifications turns it on or off. Never asked at launch.
 * - At most one a Sabbath, for the member's bulletin location (the tab they
 *   last chose), in the app's language, at 9 am on the Friday before it. A
 *   phone that only hears of it later that day posts it then, until sunset or
 *   8 pm, whichever comes first, so none comes during the Sabbath. Nothing
 *   more if it changes after that. Quiet: no sound or vibration.
 * - Made on the phone: the app checks the bulletin when it opens, and every
 *   few hours in the background (services/AnnouncementNotificationTask.ts),
 *   and hands the notice to the phone (modules/announcement-notifications),
 *   which posts it at its time, even with the app closed. Nothing about the
 *   member leaves the phone.
 */

export const ANNOUNCEMENT_NOTIFICATIONS_STORAGE_KEY = 'announcementNotifications';
// The bulletin's offer: shown until the member answers it, then never.
export const ANNOUNCEMENT_OFFER_STORAGE_KEY = 'announcementNotificationsOffer';
// The Bulletin page's one-time sheet (#933): 'shown' once it has come up,
// whatever the member chose.
export const ANNOUNCEMENT_PROMPT_STORAGE_KEY = 'announcementNotificationsPrompt';
// The app's language, as the root layout saves it.
const LANGUAGE_STORAGE_KEY = 'user-language';

/** A tap opens the bulletin, through the app's own link (app/+native-intent.tsx). */
export const ANNOUNCEMENT_NOTICE_URL = 'sdachurchapp://home/bulletin';

// When on Friday a notice may come, in the phone's hours: from 9 am, and
// never after 8 pm, even where sunset is later.
export const ANNOUNCEMENT_NOTICE_HOUR = 9;
export const ANNOUNCEMENT_DAY_END_HOUR = 20;

type Words = Readonly<{
  channel: string;
  channelDescription: string;
  title: (location: string) => string;
  queens: string;
  brooklyn: string;
}>;

const WORDS: Readonly<Record<SupportedLanguage, Words>> = {
  en: {
    channel: 'Announcements',
    channelDescription: 'The week’s announcements, on Friday mornings',
    title: (location) => `Announcements · ${location}`,
    queens: 'Queens',
    brooklyn: 'Brooklyn',
  },
  zh: {
    channel: '報告事項',
    channelDescription: '本週的報告事項，每週五早上',
    title: (location) => `報告事項 · ${location}`,
    queens: '皇后區',
    brooklyn: '布魯克林',
  },
  'zh-cn': {
    channel: '报告事项',
    channelDescription: '本周的报告事项，每周五早上',
    title: (location) => `报告事项 · ${location}`,
    queens: '皇后区',
    brooklyn: '布鲁克林',
  },
  es: {
    channel: 'Anuncios',
    channelDescription: 'Los anuncios de la semana, los viernes por la mañana',
    title: (location) => `Anuncios · ${location}`,
    queens: 'Queens',
    brooklyn: 'Brooklyn',
  },
};

const words = (language: SupportedLanguage) => WORDS[language] ?? WORDS.en;

type Location = 'queens' | 'brooklyn';

/** The notice's title, as "Announcements · Queens", in the app's language. */
export const getAnnouncementNoticeTitle = (language: SupportedLanguage, location: Location) =>
  words(language).title(words(language)[location]);

// Sunset at the church on a day, or 6 pm there where it can't be worked out.
const sunsetOn = (day: Date) => {
  const sunset = getSunTimes(CHURCH_LATITUDE, CHURCH_LONGITUDE, day)?.sunset;
  if (sunset) return sunset.getTime();
  const fallback = new Date(day);
  fallback.setHours(18, 0, 0, 0);
  return fallback.getTime();
};

const dayBefore = (sabbath: string, days: number) => {
  const day = new Date(`${sabbath}T12:00:00`);
  day.setDate(day.getDate() - days);
  return day;
};

/**
 * When a Sabbath's notice may come: on the Friday before it, from 9 am to
 * sunset, when the Sabbath begins, or 8 pm, whichever is first.
 */
export const getAnnouncementNoticeWindow = (sabbath: string) => {
  const friday = dayBefore(sabbath, 1);
  const opens = new Date(friday);
  opens.setHours(ANNOUNCEMENT_NOTICE_HOUR, 0, 0, 0);
  const late = new Date(friday);
  late.setHours(ANNOUNCEMENT_DAY_END_HOUR, 0, 0, 0);
  return { opens: opens.getTime(), closes: Math.min(sunsetOn(friday), late.getTime()) };
};

/** The Sabbath a notice now is for: the coming one, or the next once it has begun. */
export const getAnnouncementNoticeSabbath = (now = Date.now()) => {
  const [coming, next] = getUpcomingSabbathDates(new Date(now));
  return now < getAnnouncementNoticeWindow(coming).closes ? coming : next;
};

/**
 * When a Sabbath's notice goes out, found at `now`: Friday at 9 am, or at
 * once if that has passed. Null once it's too late.
 */
export const getAnnouncementNoticeTime = (now: number, sabbath: string): number | null => {
  const { opens, closes } = getAnnouncementNoticeWindow(sabbath);
  const at = Math.max(now, opens);
  return at < closes ? at : null;
};

/**
 * The notice for a location's announcements in a bulletin, in the app's
 * language, or none: each on its own line, as the bulletin shows them (#862
 * may make it two).
 */
export const getAnnouncementNoticeText = (bulletin: Bulletin, location: Location, language: SupportedLanguage) => {
  const place = bulletin[location];
  const text = (place ? getBulletinAnnouncements(place, language) : []).filter(Boolean).join('\n');
  return text ? { title: getAnnouncementNoticeTitle(language, location), body: text } : null;
};

export const getAnnouncementNoticeId = (sabbath: string) => `announcements:${sabbath}`;

const system = () => getAnnouncementNotifications();

const readLocation = async (): Promise<Location> =>
  (await AsyncStorage.getItem(BULLETIN_LOCATION_STORAGE_KEY).catch(() => null)) === 'brooklyn' ? 'brooklyn' : 'queens';

const readLanguage = async (): Promise<SupportedLanguage> => {
  const saved = await AsyncStorage.getItem(LANGUAGE_STORAGE_KEY).catch(() => null);
  return saved === 'zh' || saved === 'zh-cn' || saved === 'es' ? saved : 'en';
};

const readEnabled = async () =>
  (await AsyncStorage.getItem(ANNOUNCEMENT_NOTIFICATIONS_STORAGE_KEY).catch(() => null)) === 'on';

/**
 * Looks at the coming Sabbath's bulletin and sets the notice, or takes away
 * the one waiting when there's nothing to notify of. From the app's root when
 * it opens or comes back, and from the background check. The stored copy does
 * while it's current, so this asks the API at most every half hour.
 */
export const checkAnnouncementNotice = async (now = Date.now()) => {
  const notices = system();
  if (!notices?.available) return 'unavailable';
  if (!(await readEnabled())) {
    await notices.cancel();
    return 'off';
  }
  const permission = await notices.getPermission().catch(() => null);
  if (!permission?.granted || !(await notices.isChannelOn().catch(() => false))) return 'not-allowed';

  const sabbath = getAnnouncementNoticeSabbath(now);
  const id = getAnnouncementNoticeId(sabbath);
  if ((await notices.getPosted()).includes(id)) return 'posted';
  const at = getAnnouncementNoticeTime(now, sabbath);
  if (at === null) {
    await notices.cancel();
    return 'too-late';
  }

  const stored = await readCachedBulletin(sabbath, now);
  const bulletin = stored?.fresh ? stored.bulletin : await fetchBulletin(sabbath).catch(() => stored?.bulletin);
  // Offline, with nothing stored: whatever waits stays.
  if (!bulletin) return 'no-bulletin';
  const [location, language] = await Promise.all([readLocation(), readLanguage()]);
  const notice = getAnnouncementNoticeText(bulletin, location, language);
  if (!notice) {
    await notices.cancel();
    return 'none';
  }
  return notices.schedule({
    id,
    ...notice,
    url: ANNOUNCEMENT_NOTICE_URL,
    at,
    until: getAnnouncementNoticeWindow(sabbath).closes,
  });
};

let enabled = false;
let granted = false;
let channelOn = true;
let language: SupportedLanguage = 'en';
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((listener) => listener());

/** Whether the phone can show them, so the You tab and the bulletin offer them: not on the web, or before Android 8. */
export const hasAnnouncementNotifications = () => !!system()?.available;

/** What the switch shows: on only if the member wants them and the phone allows them. */
export const getAnnouncementNotificationsOn = () => enabled && granted && channelOn;

export const subscribeAnnouncementNotifications = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

/** Whether the phone allows them, as after the member changed it in Settings. */
export const refreshAnnouncementNotificationPermission = async () => {
  const notices = system();
  const permission = await notices?.getPermission().catch(() => null);
  granted = !!permission?.granted;
  channelOn = (await notices?.isChannelOn().catch(() => true)) ?? true;
  notify();
};

// The background check, loaded when first needed, so tests of this file
// needn't have Expo's task packages.
const task = () =>
  require('@/services/AnnouncementNotificationTask') as typeof import('@/services/AnnouncementNotificationTask');

/** From the app's root: the member's choice, the channel's words, and a check, as the app opens. */
export const loadAnnouncementNotifications = async (appLanguage: SupportedLanguage) => {
  const notices = system();
  if (!notices?.available) return;
  language = appLanguage;
  enabled = await readEnabled();
  notify();
  await notices.setChannel(words(language).channel, words(language).channelDescription).catch(() => undefined);
  await refreshAnnouncementNotificationPermission();
  await (enabled ? task().startAnnouncementCheck() : task().stopAnnouncementCheck()).catch(() => undefined);
  await checkAnnouncementNotice().catch(() => undefined);
};

/**
 * The switch in the You tab, and the bulletin's offer. Turned on, the phone's
 * question comes at once, or, where the phone won't ask again or the member
 * turned the channel off, its settings open, where the member can allow them.
 */
export const setAnnouncementNotificationsEnabled = async (value: boolean) => {
  const notices = system();
  if (!notices?.available) return;
  enabled = value;
  notify();
  await AsyncStorage.setItem(ANNOUNCEMENT_NOTIFICATIONS_STORAGE_KEY, value ? 'on' : 'off');
  await AsyncStorage.setItem(ANNOUNCEMENT_OFFER_STORAGE_KEY, 'answered');
  if (!value) {
    await notices.cancel();
    await task().stopAnnouncementCheck().catch(() => undefined);
    return;
  }
  await task().startAnnouncementCheck().catch(() => undefined);
  let permission = await notices.getPermission();
  if (!permission.granted && permission.canAskAgain) {
    permission = await notices.requestPermission();
  } else if (!permission.granted) {
    await notices.openSettings().catch(() => Linking.openSettings());
  } else if (!(await notices.isChannelOn())) {
    await notices.openSettings();
  }
  await refreshAnnouncementNotificationPermission();
  await checkAnnouncementNotice().catch(() => undefined);
};

/** Whether the bulletin still offers them: until the member answers, and while they're off. */
export const shouldOfferAnnouncementNotifications = async () =>
  hasAnnouncementNotifications() &&
  !getAnnouncementNotificationsOn() &&
  (await AsyncStorage.getItem(ANNOUNCEMENT_OFFER_STORAGE_KEY).catch(() => 'answered')) === null;

/**
 * Whether the Bulletin page's one-time sheet comes up (#933): once, on a
 * phone that can show the notice, while it isn't on, and only where the
 * phone can still ask, or needs no asking. Not where the phone's question
 * was turned down for good or the channel is off, which only Settings can
 * change, and not for a member who turned the You tab's switch off.
 */
export const shouldShowAnnouncementPrompt = async () => {
  const notices = system();
  if (!notices?.available) return false;
  const [shown, stored] = await Promise.all([
    AsyncStorage.getItem(ANNOUNCEMENT_PROMPT_STORAGE_KEY).catch(() => 'shown'),
    AsyncStorage.getItem(ANNOUNCEMENT_NOTIFICATIONS_STORAGE_KEY).catch(() => 'off'),
  ]);
  if (shown !== null || stored === 'off') return false;
  const permission = await notices.getPermission().catch(() => null);
  if (!permission) return false;
  if (!permission.granted) return permission.canAskAgain;
  return stored !== 'on' && (await notices.isChannelOn().catch(() => false));
};

/** The sheet has come up: it never comes again. */
export const markAnnouncementPromptShown = async () => {
  await AsyncStorage.setItem(ANNOUNCEMENT_PROMPT_STORAGE_KEY, 'shown');
};

/** Not now, on the bulletin's offer: it doesn't come back; the You tab's switch stays. */
export const declineAnnouncementNotifications = async () => {
  await AsyncStorage.setItem(ANNOUNCEMENT_OFFER_STORAGE_KEY, 'answered');
};

export const resetAnnouncementNotificationsForTests = () => {
  enabled = false;
  granted = false;
  channelOn = true;
  language = 'en';
  listeners.clear();
};
