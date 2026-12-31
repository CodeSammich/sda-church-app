import type { SupportedLanguage } from '@/constants/LanguageContext';

/**
 * The word-by-word (逐字) study editions (#935): a Bible text with a learner's
 * language under each of its words. A new language pair needs an entry here,
 * its files in assets/bible, and its place in SUPPORTED_TRANSLATIONS.
 * See docs/feature_designs/word_by_word_english.md.
 */
export interface WordByWordEdition {
  /** The Bible whose text, books, and verse numbers it has. */
  textOf: string;
  /**
   * The Bible whose verse is under each verse and is read after its words. It
   * always shows, whatever the reader's dual-language setting, because it's
   * part of the edition.
   */
  verseTranslationId: string;
  /** What each word means (scripts/build-word-by-word-edition.mjs). */
  words: 'word-by-word/cuv-en';
  /** When the recording says each word. */
  wordTimes: 'word-by-word/cuv-en-times';
  /** The recording that says every word, as services/BibleAudioSources.ts names narrators. */
  narrator: 'cuv-word-by-word';
  /** What the Bible picker calls it. */
  names: Readonly<Record<SupportedLanguage, string>>;
}

const CUV_ENGLISH = {
  verseTranslationId: 'BSB',
  words: 'word-by-word/cuv-en',
  wordTimes: 'word-by-word/cuv-en-times',
  narrator: 'cuv-word-by-word',
} as const;

export const WORD_BY_WORD_EDITIONS: Readonly<Record<string, WordByWordEdition>> = {
  cmn_cuv_eng: {
    ...CUV_ENGLISH,
    textOf: 'cmn_cuv',
    names: {
      en: 'CUV/BSB (Learn English)',
      zh: 'CUV/BSB (繁體・英文學習版)',
      'zh-cn': 'CUV/BSB (繁体・英文学习版)',
      es: 'CUV/BSB (aprender inglés)',
    },
  },
  cmn_cu1_eng: {
    ...CUV_ENGLISH,
    textOf: 'cmn_cu1',
    names: {
      en: 'CUVS/BSB (Learn English)',
      zh: 'CUVS/BSB (簡體・英文學習版)',
      'zh-cn': 'CUVS/BSB (简体・英文学习版)',
      es: 'CUVS/BSB (aprender inglés)',
    },
  },
};

export const getWordByWordEdition = (translationId: string): WordByWordEdition | null =>
  WORD_BY_WORD_EDITIONS[translationId] ?? null;

/**
 * The Bible whose text a translation shows: its own, or for a word-by-word
 * edition the Bible it's made from. Anything that depends only on the text,
 * such as search and verse numbering, goes by this.
 */
export const getBibleTextId = (translationId: string) =>
  WORD_BY_WORD_EDITIONS[translationId]?.textOf ?? translationId;
