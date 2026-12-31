import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import {
  fetchBooks,
  fetchChapter,
  getTranslationAttribution,
  isSelahMarker,
  needsSpaceAfterFootnote,
  normalizeFetchBibleText,
} from '@/services/BibleService';
import { getBiblePinyinLines } from '@/services/BiblePinyinService';

// The public-domain 1919 Chinese Union Version that ships with the app (#517),
// built by scripts/build-cuv-1919.mjs from WordProject's text and the reviewed
// corrections in scripts/cuv-1919-corrections.json.

type Part = string | { type: string; contents: string; level?: number };
type Book = { book: string; contents: Part[][][] };

const SCRIPTS = ['hant', 'hans'] as const;
const folder = (script: string) => join(process.cwd(), 'assets/bible/cuv1919', script);
const readJson = (script: string, name: string) =>
  JSON.parse(readFileSync(join(folder(script), `${name}.biblejson`), 'utf8'));
// In Bible order, from the book list.
const BOOKS: string[] = readJson('hant', 'books').map((book: { id: string }) => book.id.toLowerCase());
const OLD_TESTAMENT = BOOKS.slice(0, 39);

const versesOf = (script: string) =>
  BOOKS.flatMap((book) => {
    const { contents } = readJson(script, book) as Book;
    return contents.flatMap((chapter, c) =>
      chapter.flatMap((verse, v) => (verse.length ? [{ ref: `${book} ${c}:${v}`, book, parts: verse }] : [])),
    );
  });
const textOf = (parts: Part[]) => parts.filter((part): part is string => typeof part === 'string').join('');
const notesOf = (parts: Part[]) =>
  parts.flatMap((part) => (typeof part !== 'string' && part.type === 'note' ? [part.contents] : []));
const partsOf = (script: string, ref: string) => {
  const [book, cv] = ref.split(' ');
  const [c, v] = cv.split(':').map(Number);
  return (readJson(script, book) as Book).contents[c][v];
};
const verse = (script: string, ref: string) => textOf(partsOf(script, ref));

const ALL = { hant: versesOf('hant'), hans: versesOf('hans') };

