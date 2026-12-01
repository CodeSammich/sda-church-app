/**
 * The hymnals on the hymnal page, in one place: each one's hymns, cover,
 * links, own route, and the cross-references between their rows.
 */

import { openYouTubeSearch, openYouTubeVideo } from '@/constants/ExternalLinks';
import type { ImageSourcePropType } from 'react-native';
import {
  getChinese505PianoUrl,
  getSortedChinese505Hymns,
  openChinese505Hymn,
} from './Chinese505Hymnal';
import {
  getChinese506YouTubeUrl,
  getSortedChinese506Hymns,
  openChinese506Hymn,
} from './Chinese506Hymnal';
import {
  type Chinese707Version,
  getSortedChinese707Hymns,
  openChinese707Hymn,
} from './Chinese707Hymnal';
import { getEnglishHymnPianoUrl, getSortedHymns, openHymnal } from './EnglishHymnal';
import type { HymnalBookId } from './HymnalLabels';
import {
  getHymnalCrossReferences,
  getHymnEquivalents,
  type HymnNumber,
} from './HymnalNumberMappings';
import { getRoutedHymns } from './HymnalRouting';
import { normalizeHymnalSearchText } from './HymnalSearch';

export type HymnalHymn = Readonly<{
  number: number | string;
  title: string;
  /** English hymns only; the row links it to the Bible. */
  scriptureReference?: string;
}>;

export type HymnalDefinition = Readonly<{
  id: HymnalBookId;
  language: 'en' | 'zh';
  /** The hymnal's own route, which opens the hymnal page with it selected. */
  route: string;
  cover: ImageSourcePropType;
  getHymns: () => readonly HymnalHymn[];
  /** Opens the hymn's sheet music in the browser. */
  openHymn: (hymnNumber: number | string) => void;
  /** Opens the hymn's own recording, or else a YouTube search for it. */
  openRecording: (hymn: HymnalHymn) => void;
  /** The hymn's piano accompaniment, for a hymnal that has them. */
  getAccompanimentUrl?: (hymn: HymnalHymn) => string | undefined;
}>;

export const HYMNAL_SELECTION_ROUTE = '/home/hymnal-selection';

// Each catalog is built once, the first time its hymnal is shown.
const once = <T,>(load: () => T) => {
  let value: T | undefined;
  return () => (value ??= load());
};

const chineseRecording =
  (edition: number, getYouTubeUrl?: (hymnNumber: number) => string | undefined) =>
  (hymn: HymnalHymn) => {
    const youtubeUrl = getYouTubeUrl?.(Number(hymn.number));
    if (youtubeUrl) {
      openYouTubeVideo(youtubeUrl);
    } else {
      openYouTubeSearch(`${edition}版赞美诗 ${hymn.number} ${hymn.title}`);
    }
  };

const chinese707 = (
  id: HymnalBookId,
  version: Chinese707Version,
  route: string,
  cover: ImageSourcePropType,
): HymnalDefinition => ({
  id,
  language: 'zh',
  route,
  cover,
  getHymns: once(() => getSortedChinese707Hymns(version)),
  openHymn: (hymnNumber) => openChinese707Hymn(version, hymnNumber),
  openRecording: chineseRecording(707),
});

export const HYMNALS: Record<HymnalBookId, HymnalDefinition> = {
  'sdah-1985-en': {
    id: 'sdah-1985-en',
    language: 'en',
    route: '/home/english-hymnal',
    cover: require('../../assets/images/hymnals/sdah-1985.jpg'),
    getHymns: once(() => getSortedHymns('en')),
    openHymn: openHymnal,
    openRecording: (hymn) => openYouTubeSearch(`SDA Hymnal 1985 ${hymn.title}`),
    getAccompanimentUrl: (hymn) => getEnglishHymnPianoUrl(hymn.number),
  },
  'chinese-hymnal-505': {
    id: 'chinese-hymnal-505',
    language: 'zh',
    route: '/home/chinese-505-hymnal',
    cover: require('../../assets/images/hymnals/chinese-505-hymnal.jpg'),
    getHymns: once(getSortedChinese505Hymns),
    openHymn: (hymnNumber) => openChinese505Hymn(Number(hymnNumber)),
    openRecording: chineseRecording(505),
    getAccompanimentUrl: (hymn) => getChinese505PianoUrl(Number(hymn.number)),
  },
  'chinese-hymnal-506': {
    id: 'chinese-hymnal-506',
    language: 'zh',
    route: '/home/chinese-506-hymnal',
    cover: require('../../assets/images/hymnals/chinese-506-hymnal.jpg'),
    getHymns: once(getSortedChinese506Hymns),
    openHymn: (hymnNumber) => openChinese506Hymn(Number(hymnNumber)),
    openRecording: chineseRecording(506, getChinese506YouTubeUrl),
  },
  'chinese-hymnal-707-v3': chinese707(
    'chinese-hymnal-707-v3',
    3,
    '/home/chinese-707-standard-hymnal',
    require('../../assets/images/hymnals/chinese-707-leather-bound.jpg'),
  ),
  'chinese-hymnal-707-v2': chinese707(
    'chinese-hymnal-707-v2',
    2,
    '/home/chinese-707-four-part-hymnal',
    require('../../assets/images/hymnals/chinese-707-four-part-harmony.jpg'),
  ),
  'chinese-hymnal-707-v1': chinese707(
    'chinese-hymnal-707-v1',
    1,
    '/home/chinese-707-new-simplified-hymnal',
    require('../../assets/images/hymnals/chinese-707-simplified-notation.jpg'),
  ),
};

