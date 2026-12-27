import type { BundledBibleCollection } from '@/assets/bible';
import { getWordByWordEdition } from '@/constants/WordByWordEditions';
import { getBiblePinyinLines } from '@/services/BiblePinyinService';
import { hasBundledBibleFile, readBundledBibleFile } from '@/services/BundledBible';

/**
 * The words of the word-by-word (逐字) editions (#935), and when the recording
 * says each one. scripts/build-word-by-word-edition.mjs writes the files and
 * describes their format.
 */

/** One word of a verse: how many Chinese characters it has, and its English. */
export interface VerseWord {
  length: number;
  english: string;
}

interface PackedBook {
  chapters: (readonly string[] | null)[];
}

const readPackedChapter = async (collection: BundledBibleCollection, bookId: string, chapter: number) => {
  const name = bookId.toLowerCase();
  if (!hasBundledBibleFile(collection, name)) return null;
  return (await readBundledBibleFile<PackedBook>(collection, name)).chapters[chapter] ?? null;
};

/**
 * Each verse's words in a chapter (index 0 is verse 1), or null for a
 * translation that isn't a word-by-word edition.
 */
export async function fetchChapterWords(
  translationId: string,
  bookId: string,
  chapter: number,
): Promise<VerseWord[][] | null> {
  const edition = getWordByWordEdition(translationId);
  const verses = edition && (await readPackedChapter(edition.words, bookId, chapter));
  return (
    verses?.map((verse) =>
      verse.split('|').map((word) => {
        const length = parseInt(word, 10);
        return { length, english: word.slice(String(length).length) };
      }),
    ) ?? null
  );
}

/** A word as the reader draws it, with the punctuation that stays beside it. */
export interface WordBlock {
  /** Its place in the verse, by which the recording's times find it. */
  index: number;
  english: string;
  characters: { text: string; pinyin?: string }[];
  prefix: string;
  suffix: string;
}

const HAN = /\p{Script=Han}/u;
const OPENING_PUNCTUATION = /[\p{Ps}\p{Pi}]/u;

/**
 * Lays a verse's words over its text, line by line: poetry keeps its lines, and
 * punctuation goes with the word before it, or after it for an opening mark. A
 * blank line has no words, so every line keeps its place in the text.
 * Returns null if the words don't fit the text, so the reader shows the verse
 * without them rather than English under the wrong characters.
 */
export function getWordBlockLines(
  text: string,
  words: readonly VerseWord[],
  withPinyin = false,
): WordBlock[][] | null {
  const lines: WordBlock[][] = [];
  const pinyinLines = withPinyin ? getBiblePinyinLines(text) : null;
  let index = 0;
  for (const [lineNumber, line] of text.split('\n').entries()) {
    const syllables = pinyinLines?.[lineNumber].flatMap((token) => token.pinyin ?? []);
    const blocks: WordBlock[] = [];
    let prefix = '';
    let left = 0;
    let character = 0;
    for (const symbol of line) {
      const last = blocks[blocks.length - 1];
      if (HAN.test(symbol)) {
        if (left === 0) {
          const word = words[index];
          if (!word) return null;
          blocks.push({ index, english: word.english, characters: [], prefix, suffix: '' });
          prefix = '';
          left = word.length;
          index += 1;
        }
        const pinyin = syllables?.[character];
        blocks[blocks.length - 1].characters.push(pinyin ? { text: symbol, pinyin } : { text: symbol });
        left -= 1;
        character += 1;
      } else if (left > 0) {
        // Inside a word: the dot of 亞伯．米何拉, the space before 神 in 將 神的,
        // or a footnote's number.
        last.characters.push({ text: symbol });
      } else if (/\s/.test(symbol)) {
        // The words are already apart.
      } else if (OPENING_PUNCTUATION.test(symbol) || !last) {
        prefix += symbol;
      } else {
        last.suffix += prefix + symbol;
        prefix = '';
      }
    }
    // A word never runs over the end of a line.
    if (left > 0) return null;
    if (blocks.length) {
      blocks[blocks.length - 1].suffix += prefix;
    } else if (prefix.trim()) {
      return null;
    }
    lines.push(blocks);
  }
  return index === words.length ? lines : null;
}

