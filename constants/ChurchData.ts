export const CHURCH_LOCATIONS = [
  {
    address: '76-06 41st Ave, Elmhurst, Queens, NY 11373',
    searchQuery: 'New York Chinese Seventh-day Adventist Church',
    icon: 'church' as const,
  },
  {
    address: '53-18 4th Ave (3F), Brooklyn, NY 11220',
    searchQuery: '53-18 4th Ave, Brooklyn, NY 11220',
    icon: 'church' as const,
  },
  {
    address: '143-11 Willets Point Blvd, Whitestone, Queens, NY 11357',
    searchQuery:
      'New York Theological Education Center - Chinese Online School of Theology',
    icon: 'church' as const,
  },
];

export const CHURCH_LOCATION_LABELS = {
  en: [
    'Elmhurst Church',
    'Brooklyn Church (Bay Ridge)',
    'Flushing Fellowship (Mandarin)',
  ],
  zh: ['艾姆赫斯特教會', '布魯克林教會 (Bay Ridge)', '法拉盛團契 (晚餐與靈修) (國語)'],
  'zh-cn': [
    '艾姆赫斯特教会',
    '布鲁克林教会 (Bay Ridge)',
    '法拉盛团契 (晚餐与灵修) (普通话)',
  ],
  es: [
    'Iglesia de Elmhurst',
    'Iglesia de Brooklyn (Bay Ridge)',
    'Compañerismo en Flushing (Cena y Devoción) (Mandarín)',
  ],
};

export type SupportedDataLang = keyof typeof CHURCH_LOCATION_LABELS;

/**
 * Helper to get the correct location names based on language
 */
export const getLocationNames = (lang: string): string[] => {
  return CHURCH_LOCATION_LABELS[lang as SupportedDataLang] || CHURCH_LOCATION_LABELS.en;
};

/** A floor of a church building, named in the reader's language where it shows. */
export type ChurchFloor = 'f1' | 'f2' | 'f3' | 'basement';

/** Which part of a Sabbath an event is, for a page that names only some of them. */
export type SabbathEventKind = 'song' | 'sabbathSchool' | 'youth' | 'worship' | 'lunch' | 'afternoon';

export interface SabbathEvent {
  /** The event's name on Sabbath Worship (app/(tabs)/home/worship.tsx), by key. */
  name: string;
  kind: SabbathEventKind;
  /** When it starts, as a clock reads in English, such as '10:30 AM'. */
  start: string;
  /** When it ends, where the schedule gives one. */
  end?: string;
  floors: readonly ChurchFloor[];
  icon: string;
}

/**
 * Each church's Saturday, in order: one list, which Sabbath Worship and Your
 * first visit both read (#823), so a changed time changes everywhere at once.
 * Elmhurst's worship service starts between 11:30 and 11:40 from week to
 * week, and the app gives 11:40 (the church, 2026-11-27). Brooklyn's is
 * 11:30 AM to 1:00 PM, as its printed bulletin says (the maintainer,
 * 2026-12-01). Its lunch was at 12:30 PM, so it now starts when worship ends,
 * which the pastor is asked to confirm (#825).
 */
export const SABBATH_SCHEDULES: Readonly<Record<'elmhurst' | 'brooklyn', readonly SabbathEvent[]>> = {
  elmhurst: [
    { name: 'song', kind: 'song', start: '10:00 AM', floors: ['f3'], icon: 'music-note' },
    { name: 'ss', kind: 'sabbathSchool', start: '10:30 AM', floors: ['f2', 'f3'], icon: 'forum' },
    { name: 'youth', kind: 'youth', start: '10:30 AM', floors: ['f2'], icon: 'account-group' },
    { name: 'worship', kind: 'worship', start: '11:40 AM', floors: ['f3'], icon: 'church' },
    { name: 'lunch', kind: 'lunch', start: '1:00 PM', floors: ['basement'], icon: 'silverware-fork-knife' },
    { name: 'choir', kind: 'afternoon', start: '2:00 PM', floors: ['f2'], icon: 'microphone' },
    { name: 'seminary', kind: 'afternoon', start: '3:00 PM', end: '6:00 PM', floors: ['f2'], icon: 'school' },
  ],
  brooklyn: [
    { name: 'brooklynSS', kind: 'sabbathSchool', start: '10:00 AM', end: '11:30 AM', floors: ['f3'], icon: 'music-note' },
    { name: 'brooklynWorship', kind: 'worship', start: '11:30 AM', end: '1:00 PM', floors: ['f3'], icon: 'church' },
    { name: 'brooklynLunch', kind: 'lunch', start: '1:00 PM', floors: ['f3'], icon: 'silverware-fork-knife' },
  ],
};