const ENGLISH_HYMNALS: readonly HymnalBookId[] = ['sdah-1985-en'];
const CHINESE_HYMNALS: readonly HymnalBookId[] = [
  'chinese-hymnal-505',
  'chinese-hymnal-506',
  'chinese-hymnal-707-v3',
  'chinese-hymnal-707-v2',
  'chinese-hymnal-707-v1',
];

/** The hymnals in the app language's order: its own hymnals first. */
export const getHymnalOrder = (language: string): readonly HymnalBookId[] =>
  language === 'zh' || language === 'zh-cn'
    ? [...CHINESE_HYMNALS, ...ENGLISH_HYMNALS]
    : [...ENGLISH_HYMNALS, ...CHINESE_HYMNALS];

export const isHymnalBookId = (value: unknown): value is HymnalBookId =>
  typeof value === 'string' && Object.prototype.hasOwnProperty.call(HYMNALS, value);

const hymnNumbersByHymnal = new Map<HymnalBookId, Set<string>>();

const hasHymn = (hymnalId: HymnalBookId, hymnNumber: number | string) => {
  let numbers = hymnNumbersByHymnal.get(hymnalId);
  if (!numbers) {
    numbers = new Set(HYMNALS[hymnalId].getHymns().map((hymn) => hymn.number.toString()));
    hymnNumbersByHymnal.set(hymnalId, numbers);
  }
  return numbers.has(hymnNumber.toString());
};

export type HymnCrossReference = Readonly<{
  hymnalId: HymnalBookId;
  number: HymnNumber;
  /** Whether the other hymnal's catalog has the hymn to show. */
  available: boolean;
}>;

/**
 * The same hymn in other hymnals, from every cross-reference table that has
 * this hymnal (HymnalNumberMappings), such as 505 numbers for a 1985 hymn and
 * 1985 numbers for a 505 hymn. A hymn can map to several.
 */
export const getHymnCrossReferences = (
  hymnalId: HymnalBookId,
  hymnNumber: HymnNumber,
): readonly HymnCrossReference[] =>
  getHymnEquivalents(hymnalId, hymnNumber).map(({ hymnalId: targetHymnalId, number }) => ({
    hymnalId: targetHymnalId,
    number,
    available: hasHymn(targetHymnalId, number),
  }));

/**
 * Whether an English hymn is known to have no Chinese version (#839): a
 * cross-reference table to a Chinese hymnal marks it with an asterisk (`null`
 * in HymnalNumberMappings.json), as the church's printed 1985 ↔ 505 sheet
 * does for 100, Great Is Thy Faithfulness, and it maps to no Chinese hymnal.
 * A hymn the sheet doesn't list says nothing: it may have one.
 */
export const hasNoChineseVersion = (hymnalId: HymnalBookId, hymnNumber: HymnNumber) => {
  if (HYMNALS[hymnalId].language !== 'en') return false;
  const chineseHymnalIds = (Object.keys(HYMNALS) as HymnalBookId[]).filter(
    (other) => HYMNALS[other].language === 'zh',
  );
  return (
    !getHymnEquivalents(hymnalId, hymnNumber).some(({ hymnalId: other }) =>
      chineseHymnalIds.includes(other),
    ) &&
    chineseHymnalIds.some((other) => getHymnalCrossReferences(hymnalId, hymnNumber, other) === null)
  );
};

const searchTextByHymn = new WeakMap<HymnalHymn, string>();

const getSearchText = (hymn: HymnalHymn) => {
  let text = searchTextByHymn.get(hymn);
  if (text === undefined) {
    text = normalizeHymnalSearchText(`${hymn.title}\n${hymn.scriptureReference || ''}`);
    searchTextByHymn.set(hymn, text);
  }
  return text;
};

/**
 * The hymns a hymnal shows. A routed hymn number shows just that hymn, as the
 * old hymnal pages did (see getRoutedHymns). Otherwise the search matches the
 * number, the title, and an English hymn's scripture reference, with
 * Traditional and Simplified Chinese alike, and an exact number comes first.
 */
export const getDisplayedHymns = (
  hymns: readonly HymnalHymn[],
  hymnNum: string | undefined,
  query: string,
): readonly HymnalHymn[] => {
  const normalizedQuery = normalizeHymnalSearchText(query);
  if (!hymnNum && !normalizedQuery) return hymns;
  const numberText = (hymn: HymnalHymn) => hymn.number.toString().toLocaleLowerCase();
  const matches = getRoutedHymns(hymns, hymnNum, (hymn) =>
    !normalizedQuery ||
      numberText(hymn).includes(normalizedQuery) ||
      getSearchText(hymn).includes(normalizedQuery),
  );
  if (!normalizedQuery) return matches;

  const exactIndex = matches.findIndex((hymn) => numberText(hymn) === normalizedQuery);
  return exactIndex > 0
    ? [matches[exactIndex], ...matches.slice(0, exactIndex), ...matches.slice(exactIndex + 1)]
    : matches;
};