describe('1919 Chinese Union Version text', () => {
  it('has every book and verse, numbered the same in both scripts', () => {
    expect(BOOKS).toHaveLength(66);
    for (const script of SCRIPTS) {
      expect(readdirSync(folder(script)).sort()).toEqual([...BOOKS, 'books'].map((name) => `${name}.biblejson`).sort());
    }
    expect(ALL.hant).toHaveLength(31104);
    expect(ALL.hans.map(({ ref }) => ref)).toEqual(ALL.hant.map(({ ref }) => ref));
  });

  it('lists each book with its name and size', () => {
    for (const script of SCRIPTS) {
      const books = readJson(script, 'books');
      expect(books.map((book: { id: string }) => book.id.toLowerCase())).toEqual(BOOKS);
      for (const { id, name, numberOfChapters, totalNumberOfVerses } of books) {
        const { contents } = readJson(script, id.toLowerCase()) as Book;
        expect(name).toMatch(/\p{Script=Han}/u);
        expect(numberOfChapters).toBe(contents.length - 1);
        expect(totalNumberOfVerses).toBe(contents.slice(1).reduce((sum, chapter) => sum + chapter.length - 1, 0));
      }
    }
    expect(readJson('hant', 'books')[0].name).toBe('創世記');
    expect(readJson('hans', 'books')[0].name).toBe('创世记');
  });

  it('has nothing a phone could fail to show and none of WordProject’s markers', () => {
    for (const script of SCRIPTS) {
      for (const { ref, parts } of ALL[script]) {
        const text = parts.map((part) => (typeof part === 'string' ? part : part.contents)).join('');
        // Private-use placeholders, characters outside the Basic Multilingual Plane,
        // and WordProject's "(1:15)"-style markers or stray Latin text.
        expect([ref, /[-]|[\u{10000}-\u{10ffff}]|[A-Za-z0-9()[\]]/u.test(text)]).toEqual([ref, false]);
      }
    }
  });

  it('keeps the 1919 respectful space only before 神', () => {
    for (const { ref, parts } of ALL.hant) {
      for (const match of [textOf(parts), ...notesOf(parts)].join('').matchAll(/　(.)/gu)) {
        expect([ref, match[1]]).toEqual([ref, '神']);
      }
    }
  });

  it('keeps the fixes made to WordProject’s copy', () => {
    expect(verse('hant', 'gen 1:10').startsWith('神稱旱地為地')).toBe(true);
    expect(notesOf(partsOf('hant', 'gen 33:20'))).toEqual(['就是　神以色列　神的意思']);
    expect(verse('hant', 'gen 33:20')).toBe('在那裡築了一座壇、起名叫伊利伊羅伊以色列。');
    expect(verse('hant', 'neh 10:12')).toBe('撒刻、示利比、示巴尼、');
    expect(verse('hant', '1ch 2:8')).toBe('以探的兒子是亞撒利雅。');
    expect(verse('hant', 'job 3:2')).toBe('說、');
    expect(verse('hant', 'rev 12:18')).toBe('那時龍就站在海邊的沙上。');
    expect(notesOf(partsOf('hant', 'jer 46:20'))).toEqual(['毀滅或作牛虻']);
    // Found by the last check against open-bibles (test/cuv-1919-witnesses.test.ts).
    expect(verse('hant', 'num 13:8')).toBe('屬以法蓮支派的、有嫩的兒子何西阿．');
    expect(notesOf(partsOf('hant', 'pro 31:8'))).toEqual(['或作不能自辯的']);
    expect(verse('hant', 'job 39:19')).toContain('挓挲的騌');
    expect(verse('hant', 'exo 20:20').endsWith('不至犯罪。')).toBe(true);
    // Copying mistakes that Wikisource shares, found against the modern editions.
    for (const [ref, right, simplified] of [
      ['gen 41:10', '護衛長府內的監裡', '护卫长府内的监里'],
      ['gen 43:19', '挨近約瑟的家宰', '挨近约瑟的家宰'],
      ['gen 45:6', '還有五年不能耕種', '还有五年不能耕种'],
      ['gen 45:10', '你和你的兒子', '你和你的儿子'],
      ['1sa 30:14', '迦勒地的南方', '迦勒地的南方'],
      ['jer 4:22', '我的百姓愚頑', '我的百姓愚顽'],
      ['ezk 32:20', '仆倒', '仆倒'],
      ['mat 13:39', '收割的時候、就是世界的末了．收割的人、就是天使。', '收割的时候、就是世界的末了．收割的人、就是天使。'],
      ['1co 3:12', '禾秸', '禾秸'],
      ['2co 11:20', '侮慢你們', '侮慢你们'],
    ]) {
      expect(verse('hant', ref)).toContain(right);
      expect(verse('hans', ref)).toContain(simplified);
    }
    // WordProject wrote 撒都該 (Sadducees) into Old Testament names 220 times.
    for (const { ref, book, parts } of ALL.hant) {
      if (OLD_TESTAMENT.includes(book)) expect([ref, textOf(parts).includes('撒都該')]).toEqual([ref, false]);
    }
  });

  it('keeps every Sadducee in the New Testament, where both other 1919 copies have them', () => {
    // The fixes took 撒都該 out of Old Testament names, such as 亞撒都該利雅 for
    // 亞撒利雅, so check none of the real Sadducees went with them.
    const sadducees = [
      'mat 3:7', 'mat 16:1', 'mat 16:6', 'mat 16:11', 'mat 16:12', 'mat 22:23', 'mat 22:34',
      'mrk 12:18', 'luk 20:27', 'act 4:1', 'act 5:17', 'act 23:6', 'act 23:7', 'act 23:8',
    ];
    for (const [script, word] of [['hant', '撒都該'], ['hans', '撒都该']] as const) {
      const found = ALL[script].filter(({ parts }) =>
        [textOf(parts), ...notesOf(parts)].join('').includes(word),
      );
      expect([script, found.map(({ ref }) => ref)]).toEqual([script, sadducees]);
    }
  });

  it('never starts a verse by repeating the one before', () => {
    // Wikisource's copy starts John 8:1 with 7:53's words; the app keeps them in 7:53.
    expect(verse('hant', 'jhn 7:53')).toBe('於是各人都回家去了．');
    expect(verse('hant', 'jhn 8:1')).toBe('耶穌卻往橄欖山去。');
    const bare = (parts: Part[]) => textOf(parts).replace(/[\s。．、，；：！？]/gu, '');
    ALL.hant.forEach(({ ref, book, parts }, index) => {
      const before = ALL.hant[index - 1];
      if (!before || before.book !== book || bare(before.parts).length < 4) return;
      expect([ref, bare(parts).startsWith(bare(before.parts))]).toEqual([ref, false]);
    });
  });

  it('makes each note inside a verse a footnote, and keeps the verses printed in 〔〕', () => {
    for (const script of SCRIPTS) {
      const notes = ALL[script].flatMap(({ parts }) => notesOf(parts));
      expect(notes).toHaveLength(1027);
      expect(notes.every((note) => note && !/[〔〕]/u.test(note))).toBe(true);
    }
    expect(ALL.hans.map(({ parts }) => notesOf(parts).length)).toEqual(ALL.hant.map(({ parts }) => notesOf(parts).length));
    expect(partsOf('hant', 'gen 4:1')).toEqual([
      '有一日、那人和他妻子夏娃同房、夏娃就懷孕、生了該隱、',
      { type: 'note', contents: '就是得的意思' },
      '便說、耶和華使我得了一個男子。',
    ]);
    // Left in the text: Selah, and the 12 verses that are all in 〔〕.
    const bracketed = ALL.hant.filter(({ parts }) => /〔(?!細拉〕)/u.test(textOf(parts))).map(({ ref }) => ref);
    expect(bracketed).toHaveLength(12);
    expect(bracketed).toEqual(expect.arrayContaining(['exo 16:36', 'mat 18:11', 'jhn 5:4', 'act 8:37']));
    expect(verse('hant', 'mat 18:11')).toBe('〔人子來為要拯救失喪的人〕');
  });

  it('says in a footnote of its own where this edition departs from its digital source, or later ones from it', () => {
    // docs/rights-records/cuv-1919-2026-10-27/README.md, step 9.
    const ours = (script: 'hant' | 'hans') =>
      Object.fromEntries(
        ALL[script].flatMap(({ ref, parts }) =>
          notesOf(parts).flatMap((note) => (/本[電电]子版[註注]：/u.test(note) ? [[ref, note]] : [])),
        ),
      );
    const source = '本電子版註：所據電子文本';
    expect(ours('hant')).toEqual({
      'gen 40:7': '本電子版註：新標點和合本作你們',
      'gen 41:10': `${source}作府佈的，今改為府內的`,
      'gen 43:19': `${source}作挨進，今改為挨近`,
      'gen 45:6': `${source}作還在五年，今改為還有五年`,
      'gen 45:10': `${source}作你我兒子，今改為你的兒子`,
      'gen 47:19': '本電子版註：新標點和合本作買我們和我們的地',
      'num 4:9': `${source}的頓號位置有誤，今改正`,
      '1sa 30:14': `${source}作迦勒的的，今改為迦勒地的`,
      '2ch 1:17': '本電子版註：新標點和合本作六百',
      'jer 4:22': `${source}作百性，今改為百姓`,
      'ezk 32:20': `${source}作仆到，今改為仆倒`,
      'mat 13:39': `${source}的頓號位置有誤，今改正`,
      'jhn 20:27': '摸原文作看（本電子版註：所據電子文本將此註印在經文中）',
      '1co 3:12': `${source}作禾楷，今改為禾秸`,
      '2co 11:20': `${source}作悔慢，今改為侮慢`,
    });
    expect(Object.keys(ours('hans'))).toEqual(Object.keys(ours('hant')));
    expect(ours('hans')['gen 40:7']).toBe('本电子版注：新标点和合本作你们');
    // Where the 1919 copies agree and only later editions differ, the verse keeps the 1919 words.
    for (const [ref, words] of [
      ['gen 40:7', '他們今日為甚麼面帶愁容'],
      ['gen 47:19', '買我們的我們的地'],
      ['2ch 1:17', '每輛價銀七百舍客勒'],
      ['jhn 20:27', '摸我的手'],
    ]) {
      expect(verse('hant', ref)).toContain(words);
    }
  });

  it('shows Psalm titles as headings and puts a Selah ending a verse on its own line', () => {
    const psalm3 = (readJson('hant', 'psa') as Book).contents[3];
    expect(psalm3[1][0]).toEqual({ type: 'heading', contents: '〔大衛逃避他兒子押沙龍的時候作的詩。〕', level: 3 });
    expect(textOf(psalm3[2]).split('\n').pop()).toBe('〔細拉〕');
    expect(isSelahMarker('cmn_cuv', '〔細拉〕')).toBe(true);
    expect(isSelahMarker('cmn_cu1', '〔细拉〕')).toBe(true);
    // One inside a verse stays where it is.
    expect(verse('hant', 'hab 3:3')).toContain('〔細拉〕他的榮光遮蔽諸天');
  });

  it('pairs every Han character with one pinyin syllable, as the reader shows it', () => {
    // 著 is zhù only where it means famous (著名) or writing (著書); elsewhere it's
    // zhe, as in 穿著 and 按著名 (by name), which the converter misreads.
    const zhu: string[] = [];
    // The readings are those of the word-by-word recordings, in both scripts. If
    // this fails, run scripts/word-by-word/make_app_pinyin.py.
    const recorded = JSON.parse(readFileSync('test/fixtures/bible-pinyin.json', 'utf8'));
    for (const script of SCRIPTS) {
      const readings = new Map(BOOKS.map((book) => [book, createHash('sha256')]));
      for (const { ref, book, parts } of ALL[script]) {
        const syllables: string[] = [];
        for (const part of parts) {
          const shown = normalizeFetchBibleText(typeof part === 'string' ? part : part.contents);
          const tokens = getBiblePinyinLines(shown).flat();
          const problems = tokens.filter(
            (token) => /\p{Script=Han}/u.test(token.text) !== Boolean(token.pinyin),
          );
          expect([ref, problems]).toEqual([ref, []]);
          expect(tokens.map((t) => `${t.prefix ?? ''}${t.text}${t.suffix ?? ''}`).join('')).toBe(shown.replace(/\n/g, ''));
          if (tokens.some((t) => t.text === '著' && t.pinyin === 'zhù')) zhu.push(`${script} ${ref}`);
          if (typeof part === 'string') syllables.push(...tokens.flatMap((t) => t.pinyin ?? []));
        }
        readings.get(book)?.update(`${syllables.join(' ')}\n`);
      }
      const shown = Object.fromEntries([...readings].map(([book, hash]) => [book, hash.digest('hex').slice(0, 16)]));
      expect([script, shown]).toEqual([script, recorded]);
    }
    const famousOrWriting = ['1ch 8:28', '1ch 9:34', '1ch 12:30', 'ecc 12:12', 'amo 6:1'];
    expect(zhu.sort()).toEqual(SCRIPTS.flatMap((script) => famousOrWriting.map((ref) => `${script} ${ref}`)).sort());
  });
});

