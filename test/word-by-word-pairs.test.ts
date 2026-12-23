import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

// The word pairs of the word-by-word edition (#935) belong to the app's Chinese
// Union Version text, so a correction to the text has to reach the pairs too.
// How to do that is in scripts/word-by-word/README.md.

type Pair = [chinese: string, english: string | null];
type Reading = { i: number; char: string; pinyin: string };
type Pairs = { book: string; verses: Record<string, Pair[]>; readings: Record<string, Reading[]> };

const PAIRS = join(process.cwd(), 'scripts/word-by-word/pairs');
const TEXT = join(process.cwd(), 'assets/bible/cuv1919/hant');
const readJson = (path: string) => JSON.parse(readFileSync(path, 'utf8'));

const BOOKS: string[] = readJson(join(TEXT, 'books.biblejson')).map((book: { id: string }) => book.id.toLowerCase());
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

  it.each(BOOKS)('%s: the pairs cover the text exactly, with usable English', (book) => {
    const { verses, readings } = readJson(join(PAIRS, `${book}.json`)) as Pairs;
    const text = versesOf(book);
    const problems: string[] = [];
    expect(Object.keys(verses)).toEqual(Object.keys(text));
    for (const [ref, pairs] of Object.entries(verses)) {
      const chinese = pairs.map(([zh]) => zh).join('');
      if (chinese !== text[ref]) problems.push(`${ref}: the pairs say ${chinese}, the text ${text[ref]}`);
      for (const [zh, en] of pairs) {
        if (!zh || (en !== null && !/^[A-Za-z][A-Za-z’', -]*$/.test(en))) problems.push(`${ref}: ${zh} ${en}`);
      }
    }
    for (const [ref, chosen] of Object.entries(readings)) {
      for (const { i, char, pinyin } of chosen) {
        if ([...(text[ref] ?? '')][i] !== char || !/^[a-zü]+[0-5]$/.test(pinyin)) {
          problems.push(`${ref}: the reading of ${char} (${i})`);
        }
      }
    }
    expect(problems).toEqual([]);
  });
});
