import type { SupportedLanguage } from '@/constants/LanguageContext';

/**
 * The online reader of the Chinese Union Mission's SDA Bible app (#554). The
 * Library links its Chinese books here, Ellen G. White's included. A book's page is `/library/work/<slug>`:
 * `egw-<book id>` for her books, `m-<number>` for the others.
 */
export const SDA_BIBLE_READER_ORIGIN = 'https://read.sdabible.org';

/** The reader's interface languages: Traditional and Simplified Chinese, and English. */
const READER_INTERFACE: Readonly<Record<SupportedLanguage, 'tc' | 'cn' | 'en'>> = {
  zh: 'tc',
  'zh-cn': 'cn',
  en: 'en',
  es: 'en',
};

/**
 * A reader link that opens in the app's script, through the reader's `ui`
 * parameter. Links to other sites come back unchanged.
 */
export const withSdaBibleInterface = (url: string, language: SupportedLanguage) => {
  if (!url.startsWith(`${SDA_BIBLE_READER_ORIGIN}/`)) return url;
  return `${url}${url.includes('?') ? '&' : '?'}ui=${READER_INTERFACE[language]}`;
};

/** A book of Ellen G. White's in the reader, by the Mission's book id. */
export const getSdaBibleEgwBookUrl = (bookId: number) =>
  `${SDA_BIBLE_READER_ORIGIN}/library/work/egw-${bookId}`;

