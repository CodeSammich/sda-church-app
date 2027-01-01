import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { act, renderHook } from '@testing-library/react-native';

import {
  getBibleTextId,
  getWordByWordEdition,
  WORD_BY_WORD_EDITIONS,
} from '@/constants/WordByWordEditions';
import { useWordBeingRead } from '@/hooks/useWordBeingRead';
import {
  BIBLE_AUDIO_BOOKS,
  getAudioReaderPreferenceKey,
  getBibleAudioNarrator,
  getChurchHostedAudioLinks,
  WORD_BY_WORD_READER,
} from '@/services/BibleAudioSources';
import { createAudioPositionStore } from '@/services/BibleAudioStatusUpdates';
import { fetchVerseStartTimes } from '@/services/BibleAudioTimings';
import { getOrderedBibleAudioReaders } from '@/services/BibleAudioService';
import {
  type ChapterVerse,
  fetchBooks,
  fetchChapter,
  isSelahMarker,
  renderVerseToPlainText,
  SUPPORTED_TRANSLATIONS,
} from '@/services/BibleService';
import { searchBible } from '@/services/BibleSearch';
import {
  fetchChapterWords,
  fetchChapterWordTimes,
  getChineseVerseSkip,
  getWordAtAudioTime,
  getWordBlockLines,
  type VerseWordTimes,
} from '@/services/BibleWordByWord';

jest.mock('expo-audio', () => ({
  setAudioModeAsync: jest.fn().mockResolvedValue(undefined),
}));

const EDITIONS = Object.keys(WORD_BY_WORD_EDITIONS);
const PAIRS = join(process.cwd(), 'scripts/word-by-word/pairs');

const versesOf = async (translationId: string, bookId: string, chapter: number) =>
  (await fetchChapter(translationId, bookId, chapter)).chapter.content
    .filter((item): item is ChapterVerse => item.type === 'verse')
    .map((verse) => ({ number: verse.number, text: renderVerseToPlainText(translationId, verse) }));

const wordTimesOf = async (bookId: string, chapter: number, narrator = 'cuv-word-by-word') =>
  fetchChapterWordTimes(
    'cmn_cuv_eng',
    narrator,
    bookId,
    chapter,
    await fetchVerseStartTimes('cmn_cuv_eng', WORD_BY_WORD_READER, bookId, chapter),
  );

const shown = (lines: ReturnType<typeof getWordBlockLines>) =>
  lines?.map((line) =>
    line.map(({ prefix, characters, suffix, english }) => [
      `${prefix}${characters.map(({ text }) => text).join('')}${suffix}`,
      english,
    ]),
  );

