import { CANTONESE_ADVENTIST_AUDIO_URLS } from '@/constants/CantoneseAdventistAudioManifest';
import { CUV_ADVENTIST_AUDIO_URLS } from '@/constants/CuvAdventistAudioManifest';
import { RV1909_ADVENTIST_AUDIO_URLS } from '@/constants/Rv1909AdventistAudioManifest';
import { WORD_BY_WORD_AUDIO_URLS } from '@/constants/WordByWordAudioManifest';
import { getBibleTextId, getWordByWordEdition } from '@/constants/WordByWordEditions';

/** Maps narrator names to one source URL or an ordered list of fallback URLs. */
export interface TranslationBookChapterAudioLinks {
  [reader: string]: string | string[];
}

// HelloAO's Free Use Bible API hosts both CUV recordings, the same files the
// church hosts, with the church's verse timings (#749). Mandarin:
// https://github.com/HelloAOLab/bible-api/issues/112#issuecomment-6858082592
// Both, measured: https://github.com/New-York-Chinese-Seventh-day-Adventist/sda-church-app/issues/749#issuecomment-7075320847
// Its terms: "Cache, store and download without expiry".
const HELLOAO_CUV_AUDIO_BASE = 'https://audio.bible.helloao.org/api/cmn_cuv';
// And WordProject's Spanish recording of the Reina-Valera 1909, the same files
// as the church's copies (#770), measured: https://github.com/New-York-Chinese-Seventh-day-Adventist/sda-church-app/issues/770#issuecomment-7121832434
const HELLOAO_RV1909_AUDIO_BASE = 'https://audio.bible.helloao.org/api/spa_r09';
const AUDIO_POWER_CUV_RECORDINGS_BASE =
  'https://theaudiopower.com/CUV/Recordings';
const ARCHIVE_ORG_CUV_RECORDINGS_BASE =
  'https://archive.org/download/CUV_201911';
const AUDIO_POWER_CUV_READER = '基督徒团契 (Audio Power)';
const AUDIO_POWER_CUV_TRANSLATIONS = new Set(['cmn_cuv', 'cmn_cu1']);

// Audio Power uses these simplified-Chinese filenames for both CUV text
// variants. Keep this source-specific catalog in canonical Protestant order and
// synchronized with scripts/download-cuv-audio.mjs.
const AUDIO_POWER_CUV_BOOKS = [
  ['GEN', '创世记', 50], ['EXO', '出埃及记', 40], ['LEV', '利未记', 27],
  ['NUM', '民数记', 36], ['DEU', '申命记', 34], ['JOS', '约书亚记', 24],
  ['JDG', '士师记', 21], ['RUT', '路得记', 4], ['1SA', '撒母耳记上', 31],
  ['2SA', '撒母耳记下', 24], ['1KI', '列王纪上', 22], ['2KI', '列王纪下', 25],
  ['1CH', '历代志上', 29], ['2CH', '历代志下', 36], ['EZR', '以斯拉记', 10],
  ['NEH', '尼希米记', 13], ['EST', '以斯帖记', 10], ['JOB', '约伯记', 42],
  ['PSA', '诗篇', 150], ['PRO', '箴言', 31], ['ECC', '传道书', 12],
  ['SNG', '雅歌', 8], ['ISA', '以赛亚书', 66], ['JER', '耶利米书', 52],
  ['LAM', '耶利米哀歌', 5], ['EZK', '以西结书', 48], ['DAN', '但以理书', 12],
  ['HOS', '何西阿书', 14], ['JOL', '约珥书', 3], ['AMO', '阿摩司书', 9],
  ['OBA', '俄巴底亚书', 1], ['JON', '约拿书', 4], ['MIC', '弥迦书', 7],
  ['NAM', '那鸿书', 3], ['HAB', '哈巴谷书', 3], ['ZEP', '西番雅书', 3],
  ['HAG', '哈该书', 2], ['ZEC', '撒迦利亚书', 14], ['MAL', '玛拉基书', 4],
  ['MAT', '马太福音', 28], ['MRK', '马可福音', 16], ['LUK', '路加福音', 24],
  ['JHN', '约翰福音', 21], ['ACT', '使徒行传', 28], ['ROM', '罗马书', 16],
  ['1CO', '哥林多前书', 16], ['2CO', '哥林多后书', 13], ['GAL', '加拉太书', 6],
  ['EPH', '以弗所书', 6], ['PHP', '腓立比书', 4], ['COL', '歌罗西书', 4],
  ['1TH', '帖撒罗尼迦前书', 5], ['2TH', '帖撒罗尼迦后书', 3],
  ['1TI', '提摩太前书', 6], ['2TI', '提摩太后书', 4], ['TIT', '提多书', 3],
  ['PHM', '腓利门书', 1], ['HEB', '希伯来书', 13], ['JAS', '雅各书', 5],
  ['1PE', '彼得前书', 5], ['2PE', '彼得后书', 3], ['1JN', '约翰一书', 5],
  ['2JN', '约翰二书', 1], ['3JN', '约翰三书', 1], ['JUD', '犹大书', 1],
  ['REV', '启示录', 22],
] as const;

