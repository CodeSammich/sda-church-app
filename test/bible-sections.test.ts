import {
  BIBLE_SECTIONS,
  BIBLE_TESTAMENT_NAMES,
  getBibleSectionOfBook,
  getBookGroupTitleDirection,
  getBookListGroups,
} from '@/constants/BibleSections';
import type { SupportedLanguage } from '@/constants/LanguageContext';
import { BIBLE_AUDIO_BOOKS } from '@/services/BibleAudioSources';
import { BIBLE_BOOK_NAMES } from '@/services/BibleService';

// The Bible's sections, as Offline Bible Audio groups its books (#556).
const LANGUAGES = ['en', 'zh', 'zh-cn', 'es'] as const;

describe('Bible sections', () => {
  it('hold every one of the 66 books once, in canonical order', () => {
    const books = BIBLE_SECTIONS.flatMap((section) => section.books);
    expect(books).toHaveLength(66);
    expect(new Set(books).size).toBe(66);
    expect(books).toEqual(BIBLE_AUDIO_BOOKS.map(([bookId]) => bookId));
    expect(books).toEqual(Object.keys(BIBLE_BOOK_NAMES));
  });

  it('split the Testaments at Matthew, and keep each section in one', () => {
    const old = BIBLE_SECTIONS.filter(({ testament }) => testament === 'old').flatMap(({ books }) => books);
    expect(old).toHaveLength(39);
    expect(old.at(-1)).toBe('MAL');
    expect(BIBLE_SECTIONS.filter(({ testament }) => testament === 'new').flatMap(({ books }) => books)[0]).toBe('MAT');
    // Sections run in order, Old Testament first.
    expect(BIBLE_SECTIONS.map(({ testament }) => testament).join(' ')).toMatch(/^(old )+(new ?)+$/);
  });

  it('use the usual grouping', () => {
    expect(BIBLE_SECTIONS.map(({ id, books }) => [id, books.length, books[0]])).toEqual([
      ['law', 5, 'GEN'],
      ['history', 12, 'JOS'],
      ['poetry', 5, 'JOB'],
      ['major-prophets', 5, 'ISA'],
      ['minor-prophets', 12, 'HOS'],
      ['gospels', 4, 'MAT'],
      ['acts', 1, 'ACT'],
      ['pauls-letters', 13, 'ROM'],
      ['general-letters', 8, 'HEB'],
      ['revelation', 1, 'REV'],
    ]);
    expect(getBibleSectionOfBook('JHN')?.id).toBe('gospels');
    expect(getBibleSectionOfBook('LAM')?.id).toBe('major-prophets');
    expect(getBibleSectionOfBook('PHM')?.id).toBe('pauls-letters');
    expect(getBibleSectionOfBook('XYZ')).toBeUndefined();
  });

  it('name each section and Testament in every language, and a one-book section as its book', () => {
    for (const section of BIBLE_SECTIONS) {
      for (const language of LANGUAGES) expect(section.name[language]).toBeTruthy();
      if (section.books.length === 1) expect(section.name).toEqual(BIBLE_BOOK_NAMES[section.books[0]]);
    }
    for (const testament of Object.values(BIBLE_TESTAMENT_NAMES)) {
      for (const language of LANGUAGES) expect(testament.name[language]).toBeTruthy();
    }
    expect(BIBLE_SECTIONS.map(({ name }) => name.zh)).toEqual([
      '摩西五經',
      '歷史書',
      '詩歌智慧書',
      '大先知書',
      '小先知書',
      '福音書',
      '使徒行傳',
      '保羅書信',
      '普通書信',
      '啟示錄',
    ]);
  });

  // The Bible's book list, in the same groups (#807, #866): reaching John took
  // five drags through 66 names with none. test/bible-book-list.test.ts
  // checks how it's drawn.
  describe('in the book list', () => {
    const books = Object.keys(BIBLE_BOOK_NAMES).map((id) => ({ id }));

    it('group every book once, in order, with each Testament above its first group', () => {
      const groups = getBookListGroups(books, 'en');
      expect(groups.map(({ testament, title, books: inGroup }) => [testament, title, inGroup.length])).toEqual([
        ['Old Testament', 'Law', 5],
        [undefined, 'History', 12],
        [undefined, 'Poetry and Wisdom', 5],
        [undefined, 'Major Prophets', 5],
        [undefined, 'Minor Prophets', 12],
        ['New Testament', 'Gospels', 4],
        // A group of one book has no title, as in the downloads: it would
        // repeat the book's name.
        [undefined, undefined, 1],
        [undefined, 'Paul’s Letters', 13],
        [undefined, 'General Letters', 8],
        [undefined, undefined, 1],
      ]);
      expect(groups.filter(({ title }) => !title).flatMap(({ books: inGroup }) => inGroup.map(({ id }) => id))).toEqual([
        'ACT',
        'REV',
      ]);
      expect(groups.flatMap(({ books: inGroup }) => inGroup)).toEqual(books);
      expect(new Set(groups.map(({ id }) => id)).size).toBe(groups.length);
    });

    it('name them in the app’s language', () => {
      const names = (language: SupportedLanguage) =>
        getBookListGroups(books, language).slice(0, 2).flatMap(({ testament, title }) => [testament, title]);
      expect(names('zh')).toEqual(['舊約', '摩西五經', undefined, '歷史書']);
      expect(names('zh-cn')).toEqual(['旧约', '摩西五经', undefined, '历史书']);
      expect(names('es')).toEqual(['Antiguo Testamento', 'Pentateuco', undefined, 'Libros históricos']);
    });

    it('group only the books a translation has', () => {
      const shown = (ids: string[]) =>
        getBookListGroups(ids.map((id) => ({ id })), 'en').map(({ testament, title, books: inGroup }) => [
          testament,
          title,
          inGroup.map(({ id }) => id).join(' '),
        ]);
      // A New Testament alone starts with its own heading; a book in no
      // section follows the one before it.
      expect(shown(['MAT', 'XYZ', 'MRK', 'ACT'])).toEqual([
        ['New Testament', 'Gospels', 'MAT XYZ MRK'],
        [undefined, undefined, 'ACT'],
      ]);
      // One that comes first has nothing to follow. Psalms alone is still
      // only part of its section, so it keeps the section's title.
      expect(shown(['XYZ', 'PSA'])).toEqual([
        [undefined, undefined, 'XYZ'],
        ['Old Testament', 'Poetry and Wisdom', 'PSA'],
      ]);
      expect(shown([])).toEqual([]);
    });

    it('write a group’s title vertically in Chinese, and as normal text in any other language', () => {
      expect(LANGUAGES.map((language) => [language, getBookGroupTitleDirection(language)])).toEqual([
        ['en', 'normal'],
        ['zh', 'vertical'],
        ['zh-cn', 'vertical'],
        ['es', 'normal'],
      ]);
      // A language not in the list, as a new one is at first.
      expect(getBookGroupTitleDirection('vi' as SupportedLanguage)).toBe('normal');
    });
  });
});