/** When the recording reaches each word of a verse, in seconds from its start. */
export interface VerseWordTimes {
  /** In the reading of the whole verse. Empty when the recording leaves the verse out. */
  read: number[];
  /** Then said by itself, with its English after it. */
  said: number[];
  /** Then the English verse. Null when that Bible has no such verse. */
  english: number | null;
}

const unpackTimes = (packed: string, verseStart: number): VerseWordTimes => {
  let now = Math.round(verseStart * 10);
  const [read, said, [english]] = packed.split('|').map((part) =>
    part
      .split(' ')
      .filter(Boolean)
      .map((gap) => {
        now += Number(gap);
        return now / 10;
      }),
  );
  return { read, said, english: english ?? null };
};

/**
 * When the recording says each word of a chapter (index 0 is verse 1), or null
 * for a recording that isn't the edition's own. `verseStarts` are the
 * recording's (fetchVerseStartTimes).
 */
export async function fetchChapterWordTimes(
  translationId: string,
  narrator: string | null,
  bookId: string,
  chapter: number,
  verseStarts: readonly (number | null)[] | null,
): Promise<(VerseWordTimes | null)[] | null> {
  const edition = getWordByWordEdition(translationId);
  if (!edition || narrator !== edition.narrator || !verseStarts) return null;
  const verses = await readPackedChapter(edition.wordTimes, bookId, chapter);
  return (
    verses?.map((packed, index) => {
      const start = verseStarts[index];
      return start === null || start === undefined ? null : unpackTimes(packed, start);
    }) ?? null
  );
}

/** What's being said: a word, by its place in the verse, or the English verse. */
export type WordBeingRead = number | 'english' | null;

/**
 * What the recording is saying at `seconds`, and when that next changes. The
 * last word stays marked through the pause after it, so the mark never blinks
 * off within a verse.
 */
export const getWordAtAudioTime = (
  { read, said, english }: VerseWordTimes,
  seconds: number,
): { word: WordBeingRead; until: number | null } => {
  const steps: [start: number, word: WordBeingRead][] = [
    ...read.map((start, word): [number, WordBeingRead] => [start, word]),
    ...said.map((start, word): [number, WordBeingRead] => [start, word]),
    ...(english === null ? [] : [[english, 'english'] as [number, WordBeingRead]]),
  ];
  const next = steps.findIndex(([start]) => start > seconds);
  const current = next === -1 ? steps.length - 1 : next - 1;
  return {
    word: current < 0 ? null : steps[current][1],
    until: next === -1 ? null : steps[next][0],
  };
};

// Measured on 584 verses across the Bible: the recording is silent for 1.7
// seconds before a verse is read in Chinese, and at least 1.0 before its first
// word is said by itself. The player reports about once a second, so a report
// always falls in the first silence, even with the screen locked, when finer
// timers don't run. Jumping takes about half a second.
const SILENCE_BEFORE_VERSE = 1.7;
const SILENCE_BEFORE_WORDS = 1;
const JUMP_TIME = 0.5;

/**
 * For a reader who leaves out the verses in Chinese and hears only their words
 * and the English verse: where to jump to from `seconds`, or null to play on. It
 * jumps only from one silence into the next, never while something is being
 * said, and keeps the pause about as long. A chapter's first verse has no
 * silence before it, so it's always read.
 */
export const getChineseVerseSkip = (
  verseStarts: readonly (number | null)[],
  words: readonly (VerseWordTimes | null)[],
  seconds: number,
): number | null => {
  for (let index = 1; index < words.length; index += 1) {
    const start = verseStarts[index];
    const verse = words[index];
    // Some verses are only in the English, with no Chinese verse to leave out.
    if (start === null || start === undefined || !verse?.read.length || !verse.said.length) continue;
    if (seconds > start) continue;
    if (seconds < start - SILENCE_BEFORE_VERSE + 0.1) return null;
    const pauseLeft = start - seconds - JUMP_TIME;
    return verse.said[0] - Math.min(SILENCE_BEFORE_WORDS - 0.1, Math.max(0.3, pauseLeft));
  }
  return null;
};
