import { BIBLE_BOOK_ABBREVIATIONS } from '@/services/BibleBookAbbreviations';
import {
  createScriptureReferenceRequest,
  BIBLE_BOOK_NAMES,
  formatScriptureReference,
  getScriptureReaderParams,
  parseScriptureReference,
  resolveScriptureReference,
} from '@/services/BibleService';

describe('Bible scripture references', () => {
  it('creates a new request token for repeated navigation to the same verse', () => {
    expect(createScriptureReferenceRequest()).not.toBe(
      createScriptureReferenceRequest(),
    );
  });

  it('parses an English verse range into canonical reader coordinates', () => {
    expect(parseScriptureReference('Psalms 15:1-5')).toEqual({
      bookId: 'PSA',
      chapter: 15,
      verseStart: 1,
      verseEnd: 5,
    });
  });

  it('parses numbered books and an optional translation suffix', () => {
    expect(parseScriptureReference('1 John 3:16 (KJV)')).toEqual({
      bookId: '1JN',
      chapter: 3,
      verseStart: 16,
      verseEnd: 16,
    });
  });

  it('accepts localized book names and punctuation', () => {
    expect(parseScriptureReference('詩篇 15：1–5')).toEqual({
      bookId: 'PSA',
      chapter: 15,
      verseStart: 1,
      verseEnd: 5,
    });
    expect(parseScriptureReference('Salmos 15:1-5')).toEqual({
      bookId: 'PSA',
      chapter: 15,
      verseStart: 1,
      verseEnd: 5,
    });
  });

  it('treats bare numbers in one-chapter books as verse references', () => {
    expect(parseScriptureReference('Jude 9')).toEqual({
      bookId: 'JUD',
      chapter: 1,
      verseStart: 9,
      verseEnd: 9,
    });
    expect(parseScriptureReference('猶大書 9–11')).toEqual({
      bookId: 'JUD',
      chapter: 1,
      verseStart: 9,
      verseEnd: 11,
    });
    expect(parseScriptureReference('Philemon 6')).toEqual({
      bookId: 'PHM',
      chapter: 1,
      verseStart: 6,
      verseEnd: 6,
    });
    expect(parseScriptureReference('2 John 4')).toEqual({
      bookId: '2JN',
      chapter: 1,
      verseStart: 4,
      verseEnd: 4,
    });
    expect(parseScriptureReference('Obadiah 12')).toEqual({
      bookId: 'OBA',
      chapter: 1,
      verseStart: 12,
      verseEnd: 12,
    });
    expect(parseScriptureReference('3 John 5')).toEqual({
      bookId: '3JN',
      chapter: 1,
      verseStart: 5,
      verseEnd: 5,
    });
  });

  it('keeps explicit chapter and verse notation authoritative', () => {
    expect(parseScriptureReference('Jude 1:9')).toEqual({
      bookId: 'JUD',
      chapter: 1,
      verseStart: 9,
      verseEnd: 9,
    });
  });

  it('opens chapter one when only a book name is supplied', () => {
    expect(parseScriptureReference('Jude')).toEqual({
      bookId: 'JUD',
      chapter: 1,
    });
    expect(parseScriptureReference('約翰福音')).toEqual({
      bookId: 'JHN',
      chapter: 1,
    });
  });

  it('uses the first passage in compound or cross-chapter input', () => {
    expect(parseScriptureReference('Psalms 15:1-16:2')).toEqual({
      bookId: 'PSA',
      chapter: 15,
      verseStart: 1,
      verseEnd: 1,
    });
    expect(parseScriptureReference('John 3:16; Romans 8:1')).toEqual({
      bookId: 'JHN',
      chapter: 3,
      verseStart: 16,
      verseEnd: 16,
    });
    expect(parseScriptureReference('John 3:16, 18, 20')).toEqual({
      bookId: 'JHN',
      chapter: 3,
      verseStart: 16,
      verseEnd: 16,
    });
  });

  it('localizes a parsed reference without changing its coordinates', () => {
    const reference = parseScriptureReference('Psalms 15:1-5');
    expect(reference).not.toBeNull();
    expect(formatScriptureReference(reference!, 'zh')).toBe('詩篇 15:1-5');
    expect(formatScriptureReference(reference!, 'zh-cn')).toBe('诗篇 15:1-5');
    expect(formatScriptureReference(reference!, 'es')).toBe('Salmos 15:1-5');
  });

  it('routes non-English users to the corresponding translated verse range', () => {
    const reference = parseScriptureReference('Psalms 15:1-5');
    expect(getScriptureReaderParams(reference!, 'zh')).toEqual({
      translationId: 'cmn_cuv',
      bookId: 'PSA',
      chapter: '15',
      verseStart: '1',
      verseEnd: '5',
    });
    expect(getScriptureReaderParams(reference!, 'zh-cn').translationId).toBe(
      'cmn_cu1',
    );
    expect(getScriptureReaderParams(reference!, 'es').translationId).toBe('spa_r09');
  });

  it('provides a parseable name in every app language for all 66 books', () => {
    expect(Object.keys(BIBLE_BOOK_NAMES)).toHaveLength(66);
    Object.entries(BIBLE_BOOK_NAMES).forEach(([bookId, names]) => {
      Object.values(names).forEach((name) => {
        expect(parseScriptureReference(`${name} 1:1`)?.bookId).toBe(bookId);
      });
    });
  });

  it('reads every published short form and USFM code as its own book, and no other', () => {
    const misread: string[] = [];
    for (const [bookId, forms] of Object.entries(BIBLE_BOOK_ABBREVIATIONS)) {
      for (const form of [bookId, ...forms, ...Object.values(BIBLE_BOOK_NAMES[bookId])]) {
        const parsed = parseScriptureReference(`${form} 1:1`)?.bookId;
        if (parsed !== bookId) misread.push(`${form} → ${parsed} (not ${bookId})`);
      }
    }
    expect(misread).toEqual([]);
    expect(Object.keys(BIBLE_BOOK_ABBREVIATIONS)).toEqual(Object.keys(BIBLE_BOOK_NAMES));
  });

  it('reads references written the short ways people type them', () => {
    const at = (bookId: string, chapter: number, verseStart: number, verseEnd = verseStart) => ({
      bookId,
      chapter,
      verseStart,
      verseEnd,
    });
    const examples: [string, ReturnType<typeof at>][] = [
      // The Chinese Union Version's abbreviations, with full-width or ASCII digits.
      ['約3：16', at('JHN', 3, 16)],
      ['約３：１６', at('JHN', 3, 16)],
      ['约 3:16', at('JHN', 3, 16)],
      ['林前13:4-7', at('1CO', 13, 4, 7)],
      ['約壹1:9', at('1JN', 1, 9)],
      ['约一 1:9', at('1JN', 1, 9)],
      ['啟14:6', at('REV', 14, 6)],
      ['創1:1', at('GEN', 1, 1)],
      // English: SBL, Bible Gateway, USFM codes, and Roman numerals.
      ['Jn 3:16', at('JHN', 3, 16)],
      ['JHN 3:16', at('JHN', 3, 16)],
      ['Matt 5:3', at('MAT', 5, 3)],
      ['1 Cor 13:4', at('1CO', 13, 4)],
      ['1Co 13:4', at('1CO', 13, 4)],
      ['I Cor. 13:4', at('1CO', 13, 4)],
      ['II Tim 3:16', at('2TI', 3, 16)],
      ['Rev 14:12', at('REV', 14, 12)],
      ['Dan 8:14', at('DAN', 8, 14)],
      // The chapter and verse apart, or with a dot as Spanish Bibles write it.
      ['John 3 16', at('JHN', 3, 16)],
      ['Jn. 3.16', at('JHN', 3, 16)],
      // Spanish, as the Reina-Valera abbreviates.
      ['Gn 1:1', at('GEN', 1, 1)],
      ['Éx 20:8', at('EXO', 20, 8)],
      ['Sal 23:1', at('PSA', 23, 1)],
      ['Hch 2:38', at('ACT', 2, 38)],
      ['Stg 1:5', at('JAS', 1, 5)],
      ['Ap 22:14', at('REV', 22, 14)],
      ['1 S 17:45', at('1SA', 17, 45)],
    ];
    for (const [text, reference] of examples) {
      expect([text, parseScriptureReference(text)]).toEqual([text, reference]);
    }
    expect(parseScriptureReference('Sal 23')).toEqual({ bookId: 'PSA', chapter: 23 });
    expect(parseScriptureReference('詩 23')).toEqual({ bookId: 'PSA', chapter: 23 });
  });

  it('rejects unsupported or backwards input before fallback resolution', () => {
    expect(parseScriptureReference('Unknown 1:1')).toBeNull();
    expect(parseScriptureReference('John 3:16-10')).toBeNull();
    expect(parseScriptureReference('John 3-5')).toBeNull();
  });

  it('resolves malformed user input to Genesis 1:1', () => {
    expect(resolveScriptureReference('not a valid reference')).toEqual({
      bookId: 'GEN',
      chapter: 1,
      verseStart: 1,
      verseEnd: 1,
    });
    expect(getScriptureReaderParams(resolveScriptureReference('???'), 'zh-cn')).toEqual({
      translationId: 'cmn_cu1',
      bookId: 'GEN',
      chapter: '1',
      verseStart: '1',
      verseEnd: '1',
    });
  });
});

