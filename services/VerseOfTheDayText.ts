import * as BibleService from '@/services/BibleService';
import {
  balanceQuotationMarks,
  formatVerseReference,
  getVerseOfTheDayChoices,
  type VerseReference,
} from '@/services/VerseOfTheDay';

export interface VerseOfTheDayText extends VerseReference {
  /** The verse, or a passage's verses run together, without their numbers. */
  text: string;
  /**
   * The same, with the number of each verse after the first before it, such
   * as `… my heart. [6] Trust …`. The widget shows the first one's number
   * before the text itself.
   */
  numberedText: string;
  /** The book's name in the translation with the chapter and verse, such as `Psalm 23:1` or `Proverbs 3:5-6`. */
  reference: string;
}

/**
 * Where one of the app's Bibles numbers a verse of the day differently from
 * the English numbering HelloAO's list uses, checked by hand. The day shows
 * the translation's own verse, under its own number. A verse listed with its
 * own number was checked and is the same.
 * test/verse-of-the-day.test.ts fails on a verse in a chapter whose numbers
 * shift in one of the Bibles that isn't listed here.
 */
export const VERSE_OF_THE_DAY_NUMBERING: Record<string, Record<string, { chapter: number; verse: number }>> = {
  spa_r09: {
    // The Reina-Valera 1909 the app ships ends Hosea 13:16 with the English
    // 14:1, so its Hosea 14 runs a verse behind: "Yo medicinaré su rebelión" is 14:3.
    'HOS 14:4': { chapter: 14, verse: 3 },
    // Its 2 Corinthians 13 joins the English 13:12 and 13:13 after this verse,
    // so 13:11 ("Resta, hermanos, que tengáis gozo") is the same.
    '2CO 13:11': { chapter: 13, verse: 11 },
  },
};

const isChineseTranslation = (translationId: string) =>
  BibleService.SUPPORTED_TRANSLATIONS.find((t) => t.id === translationId)?.lang.startsWith('zh') ?? false;

/**
 * Reads a verse of the day from the Bible text that ships with the app, for
 * the home page and the Android widget. Returns null if the translation lacks
 * the book or any of the passage's verses.
 */
export async function loadVerseOfTheDayText(
  translationId: string,
  selection: VerseReference,
): Promise<VerseOfTheDayText | null> {
  const renumbered = VERSE_OF_THE_DAY_NUMBERING[translationId]?.[formatVerseReference(selection)];
  const chapter = renumbered?.chapter ?? selection.chapter;
  const firstVerse = renumbered?.verse ?? selection.verse;
  const lastVerse = firstVerse + ((selection.endVerse ?? selection.verse) - selection.verse);

  const books = await BibleService.fetchBooks(translationId);
  const book = books.find((b) => b.id === selection.bookId);
  if (!book) return null;
  const chapterData = await BibleService.fetchChapter(translationId, book.id, chapter);
  const verses: { number: number; text: string }[] = [];
  for (let number = firstVerse; number <= lastVerse; number += 1) {
    const verseContent = chapterData.chapter.content.find(
      (c) => c.type === 'verse' && c.number === number,
    ) as BibleService.ChapterVerse | undefined;
    const text = verseContent
      ? BibleService.renderVerseToPlainText(translationId, verseContent).trim()
      : '';
    if (!text) return null;
    verses.push({ number, text });
  }

  // A poem's verses keep their lines; prose runs on, without a space in Chinese.
  const join = (withNumbers: boolean) =>
    verses
      .map(({ number, text }, index) => {
        if (index === 0) return text;
        const previous = verses[index - 1].text;
        const separator =
          previous.includes('\n') || text.includes('\n')
            ? '\n'
            : withNumbers || !isChineseTranslation(translationId)
              ? ' '
              : '';
        return `${separator}${withNumbers ? `[${number}] ` : ''}${text}`;
      })
      .join('');

  const endVerse = lastVerse > firstVerse ? lastVerse : undefined;
  return {
    // The Bible text keeps its own punctuation. Only quotation marks that
    // open or close in a neighboring verse are balanced.
    text: balanceQuotationMarks(join(false)),
    numberedText: balanceQuotationMarks(join(true)),
    reference: `${book.name} ${chapter}:${firstVerse}${endVerse ? `-${endVerse}` : ''}`,
    bookId: book.id,
    chapter,
    verse: firstVerse,
    ...(endVerse ? { endVerse } : {}),
  };
}

/**
 * Today's verse in a translation: the day's verse, or the app's own list's
 * if the translation lacks it. Null if it lacks both.
 */
export async function loadTodaysVerse(
  translationId: string,
  now: Date = new Date(),
): Promise<VerseOfTheDayText | null> {
  for (const choice of getVerseOfTheDayChoices(now)) {
    const verse = await loadVerseOfTheDayText(translationId, choice);
    if (verse) return verse;
  }
  return null;
}

/** The name the app shows for a Bible translation, such as `BSB`. */
export function getTranslationName(translationId: string): string {
  return BibleService.SUPPORTED_TRANSLATIONS.find((t) => t.id === translationId)?.name || translationId;
}

/** What the app shares for a verse of the day: the verse, then its reference and translation. */
export function formatVerseOfTheDayShare(
  verse: { text: string; reference: string },
  translationName: string,
): string {
  return `${verse.text}\n\n— ${verse.reference} (${translationName})`;
}