describe('word-by-word editions', () => {
  it('are named in the picker for both Bibles on their page, in every language', () => {
    expect(WORD_BY_WORD_EDITIONS.cmn_cuv_eng.names.en).toBe('CUV/BSB (Learn English)');
    for (const name of Object.values(WORD_BY_WORD_EDITIONS.cmn_cuv_eng.names)) expect(name).toMatch(/^CUV\/BSB \(.+\)$/);
    for (const name of Object.values(WORD_BY_WORD_EDITIONS.cmn_cu1_eng.names)) expect(name).toMatch(/^CUVS\/BSB \(.+\)$/);
  });

  it('are in the picker after every Bible, each made from a Bible the app has', () => {
    const ids = SUPPORTED_TRANSLATIONS.map(({ id }) => id);
    expect(ids.slice(-EDITIONS.length)).toEqual(EDITIONS);
    for (const id of EDITIONS) {
      const edition = getWordByWordEdition(id)!;
      expect(ids).toContain(edition.textOf);
      expect(ids).toContain(edition.verseTranslationId);
    }
    expect(getWordByWordEdition('cmn_cuv')).toBeNull();
    expect(getBibleTextId('BSB')).toBe('BSB');
  });

  it("have the CUV's text, books and search results", async () => {
    expect(await versesOf('cmn_cu1_eng', 'JHN', 3)).toEqual(await versesOf('cmn_cu1', 'JHN', 3));
    expect((await fetchChapter('cmn_cuv_eng', 'JHN', 3)).translation.id).toBe('cmn_cuv_eng');
    expect(await fetchBooks('cmn_cuv_eng')).toEqual(await fetchBooks('cmn_cuv'));
    expect(await searchBible('獨生子', ['cmn_cuv_eng'])).toEqual(await searchBible('獨生子', ['cmn_cuv']));
  });

  it('show each word over its English, with its punctuation, in both scripts', async () => {
    for (const [id, first, last] of [
      ['cmn_cuv_eng', ['神', 'God'], ['生。', 'life']],
      ['cmn_cu1_eng', ['神', 'God'], ['生。', 'life']],
    ] as const) {
      const words = (await fetchChapterWords(id, 'JHN', 3))![15];
      const text = (await versesOf(id, 'JHN', 3))[15].text;
      const [line] = shown(getWordBlockLines(text, words))!;
      expect(line).toHaveLength(20);
      expect(line[0]).toEqual(first);
      expect(line[3][0]).toMatch(/^人、$/);
      expect(line[4]).toEqual(['甚至', 'so much that']);
      expect(line[19]).toEqual(last);
    }
    expect(await fetchChapterWords('cmn_cuv', 'JHN', 3)).toBeNull();
  });

  it('keep a poem’s lines, opening marks with the next word, and pinyin over each character', () => {
    const words = [
      { length: 2, english: 'Jehovah' },
      { length: 1, english: 'say' },
      { length: 2, english: 'come' },
    ];
    expect(shown(getWordBlockLines('耶和、說、\n「你來。」', words))).toEqual([
      [
        ['耶和、', 'Jehovah'],
        ['說、', 'say'],
      ],
      [['「你來。」', 'come']],
    ]);
    const pinyin = getWordBlockLines('耶和、說、\n「你來。」', words, true)!;
    expect(pinyin.flat().map(({ characters }) => characters.map((character) => character.pinyin))).toEqual([
      ['yē', 'hé'],
      ['shuō'],
      ['nǐ', 'lái'],
    ]);
  });

  it('keep Selah on its own line, which the reader sets at the right, though a blank line comes before it', async () => {
    const { text } = (await versesOf('cmn_cuv_eng', 'PSA', 3))[1];
    const words = (await fetchChapterWords('cmn_cuv_eng', 'PSA', 3))![1];
    const lines = shown(getWordBlockLines(text, words))!;
    expect(text.split('\n').findIndex((line) => isSelahMarker('cmn_cuv_eng', line))).toBe(2);
    expect(lines).toHaveLength(3);
    expect(lines[1]).toEqual([]);
    expect(lines[2]).toEqual([['〔細拉〕', 'Selah']]);
  });

  it('show nothing rather than English under the wrong characters', () => {
    const two = [{ length: 2, english: 'Peter' }];
    expect(getWordBlockLines('彼得說', two)).toBeNull();
    expect(getWordBlockLines('彼', two)).toBeNull();
    expect(getWordBlockLines('彼\n得', two)).toBeNull();
  });

  // Every verse of the Bible, as the reader shows it, in both scripts.
  it.each(EDITIONS)('%s: every word of every verse fits, with the English of the pairs', async (id) => {
    let verses = 0;
    for (const { id: bookId, numberOfChapters } of await fetchBooks(id)) {
      const pairs = JSON.parse(readFileSync(join(PAIRS, `${bookId.toLowerCase()}.json`), 'utf8')).verses;
      for (let chapter = 1; chapter <= numberOfChapters; chapter += 1) {
        const words = (await fetchChapterWords(id, bookId, chapter))!;
        const chapterVerses = await versesOf(id, bookId, chapter);
        expect(words).toHaveLength(chapterVerses.length);
        for (const { number, text } of chapterVerses) {
          const lines = getWordBlockLines(text, words[number - 1]);
          const expected = pairs[`${chapter}:${number}`] as [string, string][];
          if (lines?.flat().map(({ english }) => english).join('|') !== expected.map(([, english]) => english).join('|')) {
            throw new Error(`${bookId} ${chapter}:${number} doesn't fit its words`);
          }
          verses += 1;
        }
      }
    }
    expect(verses).toBe(31_104);
  });
});