// Cases mutation testing (#600, area 4) showed unchecked: spacing, anchors, and the limits of a reference.
describe('Bible scripture reference edge cases', () => {
  it.each([
    ['John3:16', { bookId: 'JHN', chapter: 3, verseStart: 16, verseEnd: 16 }],
    ['John 3 : 16', { bookId: 'JHN', chapter: 3, verseStart: 16, verseEnd: 16 }],
    ['John3:16-18', { bookId: 'JHN', chapter: 3, verseStart: 16, verseEnd: 18 }],
    ['John 3 : 16 - 18', { bookId: 'JHN', chapter: 3, verseStart: 16, verseEnd: 18 }],
    ['John3 16', { bookId: 'JHN', chapter: 3, verseStart: 16, verseEnd: 16 }],
    ['John 3  16', { bookId: 'JHN', chapter: 3, verseStart: 16, verseEnd: 16 }],
    ['John 3 16-18', { bookId: 'JHN', chapter: 3, verseStart: 16, verseEnd: 18 }],
    ['John 3 16 - 18', { bookId: 'JHN', chapter: 3, verseStart: 16, verseEnd: 18 }],
    ['John3 16-18', { bookId: 'JHN', chapter: 3, verseStart: 16, verseEnd: 18 }],
    ['John 3:16 ; Mark 1:1', { bookId: 'JHN', chapter: 3, verseStart: 16, verseEnd: 16 }],
    ['John 3:16(NIV)', { bookId: 'JHN', chapter: 3, verseStart: 16, verseEnd: 16 }],
    ['John 3:16 (NIV) ', { bookId: 'JHN', chapter: 3, verseStart: 16, verseEnd: 16 }],
  ])('reads %s', (text, expected) => {
    expect(parseScriptureReference(text)).toEqual(expected);
  });

  it.each([
    'John3:16-4:2',
    'John 3:16-4:2',
    'John 3 : 16 - 4 : 2',
    'John 3:16 \u2013 4:2',
    'John 3:16\u20144:2',
    'John 10:5-11:2',
  ])('opens only the first verse of a passage that crosses chapters: %s', (text) => {
    const first = text.startsWith('John 10') ? { chapter: 10, verse: 5 } : { chapter: 3, verse: 16 };
    expect(parseScriptureReference(text)).toEqual({
      bookId: 'JHN',
      chapter: first.chapter,
      verseStart: first.verse,
      verseEnd: first.verse,
    });
  });

  it('reads book numbers with or without a space, and Roman numerals, whatever the case', () => {
    expect(parseScriptureReference('1co 13:4')).toMatchObject({ bookId: '1CO', chapter: 13 });
    expect(parseScriptureReference('1Co 13:4')).toMatchObject({ bookId: '1CO', chapter: 13 });
    expect(parseScriptureReference('1 Co. 13:4')).toMatchObject({ bookId: '1CO', chapter: 13 });
    expect(parseScriptureReference('I Co 13:4')).toMatchObject({ bookId: '1CO', chapter: 13 });
    expect(parseScriptureReference('II Cor 1:1')).toMatchObject({ bookId: '2CO' });
    expect(parseScriptureReference('iii john 4')).toEqual({ bookId: '3JN', chapter: 1, verseStart: 4, verseEnd: 4 });
    expect(parseScriptureReference('Song  of   Solomon 2:1')).toMatchObject({ bookId: 'SNG', chapter: 2 });
  });

  it.each([
    'John 3:16 extra',
    'John (NIV) 3:16',
    'John 0:5',
    'John 3:0',
    'John 3:16-5',
    'John 0',
    'John 3-5',
    'Jude 9-5',
    'Jude 0',
    'Notabook 3',
    'Notabook 3:16',
    '',
  ])('rejects %p', (text) => {
    expect(parseScriptureReference(text)).toBeNull();
  });

  it('reads a range inside a one-chapter book, including a one-verse range', () => {
    expect(parseScriptureReference('Jude 5-5')).toEqual({ bookId: 'JUD', chapter: 1, verseStart: 5, verseEnd: 5 });
    expect(parseScriptureReference('Jude 5-9')).toEqual({ bookId: 'JUD', chapter: 1, verseStart: 5, verseEnd: 9 });
    expect(parseScriptureReference('Jude 9')).toEqual({ bookId: 'JUD', chapter: 1, verseStart: 9, verseEnd: 9 });
  });

  it('has no name for a book it does not know', () => {
    expect(formatScriptureReference({ bookId: 'XXX', chapter: 1 }, 'en')).toBeNull();
  });

  it('counts requests up, one at a time', () => {
    jest.spyOn(Date, 'now').mockReturnValue(1);
    const number = (token: string) => Number(token.split('-')[1]);
    const first = createScriptureReferenceRequest();
    const second = createScriptureReferenceRequest();
    expect(number(second)).toBe(number(first) + 1);
  });
});

