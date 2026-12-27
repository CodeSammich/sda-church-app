/**
 * Writes what the Bible reader needs for the word-by-word (逐字) editions of
 * the Chinese Union Version (#935):
 *
 *   assets/bible/word-by-word/cuv-en/<book>.biblejson
 *     The English of every word, from scripts/word-by-word/pairs:
 *     { chapters: [null, [verse 1, verse 2, …], …] }. A verse is one string,
 *     such as "1God|1love|1world|1people|2so much that": how many Chinese
 *     characters the word has, then its English. The characters themselves
 *     come from the Bible text, so the Traditional and Simplified editions
 *     share this file.
 *
 *   assets/bible/audio-timings/cuv-word-by-word/<book>.biblejson
 *     When each verse starts in the recording, as for every narrator
 *     (services/BibleAudioTimings.ts).
 *
 *   assets/bible/word-by-word/cuv-en-times/<book>.biblejson
 *     When each word is said, in the same shape as the first. A verse is
 *     "read|said|english": in tenths of a second, how long after the one
 *     before each word is reached in the reading of the verse, then said by
 *     itself, then how long after that the English verse starts. The first
 *     counts from the verse's start. A part the recording leaves out is empty.
 *
 *   node scripts/build-word-by-word-edition.mjs [timings folder]
 *
 * The timings folder is cuv-word-by-word-timings.zip unpacked, from the
 * recording's release. Without it, only the English is written: that's enough
 * after correcting a word's English, but new recordings need both.
 */
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { writeBibleAssetIndex } from './write-bible-asset-index.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const bible = join(root, 'assets/bible');
const readJson = (path) => JSON.parse(readFileSync(path, 'utf8'));

const chineseLength = (text) => Array.from(text).length;

/** One verse's words: "1God|1love|…". */
export const packWords = (pairs) =>
  pairs
    .map(([chinese, english]) => {
      if (!english || /^\d|\|/.test(english)) throw new Error(`Can't pack ${chinese} "${english}"`);
      return `${chineseLength(chinese)}${english}`;
    })
    .join('|');

const tenths = (seconds) => Math.round(seconds * 10);

/** One verse's word times, from its entry in the recording's timings and its pairs. */
export const packWordTimes = (timing, pairs) => {
  let before = tenths(timing.start);
  const since = (seconds) => {
    const gap = tenths(seconds) - before;
    before += gap;
    return gap;
  };
  // Each word is reached at its first character.
  const characters = timing.chars ?? [];
  let at = 0;
  const read = characters.length
    ? pairs.map(([chinese]) => {
        const [, start] = characters[at];
        at += chineseLength(chinese);
        return since(start);
      })
    : [];
  if (at !== characters.length) throw new Error(`${timing.ref}: ${characters.length} characters timed, not ${at}`);
  // A verse that only says 見上節 ("see the verse above") has pairs the recording doesn't say.
  const said = timing.pairs.filter((pair) => pair.said !== false).map((pair) => since(pair.zh_start));
  if (said.length && said.length !== pairs.length) throw new Error(`${timing.ref}: ${said.length} words said`);
  const english = timing.en_start === undefined ? '' : since(timing.en_start);
  return `${read.join(' ')}|${said.join(' ')}|${english}`;
};

const write = (collection, book, chapters) =>
  writeFileSync(join(bible, collection, `${book}.biblejson`), JSON.stringify({ chapters }));

const startAfresh = (collection) => {
  rmSync(join(bible, collection), { recursive: true, force: true });
  mkdirSync(join(bible, collection), { recursive: true });
};

const main = (timingsFolder) => {
  const books = readJson(join(bible, 'cuv1919/hant/books.biblejson'));
  startAfresh('word-by-word/cuv-en');
  if (timingsFolder) {
    startAfresh('word-by-word/cuv-en-times');
    startAfresh('audio-timings/cuv-word-by-word');
  }
  for (const { id, numberOfChapters } of books) {
    const book = id.toLowerCase();
    const { verses } = readJson(join(root, 'scripts/word-by-word/pairs', `${book}.json`));
    const words = [null];
    const times = [null];
    const starts = [null];
    for (let chapter = 1; chapter <= numberOfChapters; chapter += 1) {
      words.push([]);
      for (let verse = 1; verses[`${chapter}:${verse}`]; verse += 1) {
        words[chapter].push(packWords(verses[`${chapter}:${verse}`]));
      }
      if (!timingsFolder) continue;
      const name = `${book}-${String(chapter).padStart(2, '0')}.timings.json`;
      const path = join(timingsFolder, book, name);
      if (!existsSync(path)) throw new Error(`No ${path}`);
      const timed = readJson(path).verses;
      if (timed.length !== words[chapter].length) throw new Error(`${name}: ${timed.length} verses`);
      times.push(
        timed.map((timing, index) => {
          if (timing.ref !== `${chapter}:${index + 1}`) throw new Error(`${name}: ${timing.ref}`);
          return packWordTimes(timing, verses[timing.ref]);
        }),
      );
      starts.push(timed.map(({ start }) => start));
    }
    const count = words.reduce((sum, chapter) => sum + (chapter?.length ?? 0), 0);
    if (count !== Object.keys(verses).length) throw new Error(`${book}: ${count} verses in order`);
    write('word-by-word/cuv-en', book, words);
    if (timingsFolder) {
      write('word-by-word/cuv-en-times', book, times);
      write('audio-timings/cuv-word-by-word', book, starts);
    }
  }
  writeBibleAssetIndex();
  console.log(`Wrote ${books.length} books${timingsFolder ? ', with their times' : ' (the English only)'}.`);
};

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main(process.argv[2]);