describe('the word-by-word recording', () => {
  it('is the only recording its editions play, in every chapter (#1012)', () => {
    expect(getBibleAudioNarrator('cmn_cuv_eng', WORD_BY_WORD_READER)).toBe('cuv-word-by-word');
    expect(getBibleAudioNarrator('cmn_cuv', WORD_BY_WORD_READER)).toBeNull();
    for (const edition of EDITIONS) {
      for (const [bookId, chapters] of BIBLE_AUDIO_BOOKS) {
        for (let chapter = 1; chapter <= chapters; chapter += 1) {
          const readers = getOrderedBibleAudioReaders(edition, getChurchHostedAudioLinks(edition, bookId, chapter));
          expect([edition, bookId, chapter, readers.map(([reader]) => reader)]).toEqual([
            edition,
            bookId,
            chapter,
            [WORD_BY_WORD_READER],
          ]);
        }
      }
    }
    // The CUV keeps its own Mandarin and Cantonese, and doesn't offer this one.
    const cuv = getOrderedBibleAudioReaders('cmn_cuv', getChurchHostedAudioLinks('cmn_cuv', 'JHN', 3));
    expect(cuv).toHaveLength(2);
    expect(cuv.map(([reader]) => reader)).not.toContain(WORD_BY_WORD_READER);
  });

  it('has no narrator list in its audio settings (#1012)', () => {
    const reader = readFileSync('app/(tabs)/bible/index.tsx', 'utf8');
    const settings = reader.slice(reader.indexOf('testID="bible-audio-settings"'));
    // The list is the other branch, so a learner's edition never draws it.
    expect(settings.indexOf('{wordByWordEdition ? (')).toBeGreaterThan(0);
    expect(settings.indexOf('{wordByWordEdition ? (')).toBeLessThan(settings.indexOf('audioReaderEntries.map('));
  });

  it('keeps its own narrator choice, shared by both scripts', () => {
    expect(new Set(EDITIONS.map(getAudioReaderPreferenceKey)).size).toBe(1);
    expect(getAudioReaderPreferenceKey('cmn_cuv_eng')).not.toBe(getAudioReaderPreferenceKey('cmn_cuv'));
  });

  it('says John 3:16 once through, then word by word, then in English', async () => {
    const times = (await wordTimesOf('JHN', 3))![15]!;
    // From the recording's own timings: 神 at 974.78 s, said alone at 987.18 s, "For God" at 1046.21 s.
    expect(times.read[0]).toBeCloseTo(974.78, 0);
    expect(times.said[0]).toBeCloseTo(987.18, 0);
    expect(times.english).toBeCloseTo(1046.21, 0);
    expect(times.read).toHaveLength(20);
    expect(times.said).toHaveLength(20);
    expect(await wordTimesOf('JHN', 3, 'cuv-mandarin')).toBeNull();
  });

  it('has times in order for every word of every verse', async () => {
    let unread = 0;
    let noEnglish = 0;
    for (const { id: bookId, numberOfChapters } of await fetchBooks('cmn_cuv_eng')) {
      for (let chapter = 1; chapter <= numberOfChapters; chapter += 1) {
        const starts = (await fetchVerseStartTimes('cmn_cuv_eng', WORD_BY_WORD_READER, bookId, chapter))!;
        const words = (await fetchChapterWords('cmn_cuv_eng', bookId, chapter))!;
        const times = (await wordTimesOf(bookId, chapter))!;
        expect([starts.length, times.length]).toEqual([words.length, words.length]);
        times.forEach((verse, index) => {
          const { read, said, english } = verse!;
          const all = [...read, ...said, ...(english === null ? [] : [english])];
          const next = starts[index + 1] ?? Infinity;
          const inOrder = all.every((time, at) => time >= (at ? all[at - 1] : starts[index]! - 0.05) && time < next);
          const whole = read.length === said.length && [0, words[index].length].includes(said.length);
          if (!inOrder || !whole) throw new Error(`${bookId} ${chapter}:${index + 1} has wrong word times`);
          // 見上節 ("see the verse above"): only the English is read.
          if (!said.length) unread += 1;
          // Verses the BSB doesn't have.
          if (english === null) noEnglish += 1;
        });
      }
    }
    expect([unread, noEnglish]).toEqual([66, 18]);
  });
});