const AUDIO_POWER_CUV_BOOK_BY_ID = new Map<
  string,
  { bookNumber: number; chapterCount: number; simplifiedName: string }
>(
  AUDIO_POWER_CUV_BOOKS.map(([id, simplifiedName, chapterCount], index) => [
    id,
    { bookNumber: index + 1, chapterCount, simplifiedName },
  ]),
);

/**
 * Every book's USFM id and number of chapters, in canonical Protestant order:
 * the books each narrator records.
 */
export const BIBLE_AUDIO_BOOKS: readonly (readonly [bookId: string, chapters: number])[] =
  AUDIO_POWER_CUV_BOOKS.map(([id, , chapters]) => [id, chapters]);

/** Whether a translation uses the shared Audio Power CUV narration. */
export const supportsAudioPowerCuv = (translationId: string) =>
  AUDIO_POWER_CUV_TRANSLATIONS.has(translationId);

/** Where the Bible saves each translation's chosen narrator, as `{ [key]: reader }`. */
export const BIBLE_AUDIO_READERS_STORAGE_KEY = 'user-bible-audio-readers';

/**
 * The key a listener's narrator choice is saved under. Both CUV editions share
 * their recordings, so a chosen audio language carries between them. So do the
 * two word-by-word editions, apart from the CUV: someone who hears the CUV in
 * Cantonese still hears those word by word.
 */
export const getAudioReaderPreferenceKey = (translationId: string) =>
  getWordByWordEdition(translationId)?.narrator ??
  (supportsAudioPowerCuv(translationId) ? 'cuv' : translationId);

/** HelloAO's copy of a CUV chapter, by its name for the recording (#749). */
const getHelloAoCuvChapterUrl = (
  bookId: string,
  chapter: number,
  recording: 'mandarin' | 'wordproject_cantonese',
) => `${HELLOAO_CUV_AUDIO_BASE}/${bookId.toUpperCase()}/${chapter}/audio/${recording}.mp3`;

/**
 * Builds the four ordered mirrors for an Audio Power CUV chapter recording.
 *
 * Audio Power's owner explicitly approved the church app's use, download, and
 * self-hosting of these recordings. Preserve the permission record when
 * changing providers or hosting strategy:
 * https://github.com/New-York-Chinese-Seventh-day-Adventist/sda-church-app/issues/134#issuecomment-5274730608
 */
export const getAudioPowerCuvChapterLinks = (
  bookId: string,
  chapter: number,
): TranslationBookChapterAudioLinks => {
  const book = AUDIO_POWER_CUV_BOOK_BY_ID.get(bookId.toUpperCase());
  if (
    !book ||
    !Number.isInteger(chapter) ||
    chapter < 1 ||
    chapter > book.chapterCount
  ) {
    return {};
  }

  const chapterSuffix = book.chapterCount === 1 ? '' : ` ${chapter}`;
  const sourceFilename = encodeURIComponent(
    `${book.simplifiedName}${chapterSuffix}.mp3`,
  );
  const canonicalFilename = `CUV_B${String(book.bookNumber).padStart(
    2,
    '0',
  )}C${String(chapter).padStart(3, '0')}.mp3`;
  const churchHostedUrl = CUV_ADVENTIST_AUDIO_URLS[canonicalFilename];

  // These are mirrors of one recording, not separate narrator choices. These
  // fallback URLs are valid only for the Audio Power narrator. HelloAO comes
  // first, as it does for the English narrators: it's built to serve the
  // whole Bible to apps, so the church's own copy is the first fallback
  // (#749). The Internet Archive comes before Audio Power's own server: if
  // both copies before it fail, every listener moves to the next mirror at
  // once, and a small ministry's single server shouldn't absorb that load.
  return {
    [AUDIO_POWER_CUV_READER]: [
      getHelloAoCuvChapterUrl(bookId, chapter, 'mandarin'),
      ...(churchHostedUrl ? [churchHostedUrl] : []),
      `${ARCHIVE_ORG_CUV_RECORDINGS_BASE}/${canonicalFilename}`,
      `${AUDIO_POWER_CUV_RECORDINGS_BASE}/${sourceFilename}`,
    ],
  };
};

