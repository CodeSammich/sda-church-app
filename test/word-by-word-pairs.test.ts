import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { pinyin as pinyinOf } from 'pinyin-pro';

// The word pairs of the word-by-word edition (#935) belong to the app's Chinese
// Union Version text, so a correction to the text has to reach the pairs too.
// How to do that is in scripts/word-by-word/README.md.

type Word = [chinese: string, english: string | null];
// A word joined with the grammar word after it also has the two apart:
// ["神的", "God's", [["神", "God"], ["的", null]]].
type Pair = [chinese: string, english: string, apart?: Word[]];
type Reading = { i: number; char: string; pinyin: string };
type Pairs = { book: string; verses: Record<string, Pair[]>; readings: Record<string, Reading[]> };

const PAIRS = join(process.cwd(), 'scripts/word-by-word/pairs');
const SOUNDS = join(process.cwd(), 'scripts/word-by-word/sounds');
const TEXT = join(process.cwd(), 'assets/bible/cuv1919/hant');
const readJson = (path: string) => JSON.parse(readFileSync(path, 'utf8'));

const BOOKS: string[] = readJson(join(TEXT, 'books.biblejson')).map((book: { id: string }) => book.id.toLowerCase());
// Readings the app's pinyin library doesn't list for the character.
const UNLISTED = ['煖 nuan3', '著 zhao2', '齦 ken3'];

// Every reading of a character, without tones: a verse's own reading must be one of them.
const soundsOf = (char: string) =>
  pinyinOf(char, { multiple: true, toneType: 'none', type: 'array' }).map((sound) => sound.toLowerCase());
// Characters that only support another word are joined to it (rule 7 in RULES.md), so none is a word by itself.
const NEVER_ALONE = [...'了麼嗎呢罷啦阿們個句'];

const chineseOnly = (text: string) => text.replace(/[^\u3400-\u4dbf\u4e00-\u9fff]/g, '');

// {"3:16": the verse's Chinese characters}, without its notes and headings.
function versesOf(book: string): Record<string, string> {
  const { contents } = readJson(join(TEXT, `${book}.biblejson`)) as { contents: unknown[][][] };
  return Object.fromEntries(
    contents.flatMap((chapter, c) =>
      chapter.flatMap((verse, v) =>
        verse.length ? [[`${c}:${v}`, chineseOnly(verse.filter((part) => typeof part === 'string').join(''))]] : [],
      ),
    ),
  );
}

describe('word-by-word pairs', () => {
  it('has a file for every book', () => {
    expect(readdirSync(PAIRS).sort()).toEqual(BOOKS.map((book) => `${book}.json`).sort());
  });

  it.each(BOOKS)('%s: the pairs cover the text exactly, and every word has usable English', (book) => {
    const { verses, readings } = readJson(join(PAIRS, `${book}.json`)) as Pairs;
    const text = versesOf(book);
    const problems: string[] = [];
    expect(Object.keys(verses)).toEqual(Object.keys(text));
    for (const [ref, pairs] of Object.entries(verses)) {
      const chinese = pairs.map(([zh]) => zh).join('');
      if (chinese !== text[ref]) problems.push(`${ref}: the pairs say ${chinese}, the text ${text[ref]}`);
      for (const [zh, en, apart] of pairs) {
        if (!zh || !/^[A-Za-z][A-Za-z’', -]*\??$/.test(en ?? '')) problems.push(`${ref}: ${zh} ${en}`);
        if (NEVER_ALONE.includes(zh)) problems.push(`${ref}: ${zh} should join a neighbour`);
        if (apart && (apart.length < 2 || apart.map(([part]) => part).join('') !== zh)) {
          problems.push(`${ref}: ${zh} isn't ${JSON.stringify(apart)}`);
        }
      }
    }
    for (const [ref, chosen] of Object.entries(readings)) {
      for (const { i, char, pinyin } of chosen) {
        if ([...(text[ref] ?? '')][i] !== char || !/^[a-zü]+[0-5]$/.test(pinyin)) {
          problems.push(`${ref}: the reading of ${char} (${i})`);
        } else if (!soundsOf(char).includes(pinyin.slice(0, -1)) && !UNLISTED.includes(`${char} ${pinyin}`)) {
          problems.push(`${ref}: ${char} is not read ${pinyin}`);
        }
      }
    }
    expect(problems).toEqual([]);
  });

  // The English voice takes a stress mark right before the vowel (kˈæt). Before a consonant it blurs the word.
  it.each(readdirSync(SOUNDS).filter((name) => name.startsWith('en-')))('%s: every stress mark is before a vowel', (name) => {
    const { about, rules, ...tables } = readJson(join(SOUNDS, name));
    // A word's entry is its sound, or [sound, where it comes from or the speed].
    const soundsIn = (value: unknown): string[] =>
      typeof value === 'string'
        ? [value]
        : Array.isArray(value)
          ? name === 'en-verse-words.json'
            ? value
            : [value[0]]
          : Object.values(value as object).flatMap(soundsIn);
    expect(soundsIn(tables).filter((sound) => /[ˈˌ](?![AIOWYaiuæɑɔəɛɜɪʊʌᵊᵻ])/.test(sound))).toEqual([]);
    expect(soundsIn(tables).length).toBeGreaterThan(5);
  });
});