describe('the word being read', () => {
  const times: VerseWordTimes = { read: [10, 10.5], said: [12, 14], english: 16 };

  it('is each word in turn, twice, then the English verse', () => {
    const at = (seconds: number) => getWordAtAudioTime(times, seconds).word;
    expect([9, 10, 10.6, 12, 13.9, 14, 16, 99].map(at)).toEqual([null, 0, 1, 0, 0, 1, 'english', 'english']);
    expect(getWordAtAudioTime(times, 10.6).until).toBe(12);
    expect(getWordAtAudioTime(times, 16).until).toBeNull();
    expect(getWordAtAudioTime({ read: [], said: [], english: null }, 5)).toEqual({ word: null, until: null });
  });

  describe('between the player’s reports', () => {
    beforeEach(() => jest.useFakeTimers());
    afterEach(() => jest.useRealTimers());

    it('goes on by itself, but not for long without a report', async () => {
      const position = createAudioPositionStore();
      position.set(9_800);
      const reading = { position, times, audible: true };
      const { result } = await renderHook(() => useWordBeingRead(reading));
      expect(result.current).toBeNull();
      await act(async () => jest.advanceTimersByTime(250));
      expect(result.current).toBe(0);
      await act(async () => jest.advanceTimersByTime(500));
      expect(result.current).toBe(1);
      // 12 s is 2.2 s after the last report: the player has gone quiet.
      await act(async () => jest.advanceTimersByTime(5_000));
      expect(result.current).toBe(1);
      await act(async () => position.set(14_100));
      expect(result.current).toBe(1);
      await act(async () => position.set(15_500));
      await act(async () => jest.advanceTimersByTime(600));
      expect(result.current).toBe('english');
    });

    it('waits while the audio is paused, and marks nothing in another verse', async () => {
      const position = createAudioPositionStore();
      position.set(9_800);
      const paused = { position, times, audible: false };
      const { result } = await renderHook(() => useWordBeingRead(paused));
      await act(async () => jest.advanceTimersByTime(5_000));
      expect(result.current).toBeNull();
      const other = await renderHook(() => useWordBeingRead(null));
      expect(other.result.current).toBeNull();
    });
  });

  it('can leave out the verse in Chinese, jumping only from silence into silence', async () => {
    const starts = (await fetchVerseStartTimes('cmn_cuv_eng', WORD_BY_WORD_READER, 'JHN', 3))!;
    const words = (await wordTimesOf('JHN', 3))!;
    const [start, next] = [starts[15]!, starts[16]!];
    const firstWord = words[15]!.said[0];
    // In the 1.7 seconds before the verse. A report comes about once a second.
    for (const before of [1.5, 1, 0.5, 0]) {
      const target = getChineseVerseSkip(starts, words, start - before)!;
      expect(firstWord - target).toBeGreaterThan(0.29);
      expect(firstWord - target).toBeLessThan(0.91);
      expect(getChineseVerseSkip(starts, words, target)).toBeNull();
    }
    // Never while the verse, its words or its English are being said, even
    // after a listener drags the progress bar there.
    for (let seconds = start + 0.1; seconds < next - 1.7; seconds += 0.1) {
      expect(getChineseVerseSkip(starts, words, seconds)).toBeNull();
    }
    // Nothing is silent before a chapter's first verse.
    expect(getChineseVerseSkip(starts, words, 0)).toBeNull();
  });
});