/**
 * An event's time as Sabbath Worship shows it, in every language: '10:30 AM',
 * or a span such as '10:00 - 11:30 AM', which names AM or PM once when both
 * ends share it.
 */
export const formatSabbathEventTime = ({ start, end }: Pick<SabbathEvent, 'start' | 'end'>) => {
  if (!end) return start;
  const [startClock, startHalf] = start.split(' ');
  const [, endHalf] = end.split(' ');
  return startHalf === endHalf ? `${startClock} - ${end}` : `${start} - ${end}`;
};

const isChinese = (language: string) => language === 'zh' || language === 'zh-cn';

// 上午, 中午, 下午 or 晚上, before a Chinese time, from its English clock.
const chineseDayPart = (time: string, pm: boolean) => {
  const hour = Number(time.split(':')[0]);
  if (!pm) return '上午';
  if (hour === 12) return '中午';
  return hour >= 6 ? '晚上' : '下午';
};

/**
 * A time such as '10:30 AM' in the reader's language: 10:30 AM in English,
 * 上午10:30 in Chinese (中午 for the noon hour, 晚上 from 6 PM) and
 * 10:30 a. m. in Spanish, with no-break spaces, so it never splits across
 * lines. Written out by hand, not with Intl, which Hermes writes in English
 * for Chinese (constants/DateFormat.ts).
 */
export const formatClockTime = (clock: string, language: string) => {
  const [time, half] = clock.split(' ');
  const pm = half === 'PM';
  if (isChinese(language)) return `${chineseDayPart(time, pm)}${time}`;
  if (language === 'es') return `${time}\u00a0${pm ? 'p.\u00a0m.' : 'a.\u00a0m.'}`;
  return `${time}\u00a0${half}`;
};

/**
 * From one time to another, naming the part of the day once where both share
 * it: 6:30 – 9:00 PM, 晚上6:30–9:00, or 6:30 – 9:00 p. m.
 */
export const formatClockSpan = (start: string, end: string, language: string) => {
  const [startTime, startHalf] = start.split(' ');
  const [endTime, endHalf] = end.split(' ');
  const sameHalf = startHalf === endHalf;
  if (isChinese(language)) {
    const samePart = chineseDayPart(startTime, startHalf === 'PM') === chineseDayPart(endTime, endHalf === 'PM');
    return `${formatClockTime(start, language)}–${samePart ? endTime : formatClockTime(end, language)}`;
  }
  return `${sameHalf ? startTime : formatClockTime(start, language)} – ${formatClockTime(end, language)}`;
};

/**
 * The Flushing Fellowship's Thursday evening, as Fellowships gives it: the
 * gathering, with its dinner first.
 */
export const THURSDAY_GATHERING = { start: '6:30 PM', end: '9:00 PM' } as const;

/** The first event of a church's Saturday of the given kind. */
export const findSabbathEvent = (church: keyof typeof SABBATH_SCHEDULES, kind: SabbathEventKind) =>
  SABBATH_SCHEDULES[church].find((event) => event.kind === kind);

/**
 * The nearest subway stations and lines, buses, and train to each place in
 * CHURCH_LOCATIONS, in its order, from the MTA's own schedules (#823). Station
 * and route names are the MTA's, in English in every language, as on the
 * signs, each station on a line of its own, its lines never split. Only
 * service that runs when the place meets: the M stops at Jackson Heights on
 * weekdays only, so it's left out of a Saturday.
 */
export const CHURCH_TRANSIT: readonly { subway?: readonly string[]; bus: readonly string[]; train?: string }[] = [
  {
    subway: ['74 St–Broadway (7)', 'Jackson Hts–Roosevelt Av (E,\u00a0F,\u00a0R)'],
    bus: ['Q32', 'Q33', 'Q47', 'Q49', 'Q53-SBS', 'Q70-SBS'],
    train: 'LIRR Woodside',
  },
  {
    subway: ['53 St (R)', '59 St (N,\u00a0R)'],
    bus: ['B11', 'B37', 'B63'],
  },
  {
    bus: ['Q20', 'Q44-SBS', 'Q50', 'Q61'],
  },
];