/** The Cantonese narrator's name, shown in the narrator list and on the lock screen. */
export const CANTONESE_CUV_READER = '粵語 (WordProject)';

/** WordProject's Cantonese audio Bible page, which also offers its app. */
export const WORDPROJECT_CANTONESE_AUDIO_URL =
  'https://www.wordproject.org/bibles/audio/13_cantonese/index.htm';

/**
 * The church's copy of a chapter of a WordProject recording, or null if there
 * isn't one. Files are named `<prefix>_B<book>C<chapter>.mp3`, such as
 * `CANTONESE_B43C003.mp3` for John 3.
 *
 * WordProject's terms forbid apps from linking whole Bibles to its servers:
 * never add `wordproaudio.net` or another WordProject host here without
 * WordProject's written approval. HelloAO's copies of the Cantonese and
 * Spanish recordings aren't on WordProject's servers (#749, #770). See the
 * WordProject sections of docs/LEGAL.md.
 */
const getWordProjectChapterUrl = (
  manifest: Readonly<Record<string, string>>,
  prefix: string,
  bookId: string,
  chapter: number,
): string | null => {
  const book = AUDIO_POWER_CUV_BOOK_BY_ID.get(bookId.toUpperCase());
  if (
    !book ||
    !Number.isInteger(chapter) ||
    chapter < 1 ||
    chapter > book.chapterCount
  ) {
    return null;
  }
  const filename = `${prefix}_B${String(book.bookNumber).padStart(
    2,
    '0',
  )}C${String(chapter).padStart(3, '0')}.mp3`;
  return manifest[filename] ?? null;
};

/** The church's copy of WordProject's Cantonese recording of a CUV chapter. */
export const getCantoneseCuvChapterUrl = (bookId: string, chapter: number) =>
  getWordProjectChapterUrl(
    CANTONESE_ADVENTIST_AUDIO_URLS,
    'CANTONESE',
    bookId,
    chapter,
  );

/**
 * Where a CUV chapter's Cantonese recording streams from, in the order tried:
 * HelloAO's copy, then the church's (#749). Empty for a book or chapter that
 * doesn't exist.
 */
export const getCantoneseCuvChapterUrls = (bookId: string, chapter: number): string[] => {
  const church = getCantoneseCuvChapterUrl(bookId, chapter);
  return church ? [getHelloAoCuvChapterUrl(bookId, chapter, 'wordproject_cantonese'), church] : [];
};

/**
 * Every narrator for a CUV chapter, in the order the narrator list shows them:
 * the Mandarin recording first, so it stays the default, then Cantonese.
 */
export const getCuvChapterAudioLinks = (
  bookId: string,
  chapter: number,
): TranslationBookChapterAudioLinks => {
  const links = getAudioPowerCuvChapterLinks(bookId, chapter);
  const cantonese = getCantoneseCuvChapterUrls(bookId, chapter);
  return cantonese.length > 0 ? { ...links, [CANTONESE_CUV_READER]: cantonese } : links;
};

/** The word-by-word recording's name (#935): the computer voices that read it. */
export const WORD_BY_WORD_READER = 'Kokoro (AI)';

/**
 * Where a chapter's word-by-word recording plays from: the church's copy, by
 * its file name in the recording's release, such as `jhn-03.mp3`. Empty for a
 * chapter that isn't hosted, which plays the CUV's other recordings of the same
 * text.
 */
export const getWordByWordChapterUrls = (bookId: string, chapter: number): string[] => {
  const url = WORD_BY_WORD_AUDIO_URLS[`${bookId.toLowerCase()}-${String(chapter).padStart(2, '0')}.mp3`];
  return url ? [url] : [];
};

/**
 * What a CUV recording speaks: Mandarin, Cantonese, or Mandarin with English
 * after every word.
 */
export type CuvAudioLanguage = 'mandarin' | 'cantonese' | 'wordByWord';

/**
 * The CUV recordings differ in spoken language, not just narrator, so the app
 * shows each one by its language: a two-character mark in the script of the
 * text on screen, with the recording's credit underneath.
 */
export const CUV_AUDIO_READERS: Readonly<
  Record<
    string,
    {
      language: CuvAudioLanguage;
      traditional: string;
      simplified: string;
      credit: string;
    }
  >
