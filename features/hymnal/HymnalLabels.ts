import type { SupportedLanguage } from '@/constants/LanguageContext';
import { simplifiedToTraditional } from '@/services/ChineseScript';

/** Every hymnal the app lists, by the ID its search, routes, and mappings use. */
export type HymnalBookId =
  | 'sdah-1985-en'
  | 'chinese-hymnal-505'
  | 'chinese-hymnal-506'
  | 'chinese-hymnal-707-v1'
  | 'chinese-hymnal-707-v2'
  | 'chinese-hymnal-707-v3';

/**
 * Each hymnal's name, as "Title — Edition". The hymnal page shows the two
 * parts on separate lines; search results show the whole name.
 */
export const HYMNAL_LABELS: Record<HymnalBookId, Record<SupportedLanguage, string>> = {
  'sdah-1985-en': {
    en: 'SDA Hymnal — 1985 Edition',
    zh: '英文 SDA 詩歌本 — 1985 年版',
    'zh-cn': '英文 SDA 诗歌本 — 1985 年版',
    es: 'Himnario ASD — Edición 1985',
  },
  'chinese-hymnal-505': {
    en: 'Chinese Hymnal — 505 Edition',
    zh: '中文讚美詩 — 505 版',
    'zh-cn': '中文赞美诗 — 505 版',
    es: 'Himnario Chino — Edición 505',
  },
  'chinese-hymnal-506': {
    en: 'Chinese Hymnal — 506 Edition',
    zh: '中文讚美詩 — 506 版',
    'zh-cn': '中文赞美诗 — 506 版',
    es: 'Himnario Chino — Edición 506',
  },
  'chinese-hymnal-707-v1': {
    en: 'Hymns of Praise — 707 New Simplified Notation',
    zh: '頌讚詩歌 — 707 新編簡譜版',
    'zh-cn': '颂赞诗歌 — 707 新编简谱版',
    es: 'Himnos de Alabanza — Edición 707 de Notación Simplificada Nueva',
  },
  'chinese-hymnal-707-v2': {
    en: 'Hymns of Praise — 707 Four-Part Harmony',
    zh: '頌讚詩歌 — 707 簡譜四聲部版',
    'zh-cn': '颂赞诗歌 — 707 简谱四声部版',
    es: 'Himnos de Alabanza — Edición 707 a Cuatro Voces',
  },
  'chinese-hymnal-707-v3': {
    en: 'Hymns of Praise — 707 Standard Edition',
    zh: '頌讚詩歌 — 707 標準版',
    'zh-cn': '颂赞诗歌 — 707 标准版',
    es: 'Himnos de Alabanza — Edición 707 Estándar',
  },
};

export const getHymnalLabel = (hymnalId: HymnalBookId, language: string) =>
  HYMNAL_LABELS[hymnalId][language as SupportedLanguage] ||
  HYMNAL_LABELS[hymnalId].en;

/** A hymnal's name split into its title and edition, such as "SDA Hymnal" and "1985 Edition". */
export const getHymnalTitleParts = (hymnalId: HymnalBookId, language: string) => {
  const [title, edition = ''] = getHymnalLabel(hymnalId, language).split(' — ');
  return { title, edition };
};

/**
 * Each hymnal's shortest name, beside a hymn number: on cross-reference chips
 * ("English · 82"), and for screen readers on a verse's hymn rows in the
 * Bible ("Hymn 122, English: …", #870).
 */
const HYMNAL_SHORT_LABELS: Record<HymnalBookId, Record<SupportedLanguage, string>> = {
  'sdah-1985-en': { en: 'English', zh: '英文', 'zh-cn': '英文', es: 'Inglés' },
  'chinese-hymnal-505': { en: 'Chinese 505', zh: '中文 505', 'zh-cn': '中文 505', es: 'Chino 505' },
  'chinese-hymnal-506': { en: 'Chinese 506', zh: '中文 506', 'zh-cn': '中文 506', es: 'Chino 506' },
  'chinese-hymnal-707-v1': {
    en: '707 New Simplified',
    zh: '707 新編簡譜',
    'zh-cn': '707 新编简谱',
    es: '707 Notación Simplificada',
  },
  'chinese-hymnal-707-v2': {
    en: '707 Four-Part',
    zh: '707 四聲部',
    'zh-cn': '707 四声部',
    es: '707 Cuatro Voces',
  },
  'chinese-hymnal-707-v3': {
    en: '707 Standard',
    zh: '707 標準版',
    'zh-cn': '707 标准版',
    es: '707 Estándar',
  },
};

export const getHymnalShortLabel = (hymnalId: HymnalBookId, language: string) =>
  HYMNAL_SHORT_LABELS[hymnalId][language as SupportedLanguage] ||
  HYMNAL_SHORT_LABELS[hymnalId].en;

/**
 * A hymn's title in the reader's script (#795). The Chinese hymnals' titles
 * are kept in Simplified, as their web pages have them, so the 繁體中文 app
 * shows them in Traditional. Every other language shows them as kept.
 */
export const getHymnTitle = (hymnalId: HymnalBookId, title: string, language: string) =>
  language === 'zh' && hymnalId !== 'sdah-1985-en' ? simplifiedToTraditional(title) : title;

/**
 * What a hymn's videos are called, and what its page says about its words:
 * the same on the hymnal page and in the sheet a bulletin hymn opens (#757).
 */
const HYMN_LINK_LABELS: Record<
  SupportedLanguage,
  Readonly<{
    /** The recording's label, which tells it apart from a piano accompaniment. */
    withSinging: string;
    pianoOnly: string;
    englishWebPage: string;
    chineseWebPage: string;
  }>
> = {
  en: {
    withSinging: 'With singing',
    pianoOnly: 'Piano only',
    englishWebPage: 'The sheet music opens on a web page.',
    chineseWebPage: 'The words open on a web page, in Simplified Chinese.',
  },
  zh: {
    withSinging: '演唱',
    pianoOnly: '鋼琴伴奏',
    englishWebPage: '樂譜在網頁上開啟。',
    // Only a Simplified copy of the words is online.
    chineseWebPage: '歌詞在網頁上開啟，只有簡體字版。',
  },
  'zh-cn': {
    withSinging: '演唱',
    pianoOnly: '钢琴伴奏',
    englishWebPage: '乐谱在网页上打开。',
    chineseWebPage: '歌词在网页上打开。',
  },
  es: {
    withSinging: 'Cantado',
    pianoOnly: 'Solo piano',
    englishWebPage: 'La partitura se abre en una página web.',
    chineseWebPage: 'La letra se abre en una página web, en chino simplificado.',
  },
};

export const getHymnLinkLabels = (language: string) =>
  HYMN_LINK_LABELS[language as SupportedLanguage] || HYMN_LINK_LABELS.en;

/**
 * Where a hymn's words or sheet music open: a web page, and for a Chinese
 * hymnal that they're in Simplified, since no Traditional copy is online (#795).
 */
export const getHymnWebPageNote = (hymnalId: HymnalBookId, language: string) => {
  const labels = getHymnLinkLabels(language);
  return hymnalId === 'sdah-1985-en' ? labels.englishWebPage : labels.chineseWebPage;
};
