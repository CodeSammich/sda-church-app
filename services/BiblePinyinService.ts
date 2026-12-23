import OpenCC from 'opencc-js/t2cn';
import { customPinyin, pinyin } from 'pinyin-pro';

import pinyinFixes from './BiblePinyinFixes.json';
import { SUPPORTED_TRANSLATIONS } from './BibleService';
import simplifiedFixes from './BibleSimplifiedFixes.json';

const opencc = OpenCC.Converter({ from: 'tw', to: 'cn' });
// With the phrases opencc-js gets wrong fixed, such as 按著名 (by name) read as
// 著名 (famous), so 著 reads zhe, not zhù. The Simplified text has the same fixes,
// so search converts a query with this too (services/BibleSearch.ts).
export const traditionalToSimplified = (text: string) =>
  simplifiedFixes.phrases.reduce(
    (converted, [from, to]) => converted.split(from).join(to),
    opencc(text),
  );

export interface BiblePinyinToken {
  text: string;
  pinyin?: string;
  prefix?: string;
  suffix?: string;
}

// Bind punctuation to a neighbouring ruby token so it cannot wrap on its own
// or make a pronunciation appear over the wrong visual cell. Unicode's Ps/Pi
// categories cover Chinese opening quotes and brackets; every other punctuation
// mark (including 。、，；：！？…— and their ASCII forms) binds backward.
const OPENING_PUNCTUATION = /^[\p{Ps}\p{Pi}]$/u;
const PUNCTUATION = /^\p{P}$/u;

// pinyin-pro handles ordinary polyphonic words contextually. Keep this list
// intentionally small and limited to Bible-specific readings that its general
// dictionary does not recognize.
customPinyin({
  参孙: 'shēn sūn',
  // Two rare characters in the 1919 Chinese Union Version that pinyin-pro doesn't
  // know, in the simplified forms the reading is looked up by: 𫈟 (茵蔯, wormwood)
  // and 䍁 (繸子, tassels).
  '𫈟': 'chén',
  '䍁': 'suì',
});

export const isChineseBibleTranslation = (translationId: string) =>
  SUPPORTED_TRANSLATIONS.some(
    (translation) =>
      translation.id === translationId && translation.lang.startsWith('zh'),
  );

// pinyin-pro works from the text alone, so it misreads some characters with two
// readings, such as 為 (wéi in 行為, wèi in 因為). For each of them this holds the
// contexts that settle its reading in the Chinese Union Version, as "行_" for the
// character after 行. scripts/word-by-word/make_app_pinyin.py makes the list from
// the word-by-word recordings, so the app shows what they say.
const CONTEXT_REACH = 5;
const fixesByCharacter = new Map(
  Object.entries(pinyinFixes.characters as Record<string, Record<string, string>>).map(
    ([character, readings]) => [
      character,
      new Map(
        Object.entries(readings).flatMap(([reading, contexts]) =>
          contexts.split(' ').map((context) => [context, reading] as const),
        ),
      ),
    ],
  ),
);

/** The corrected reading of a character, in a line of Han characters and "|"s. */
const fixedReading = (line: string[], at: number) => {
  const contexts = fixesByCharacter.get(line[at]);
  if (!contexts) return undefined;
  for (let before = 0; before <= Math.min(CONTEXT_REACH, at); before += 1) {
    for (let after = before ? 0 : 1; after <= Math.min(CONTEXT_REACH, line.length - at - 1); after += 1) {
      const context = `${line.slice(at - before, at).join('')}_${line.slice(at + 1, at + after + 1).join('')}`;
      const reading = contexts.get(context);
      if (reading) return reading;
    }
  }
  return contexts.get('_');
};

/**
 * Preserve the displayed character while deriving pronunciation from its
 * simplified equivalent. Newlines stay as explicit rows for poetry, and every
 * Han character remains paired with exactly one pinyin syllable.
 */
export const getBiblePinyinLines = (text: string): BiblePinyinToken[][] =>
  text.split('\n').map((line) => {
    const originalCharacters = Array.from(line);
    const pronunciationData = pinyin(traditionalToSimplified(line), {
      toneType: 'symbol',
      // Ruby alignment is character-based. Keeping punctuation and whitespace
      // as separate records prevents an ideographic space from consuming the
      // following Han character's pronunciation (as in CUVS Genesis 1:1).
      nonZh: 'spaced',
      type: 'all',
    });

    // The line as the contexts see it: the simplified characters, with "|" for
    // each run of punctuation and for both ends.
    const contextLine = ['|'];
    const places = pronunciationData.map(({ origin, isZh }) => {
      if (isZh) return contextLine.push(origin) - 1;
      if (/\p{P}/u.test(origin) && contextLine[contextLine.length - 1] !== '|') contextLine.push('|');
      return -1;
    });
    if (contextLine[contextLine.length - 1] !== '|') contextLine.push('|');

    const tokens: BiblePinyinToken[] = [];
    let pendingPrefix = '';

    originalCharacters.forEach((character, index) => {
      const pronunciation = pronunciationData[index];
      if (!pronunciation?.isZh && OPENING_PUNCTUATION.test(character)) {
        pendingPrefix += character;
        return;
      }
      if (
        !pronunciation?.isZh &&
        PUNCTUATION.test(character) &&
        tokens.length > 0
      ) {
        const previous = tokens[tokens.length - 1];
        previous.suffix = `${previous.suffix || ''}${character}`;
        return;
      }

      tokens.push({
        text: character,
        pinyin: pronunciation?.isZh
          ? (fixedReading(contextLine, places[index]) ?? pronunciation.result)
          : undefined,
        ...(pendingPrefix ? { prefix: pendingPrefix } : {}),
      });
      pendingPrefix = '';
    });

    if (pendingPrefix) tokens.push({ text: pendingPrefix });
    return tokens;
  });
