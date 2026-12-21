import type { SupportedLanguage } from '@/constants/LanguageContext';
import pages from './pages.json';

/**
 * The 52 Sabbath Encouragement readings (安息日勉言) the Brooklyn bulletin
 * prints, one a week (#936). pages.json is built from the Apps Script's own
 * copy, google-apps-script/SabbathEncouragement.gs, by
 * scripts/build-sabbath-encouragement.cjs: the same Chinese, the printed
 * bulletin's Traditional, and English in which Ellen G. White's quotations
 * are her original wording (scripts/match-sabbath-encouragement-originals.cjs),
 * the Bible's are BSB, and the compiler's headings are machine translated. test/sabbath-encouragement.test.ts keeps the text and
 * the week-to-page rule below in step with the Apps Script.
 */
export type SabbathEncouragementParagraph = Readonly<{
  heading?: boolean;
  simplified: string;
  traditional: string;
  english: string;
  /**
   * original: Ellen G. White's quotations in her own English, found in her
   * writings (references such as PP 47). pending: a quotation whose original
   * wasn't found yet, shown as a machine translation and marked as one.
   * Without it: a heading or Bible text.
   */
  englishSource?: 'original' | 'pending';
  references?: readonly string[];
}>;

export type SabbathEncouragementPage = Readonly<{
  page: number;
  paragraphs: readonly SabbathEncouragementParagraph[];
}>;

export const SABBATH_ENCOURAGEMENT_PAGES = pages as readonly SabbathEncouragementPage[];

// As in SabbathEncouragement.gs: page 20 is the Sabbath of 2026-08-22, each
// Sabbath after it is the next page, and after page 52 it starts again at 1.
export const SABBATH_ENCOURAGEMENT_ANCHOR_DATE = '2026-08-22';
export const SABBATH_ENCOURAGEMENT_ANCHOR_PAGE = 20;
export const SABBATH_ENCOURAGEMENT_PAGE_COUNT = 52;

const DAY = 24 * 60 * 60 * 1000;

const parseDateKey = (dateKey: string) => {
  const [year, month, day] = dateKey.substring(0, 10).split('-').map(Number);
  return Date.UTC(year, month - 1, day);
};

/** The reading for a Sabbath, given as YYYY-MM-DD, as the bulletin picks it. */
export const getSabbathEncouragementPageNumber = (dateKey: string) => {
  const weeks = Math.floor(
    (parseDateKey(dateKey) - parseDateKey(SABBATH_ENCOURAGEMENT_ANCHOR_DATE)) / (7 * DAY),
  );
  const count = SABBATH_ENCOURAGEMENT_PAGE_COUNT;
  return (((SABBATH_ENCOURAGEMENT_ANCHOR_PAGE - 1 + weeks) % count) + count) % count + 1;
};

const toDateKey = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

/**
 * The coming Sabbath, today included, as YYYY-MM-DD in the phone's own time:
 * on a Thursday, the Sabbath two days later, whose reading the Flushing
 * Fellowship studies that evening.
 */
export const getComingSabbathDateKey = (now: Date = new Date()) => {
  const sabbath = new Date(now.getFullYear(), now.getMonth(), now.getDate() + ((6 - now.getDay() + 7) % 7));
  return toDateKey(sabbath);
};

/** The date of the Sabbath a page is read on, on or after a given Sabbath. */
export const getSabbathDateKeyForPage = (page: number, fromDateKey: string) => {
  const from = getSabbathEncouragementPageNumber(fromDateKey);
  return addSabbathWeeks(
    fromDateKey,
    (page - from + SABBATH_ENCOURAGEMENT_PAGE_COUNT) % SABBATH_ENCOURAGEMENT_PAGE_COUNT,
  );
};

/** The Sabbath some weeks before (negative) or after a given one. */
export const addSabbathWeeks = (dateKey: string, weeks: number) =>
  new Date(parseDateKey(dateKey) + weeks * 7 * DAY).toISOString().substring(0, 10);

/** A YYYY-MM-DD date as a local Date, for formatAppDate. */
export const dateKeyToLocalDate = (dateKey: string) => {
  const [year, month, day] = dateKey.substring(0, 10).split('-').map(Number);
  return new Date(year, month - 1, day);
};

export const isSabbathEncouragementDateKey = (value: unknown): value is string =>
  typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(parseDateKey(value));

export const getSabbathEncouragementPage = (page: number) =>
  SABBATH_ENCOURAGEMENT_PAGES[
    (((Math.round(page) - 1) % SABBATH_ENCOURAGEMENT_PAGE_COUNT) + SABBATH_ENCOURAGEMENT_PAGE_COUNT) %
      SABBATH_ENCOURAGEMENT_PAGE_COUNT
  ];

/** Chinese in the reader's script: Simplified for 简体, else Traditional. */
export const getChineseText = (paragraph: SabbathEncouragementParagraph, language: SupportedLanguage) =>
  language === 'zh-cn' ? paragraph.simplified : paragraph.traditional;

/** A Chinese heading without the PDF's spacing: 一、安息日的设立. */
export const getChineseHeading = (paragraph: SabbathEncouragementParagraph, language: SupportedLanguage) =>
  getChineseText(paragraph, language).replace(/、\s+/, '、').replace(/\s+/g, ' ');

/** A reading's title, such as 二十一、當謹守安息日的邊緣, in the reader's language. */
export const getSabbathEncouragementTitle = (page: SabbathEncouragementPage, language: SupportedLanguage) =>
  language === 'zh' || language === 'zh-cn'
    ? getChineseHeading(page.paragraphs[0], language)
    : page.paragraphs[0].english;

export type SabbathEncouragementView = 'chinese' | 'english' | 'both';

/** Chinese readers start in Chinese; everyone else, Spanish included, in English. */
export const getDefaultSabbathEncouragementView = (language: SupportedLanguage): SabbathEncouragementView =>
  language === 'zh' || language === 'zh-cn' ? 'chinese' : 'english';