> = {
  [AUDIO_POWER_CUV_READER]: {
    language: 'mandarin',
    traditional: '國語',
    simplified: '国语',
    credit: AUDIO_POWER_CUV_READER,
  },
  [CANTONESE_CUV_READER]: {
    language: 'cantonese',
    traditional: '粵語',
    simplified: '粤语',
    credit: 'WordProject',
  },
  [WORD_BY_WORD_READER]: {
    language: 'wordByWord',
    traditional: '逐字',
    simplified: '逐字',
    credit: WORD_BY_WORD_READER,
  },
};

/** The Spanish narrator's name: WordProject's Reina-Valera 1909 recording. */
export const RV1909_READER = 'WordProject';

/** WordProject's Spanish audio Bible page, which also offers its app. */
export const WORDPROJECT_SPANISH_AUDIO_URL =
  'https://www.wordproject.org/bibles/audio/06_spanish/index.htm';

/** Whether a translation is the Reina-Valera 1909, which WordProject's Spanish recording reads. */
export const supportsRv1909Audio = (translationId: string) =>
  translationId === 'spa_r09';

/** The church's copy of WordProject's Spanish recording of an RV1909 chapter. */
export const getRv1909ChapterUrl = (bookId: string, chapter: number) =>
  getWordProjectChapterUrl(RV1909_ADVENTIST_AUDIO_URLS, 'RV1909', bookId, chapter);

/**
 * Where an RV1909 chapter's Spanish recording plays from, in the order tried:
 * HelloAO's copy, then the church's (#770), as for Cantonese. Empty for a
 * book or chapter that doesn't exist.
 */
export const getRv1909ChapterLinks = (
  bookId: string,
  chapter: number,
): TranslationBookChapterAudioLinks => {
  const church = getRv1909ChapterUrl(bookId, chapter);
  return church
    ? {
        [RV1909_READER]: [
          `${HELLOAO_RV1909_AUDIO_BASE}/${bookId.toUpperCase()}/${chapter}/audio/wordproject.mp3`,
          church,
        ],
      }
    : {};
};

/** Whether a translation plays recordings the church hosts on Adventist Connect. */
export const hasChurchHostedAudio = (translationId: string) =>
  supportsAudioPowerCuv(getBibleTextId(translationId)) || supportsRv1909Audio(translationId);

/** Every narrator for a chapter of a translation with church-hosted audio. */
export const getChurchHostedAudioLinks = (
  translationId: string,
  bookId: string,
  chapter: number,
): TranslationBookChapterAudioLinks => {
  if (getWordByWordEdition(translationId)) {
    // Only its own recording, which says each word with its English. The CUV's
    // are for the CUV, not for a learner's edition (#1012).
    const wordByWord = getWordByWordChapterUrls(bookId, chapter);
    return wordByWord.length > 0 ? { [WORD_BY_WORD_READER]: wordByWord } : {};
  }
  if (supportsAudioPowerCuv(translationId)) {
    return getCuvChapterAudioLinks(bookId, chapter);
  }
  if (supportsRv1909Audio(translationId)) {
    return getRv1909ChapterLinks(bookId, chapter);
  }
  return {};
};

/**
 * The WordProject recordings, and the page each one's credit links to.
 * WordProject's Copyrights page asks for a link to its website and app.
 */
export const WORDPROJECT_CREDITS: Readonly<
  Record<string, { language: 'cantonese' | 'spanish'; url: string }>
> = {
  [CANTONESE_CUV_READER]: {
    language: 'cantonese',
    url: WORDPROJECT_CANTONESE_AUDIO_URL,
  },
  [RV1909_READER]: { language: 'spanish', url: WORDPROJECT_SPANISH_AUDIO_URL },
};

/**
 * The name of the recording a narrator choice plays, as the verse times
 * (#561) and the downloads for listening offline (#556) name it: `cuv-mandarin`
 * or `cuv-cantonese` for either CUV edition, `cuv-word-by-word` for the
 * word-by-word one, `rv1909`, and each BSB narrator by HelloAO's name for it,
 * such as `souer`. Null for a narrator the app doesn't know.
 */
export const getBibleAudioNarrator = (translationId: string, reader: string): string | null => {
  if (translationId === 'BSB') return reader || null;
  const wordByWord = getWordByWordEdition(translationId);
  if (wordByWord && reader === WORD_BY_WORD_READER) return wordByWord.narrator;
  if (supportsAudioPowerCuv(getBibleTextId(translationId))) {
    const language = CUV_AUDIO_READERS[reader]?.language;
    return language === 'mandarin' || language === 'cantonese' ? `cuv-${language}` : null;
  }
  if (supportsRv1909Audio(translationId) && reader === RV1909_READER) return 'rv1909';
  return null;
};