describe('reading the bundled text', () => {
  it('opens a chapter with no network request and credits the 1919 text', async () => {
    const fetchSpy = jest.spyOn(global, 'fetch');
    const chapter = await fetchChapter('cmn_cuv', 'PSA', 23);

    expect(fetchSpy).not.toHaveBeenCalled();
    expect(chapter.translation.name).toBe('和合本（1919）');
    expect(chapter.translation.attribution).toBe('Public domain (1919). Text adapted from WordProject.');
    expect(chapter.thisChapterLink).toBe('bundled:cuv1919/hant/psa');
    expect(chapter.chapter.content[0]).toEqual({ type: 'heading', content: ['〔大衛的詩。〕'] });
    expect(chapter.chapter.content[1]).toMatchObject({ type: 'verse', number: 1, content: ['耶和華是我的牧者．我必不至缺乏。'] });
    expect(chapter.numberOfVerses).toBe(6);
  });

  // A Chinese reader saw the credit at the end of each chapter in English (#807).
  it('credits the text in the app’s language', async () => {
    const credit = async (translationId: string, language: 'en' | 'zh' | 'zh-cn' | 'es') =>
      getTranslationAttribution((await fetchChapter(translationId, 'PSA', 23)).translation, language);

    expect(await credit('cmn_cuv', 'zh')).toBe('公有領域（1919）。經文取自 WordProject，並經校訂。');
    expect(await credit('cmn_cu1', 'zh-cn')).toBe('公有领域（1919）。经文取自 WordProject，并经校订。');
    expect(await credit('cmn_cuv', 'es')).toBe('Dominio público (1919). Texto adaptado de WordProject.');
    expect(await credit('cmn_cu1', 'en')).toBe('Public domain (1919). Text adapted from WordProject.');
    expect(await credit('spa_r09', 'zh')).toBe('公有領域。經文由 fetch(bible) 提供。');
    expect(await credit('spa_r09', 'es')).toBe('Dominio público. Texto proporcionado por fetch(bible).');
    // The BSB has no credit line; another translation's comes as its source gives it.
    expect(await credit('BSB', 'zh')).toBeUndefined();
    expect(getTranslationAttribution({ id: 'other', attribution: 'From its publisher.' }, 'zh')).toBe('From its publisher.');
    expect(readFileSync('app/(tabs)/bible/index.tsx', 'utf8')).toContain(
      'getTranslationAttribution(chapterData.translation, language)',
    );
  });

  it('shows the 1919 notes as footnotes where they stood', async () => {
    const chapter = await fetchChapter('cmn_cuv', 'JHN', 3);
    const verse15 = chapter.chapter.content.find((item) => item.type === 'verse' && item.number === 15);
    const noteId = chapter.chapter.footnotes.find((note) => note.reference?.verse === 15)?.noteId;

    expect(chapter.chapter.footnotes).toContainEqual(
      expect.objectContaining({ text: '或作叫一切信的人在他裡面得永生', reference: { chapter: 3, verse: 15 } }),
    );
    expect(verse15).toMatchObject({ content: ['叫一切信他的都得永生。', { noteId }] });

    // The respectful space before 神 shows as it does in the verse text.
    const genesis = await fetchChapter('cmn_cuv', 'GEN', 33);
    expect(genesis.chapter.footnotes.map((note) => note.text)).toContain('就是 神以色列 神的意思');
  });

  it('puts no space after a footnote marker in Chinese, as it does in English', () => {
    expect(needsSpaceAfterFootnote('with the')).toBe(true);
    for (const text of ['便說、', '、雅各', '．', '『他', '. And', '']) {
      expect([text, needsSpaceAfterFootnote(text)]).toEqual([text, false]);
    }
  });

  it('gives a Selah ending a verse its own item, which the reader right-aligns', async () => {
    const psalm = await fetchChapter('cmn_cuv', 'PSA', 3);
    expect(psalm.chapter.content.find((item) => item.type === 'verse' && item.number === 2)).toMatchObject({
      content: ['有許多人議論我說、他得不著 神的幫助。', '\n〔細拉〕'],
    });
    // One inside a verse stays where 1919 prints it.
    const habakkuk = await fetchChapter('cmn_cu1', 'HAB', 3);
    expect(habakkuk.chapter.content.find((item) => item.type === 'verse' && item.number === 3)).toMatchObject({
      content: ['神从提幔而来、圣者从巴兰山临到。〔细拉〕他的荣光遮蔽诸天、颂赞充满大地。'],
    });
  });

  it('lists the books of the Simplified text from the app', async () => {
    const fetchSpy = jest.spyOn(global, 'fetch');
    const books = await fetchBooks('cmn_cu1');

    expect(fetchSpy).not.toHaveBeenCalled();
    expect(books).toHaveLength(66);
    expect(books[18]).toMatchObject({ id: 'PSA', name: '诗篇', numberOfChapters: 150 });
  });
});
