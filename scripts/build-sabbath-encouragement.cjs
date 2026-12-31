#!/usr/bin/env node
/**
 * Builds features/sabbath-encouragement/pages.json, the app's copy of the 52
 * Sabbath Encouragement readings (#936), from the Brooklyn bulletin's own
 * source, google-apps-script/SabbathEncouragement.gs:
 *
 * - the Simplified Chinese text, as the Apps Script normalizes it;
 * - the Traditional Chinese text, as the printed bulletin converts it;
 * - English: Ellen G. White's quotations in her original wording, found by
 *   scripts/match-sabbath-encouragement-originals.cjs; each Bible quotation
 *   the Apps Script recognizes as the exact BSB text (here from the app's
 *   bundled BSB), as the printed bulletin does; and the compiler's headings
 *   machine translated.
 *
 * The prose is machine translated once with a local model through Ollama
 * (no account, no cost): the headings use it, and the matching script uses
 * the rest only as a search query. A quotation whose original wasn't found
 * yet keeps its machine translation, which the app marks as one.
 *
 *   node scripts/build-sabbath-encouragement.cjs [--model qwen3.5:9b]
 *
 * scripts/data/sabbath-encouragement-translations.json keeps each translated
 * piece of prose, so a rerun after a change to the Chinese only translates
 * what changed (--cache names another file).
 * test/sabbath-encouragement.test.ts checks the Chinese still matches the
 * Apps Script, so a change there fails until this script runs again.
 */
const { readFileSync, writeFileSync, existsSync } = require('node:fs');
const { join } = require('node:path');
const { createContext, runInContext } = require('node:vm');

const root = join(__dirname, '..');
const outputPath = join(root, 'features/sabbath-encouragement/pages.json');
const originalsPath = join(root, 'scripts/data/sabbath-encouragement-originals.json');
// Quotations a person looked up by hand, by their Chinese: { "“…”──《…》…": {
// "text": her words, "title": "Patriarchs and Prophets", "where": "p. 47",
// "reference": "PP 47" } }. They win over the matches.
const lookedUpPath = join(root, 'scripts/data/sabbath-encouragement-looked-up.json');
const lookupListPath = join(root, 'docs/operations/sabbath-encouragement-lookup.md');
// What a person found out about one still on the list, by its Chinese.
const lookupNotesPath = join(root, 'scripts/data/sabbath-encouragement-lookup-notes.json');

const argument = (name, fallback) => {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] : fallback;
};
const model = argument('--model', 'qwen3.5:9b');
const cachePath = argument('--cache', join(root, 'scripts/data/sabbath-encouragement-translations.json'));

// One BSB verse's text from the bundled HelloAO chapter, without footnote
// markers, its pieces joined as the printed bulletin joins them.
const verseText = (content) =>
  content
    .map((piece) => {
      if (typeof piece === 'string') return piece;
      if (piece && typeof piece.text === 'string') return piece.text;
      return piece && piece.lineBreak ? ' ' : '';
    })
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();

const bsbChapter = (reference) => {
  const book = JSON.parse(
    readFileSync(join(root, 'assets/bible/bsb', `${reference.bookId.toLowerCase()}.biblejson`), 'utf8'),
  );
  const chapter = book.chapters.find((item) => item && item.chapter && item.chapter.number === reference.chapter);
  if (!chapter) throw new Error(`BSB has no ${reference.bookId} ${reference.chapter}`);
  const verses = {};
  chapter.chapter.content
    .filter((item) => item.type === 'verse')
    .forEach((item) => {
      verses[String(item.number)] = verseText(item.content);
    });
  return verses;
};

const loadAppsScript = (translate) => {
  const context = createContext({
    CacheService: { getScriptCache: () => ({ get: () => null, put: () => {} }) },
    LanguageApp: { translate },
    Logger: { log: (message) => console.warn(message) },
    // The printed bulletin fetches BSB chapters from HelloAO; the app has
    // the same text bundled.
    fetchPhysicalBibleChapter_: (_translation, reference) => bsbChapter(reference),
    selectPhysicalBibleVerses_: (chapter, passage) =>
      Object.keys(chapter)
        .map(Number)
        .filter((number) => number >= passage.verseStart && number <= passage.verseEnd)
        .sort((left, right) => left - right)
        .map((number) => chapter[String(number)]),
  });
  runInContext(
    readFileSync(join(root, 'google-apps-script/SabbathEncouragement.gs'), 'utf8') +
      '\nthis.exported = { pages: SABBATH_ENCOURAGEMENT_PAGES, normalize: normalizeSabbathEncouragementText_, ' +
      'toTraditional: toPrintedTraditionalChinese_, translateParagraph: translateSabbathEncouragementParagraph_ };',
    context,
  );
  return context.exported;
};

// The Ellen G. White books the readings cite, as their English editions are
// titled (docs/operations/sabbath-encouragement-copyright.md).
const BOOKS = [
  ['先祖与先知', 'Patriarchs and Prophets'],
  ['历代愿望', 'The Desire of Ages'],
  ['善恶之争', 'The Great Controversy'],
  ['使徒行述', 'The Acts of the Apostles'],
  ['先知与君王', 'Prophets and Kings'],
  ['教育论', 'Education'],
  ['天路', "Christ's Object Lessons"],
  ['早期著作', 'Early Writings'],
  ['给传道人的证言', 'Testimonies to Ministers and Gospel Workers'],
  ['证言精选', 'Testimony Treasures'],
  ['证言', 'Testimonies for the Church'],
  ['儿童指导', 'Child Guidance'],
  ['青年导报', "The Youth's Instructor"],
  ['评论与通讯', 'The Review and Herald'],
  ['怀氏文稿', 'Manuscript'],
];
const GLOSSARY = [
  ...BOOKS,
  ['同上', 'Ibid.'],
  ['安息日', 'Sabbath'],
  ['上帝', 'God'],
  ['耶和华', 'the LORD'],
];

const SYSTEM_PROMPT = [
  'Translate the Simplified Chinese text the user sends into clear, natural English.',
  'It is from a Seventh-day Adventist devotional reading. Translate faithfully and completely.',
  'Never add anything that is not in the text: no citations, page numbers, notes, quotation marks or tokens of your own.',
  'Titles in 《》 are Ellen G. White books: write the English title in italics with asterisks.',
  'Use these terms: ' + GLOSSARY.map(([chinese, english]) => `${chinese} = ${english}`).join('; ') + '.',
  'Reply with the English translation only.',
].join('\n');

// Worked examples, sent as earlier turns, so they show the form without
// being part of the text to translate.
const EXAMPLES = [
  ['安息日是圣日', 'The Sabbath is a holy day'],
  [
    '“我们务必格外小心地谨守安息日。”──《先祖与先知》第 275 页',
    '“We must be especially careful to keep the Sabbath.” — *Patriarchs and Prophets*, p. 275',
  ],
  [
    '“要常常喜乐。”──《证言》卷九第 12 页',
    '“Rejoice always.” — *Testimonies for the Church*, vol. 9, p. 12',
  ],
];

const CHINESE_NUMERALS = { 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 };
// 二十一 is 21: tens before 十, ones after it.
const chineseNumber = (numeral) => {
  const [tens, ones] = numeral.split('十');
  if (ones === undefined) return CHINESE_NUMERALS[numeral];
  return (tens ? CHINESE_NUMERALS[tens] : 1) * 10 + (ones ? CHINESE_NUMERALS[ones] : 0);
};

// What a translation must keep from its source, so a model that adds a
// citation or drops a Bible quotation is caught.
const tokensOf = (text) => (text.match(/SABBATH_BSB_TOKEN_\d+/g) || []).sort().join(',');
const problemWith = (source, english) => {
  if (!english) return 'empty';
  const chineseCount = (source.match(/[\u3400-\u9fff]/g) || []).length;
  if (english.length > chineseCount * 6 + 40) return 'too long';
  if (/[\u3400-\u9fff]/.test(english)) return 'Chinese left in';
  if (tokensOf(source) !== tokensOf(english)) return 'tokens changed';
  // A title is in 《》, or sometimes bare, as in ──先祖与先知第 17 页.
  const citesABook = source.includes('《') || BOOKS.some(([chinese]) => source.includes(chinese));
  if (!citesABook && english.includes('*')) return 'added a book title';
  const pageNumbers = (text) => (text.match(/\d+/g) || []).filter((number) => !/^0$/.test(number)).sort().join(',');
  // 《证言》卷六 is vol. 6.
  const sourceNumbers = source
    .replace(/SABBATH_BSB_TOKEN_\d+/g, '')
    .replace(/卷([一二三四五六七八九十]+)/g, (_match, numeral) => ` ${chineseNumber(numeral)} `);
  if (pageNumbers(sourceNumbers) !== pageNumbers(english.replace(/SABBATH_BSB_TOKEN_\d+/g, '')))
    return 'numbers changed';
  return null;
};

const askOllama = async (text, temperature) => {
  const response = await fetch('http://localhost:11434/api/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model,
      stream: false,
      think: false,
      options: { temperature, num_ctx: 4096 },
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        ...EXAMPLES.flatMap(([chinese, english]) => [
          { role: 'user', content: chinese },
          { role: 'assistant', content: english },
        ]),
        { role: 'user', content: text },
      ],
    }),
  });
  if (!response.ok) throw new Error(`Ollama: ${response.status} ${await response.text()}`);
  const { message } = await response.json();
  return message.content.trim();
};

const translateWithOllama = async (text) => {
  // The model only ever sees Chinese: the Bible quotations' tokens stay out,
  // and the pieces between them are translated one by one.
  if (/SABBATH_BSB_TOKEN_\d+/.test(text)) {
    const pieces = text.split(/(SABBATH_BSB_TOKEN_\d+)/);
    const translated = [];
    for (const piece of pieces) {
      translated.push(/[\u3400-\u9fff]/.test(piece) ? await translateWithOllama(piece.trim()) : piece.trim());
    }
    return translated.filter(Boolean).join(' ');
  }
  // A heading, such as 二十一、当谨守安息日的边缘: its number is written by
  // hand, so every heading reads "21. …".
  const heading = text.trim().match(/^([一二三四五六七八九十]+)、\s*(.+)$/);
  if (heading) {
    const title = await translateWithOllama(heading[2]);
    return `${chineseNumber(heading[1])}. ${title.replace(/^[\d.\s]+/, '')}`;
  }
  // Chinese and English counts differ (第 16,17 页 is pp. 16–17), so a
  // translation that fails only the numbers check is kept, and listed.
  let numbersOnly = null;
  for (const temperature of [0, 0.3, 0.6]) {
    // “Ibid.” isn't a title, so it stays upright.
    const english = (await askOllama(text, temperature)).replace(/\*(Ibid\.?)\*/gi, '$1');
    const problem = problemWith(text, english);
    if (!problem) return english;
    console.warn(`\n${problem} (temperature ${temperature}): ${text.slice(0, 60)}`);
    if (problem === 'numbers changed' && !numbersOnly) numbersOnly = english;
  }
  if (numbersOnly) return numbersOnly;
  throw new Error(`No acceptable translation for: ${text}`);
};

/**
 * The matches as the app uses them. Her text loses the EPUBs' footnote
 * numbers (heaven.8) and the references a compilation adds inside it
 * (—Letter 22, 1897, pp. 3, 4.). A match from another book than the one the
 * quotation cites goes back on the list, with that match as a candidate: it
 * may be a reprint, or a passage that only looks alike, and a person tells.
 */
const checkOriginals = (found, lookedUp) => {
  const { CITATION, chineseNumber, citedBooks } = require('./match-sabbath-encouragement-originals.cjs');
  const matched = {};
  const hers = Object.fromEntries(Object.entries(lookedUp).filter(([, entry]) => !entry.bible));
  // Looked up, or part of a whole paragraph of hers that was.
  const covered = (chinese) =>
    Boolean(lookedUp[chinese]) || Object.keys(hers).some((key) => key !== chinese && key.includes(chinese));
  const unmatched = found.unmatched.filter(({ chinese }) => !covered(chinese));
  for (const [chinese, original] of Object.entries(found.matched)) {
    if (lookedUp[chinese]) continue;
    const citation = chinese.match(CITATION);
    const cited = citation && !citation[2] ? citedBooks(citation[1], citation[3] ? chineseNumber(citation[3]) : null) || [] : [];
    const code = original.reference.split(' ')[0];
    if (cited.length && !cited.includes(code)) {
      unmatched.push({
        page: original.page,
        chinese,
        cited: citation[0],
        candidates: [{ reference: `${original.title}, ${original.where}`, text: original.text.slice(0, 240) }],
      });
      continue;
    }
    matched[chinese] = {
      ...original,
      text: original.text
        .replace(/([.!?;:,”’"])\d{1,3}(?=\s|$)/g, '$1')
        .replace(/\s*—\s*(?:Letter|Manuscript)\s+\d+[a-z]?,\s*\d{4}(?:,\s*pp?\.\s*[\d,\s–-]+)?\.?(?:\s*\([^)]*\)\.?)?/g, '')
        .trim(),
    };
  }
  unmatched.sort((a, b) => a.page - b.page);
  return { matched: { ...matched, ...hers }, unmatched };
};

// A Bible verse the matcher took for hers, looked up as { "bible": "来 4:4" }:
// given to the Apps Script as 「verse」(reference), so it prints the BSB text,
// as for the readings' other Bible quotations. The Chinese shown is unchanged.
const asBibleQuotations = (lookedUp) => (paragraph) =>
  Object.entries(lookedUp)
    .filter(([, entry]) => entry.bible)
    .reduce((text, [chinese, { bible }]) => {
      const verse = chinese
        .replace(/^[“「]/, '')
        .replace(/\s*[（(][^（）()]*[）)]\s*$/, '')
        .replace(/[」”]$/, '');
      return text.split(chinese).join(`「${verse}」(${bible})`);
    }, paragraph);

// Nothing to translate when the Apps Script leaves only BSB tokens.
const onlyBibleTokens = (text) => !text.replace(/SABBATH_BSB_TOKEN_\d+/g, '').trim();

/** The quotations still to look up, for a person, as Markdown. */
const describeLookupList = (unmatched, notes = {}) =>
  [
    '# Sabbath Encouragement: quotations to look up',
    '',
    unmatched.length
      ? `These ${unmatched.length} Ellen G. White quotations in the Sabbath Encouragement readings (#936) weren't matched to her original English with confidence. Until they are, the app shows each one's machine translation and says it's one. This file is written by \`scripts/build-sabbath-encouragement.cjs\`; don't edit it.`
      : "None left: every Ellen G. White quotation in the Sabbath Encouragement readings (#936) shows her original English. If a new reading adds one that isn't matched, it's listed here. This file is written by `scripts/build-sabbath-encouragement.cjs`; don't edit it.",
    '',
    'To add one, find her words in EGW Writings (the candidates below are the closest passages found), then add them to `scripts/data/sabbath-encouragement-looked-up.json`, keyed by the Chinese exactly as shown here, as `{ "text": "her words", "title": "Patriarchs and Prophets", "where": "p. 47", "reference": "PP 47.3" }`, with the page and paragraph EGW Writings gives, and run `node scripts/build-sabbath-encouragement.cjs`. Where the Chinese leaves out sentences (……), put … between hers.',
    '',
    ...unmatched.flatMap(({ page, chinese, cited, candidates }) => [
      `## Reading ${page}`,
      '',
      '```text',
      chinese,
      '```',
      '',
      `Cited: ${cited ? cited.replace(/^──\s*/, '') : 'no citation of its own'}`,
      '',
      ...(notes[chinese] ? [`Note: ${notes[chinese]}`, ''] : []),
      ...(candidates.length
        ? candidates.map(({ reference, score, text }) => `- ${reference}${score ? ` (${score})` : ''}: “${text}…”`)
        : ['- No close passage found.']),
      '',
    ]),
  ].join('\n');

// The title of each reading, such as 二十一、当谨守安息日的边缘. The first
// page also opens with the book's own title, 安息日勉言, which the app's
// screen already shows.
const isHeading = (paragraph) => /^[一二三四五六七八九十]+、/.test(paragraph);
const BOOK_TITLE = '安息日勉言';

const main = async () => {
  const cache = cachePath && existsSync(cachePath) ? JSON.parse(readFileSync(cachePath, 'utf8')) : {};

  const lookedUp = existsSync(lookedUpPath) ? JSON.parse(readFileSync(lookedUpPath, 'utf8')) : {};
  const forTranslation = asBibleQuotations(lookedUp);
  // A whole paragraph of hers looked up by hand is shown as it is: her
  // quotations that end in a Bible reference would otherwise print only the
  // BSB verse.
  const wholeParagraph = (paragraph) => (lookedUp[paragraph] && !lookedUp[paragraph].bible ? lookedUp[paragraph] : null);

  // First pass: find the prose the Apps Script would send to LanguageApp.
  const prose = new Set();
  const collect = loadAppsScript((text) => {
    if (!onlyBibleTokens(text)) prose.add(text);
    return text;
  });
  const pages = Array.from(collect.pages, (page) =>
    collect.normalize(page).split('\n\n').filter((paragraph) => paragraph !== BOOK_TITLE),
  );
  pages
    .flat()
    .filter((paragraph) => !wholeParagraph(paragraph))
    .forEach((paragraph) => collect.translateParagraph(forTranslation(paragraph)));

  const missing = [...prose].filter((text) => !cache[text]);
  console.log(`${prose.size} pieces of prose, ${missing.length} to translate with ${model}`);
  for (const [index, text] of missing.entries()) {
    cache[text] = await translateWithOllama(text);
    if (cachePath) writeFileSync(cachePath, JSON.stringify(cache, null, 2));
    process.stdout.write(`\r${index + 1}/${missing.length}`);
  }
  if (missing.length) process.stdout.write('\n');

  // Her original English for each quotation, from
  // match-sabbath-encouragement-originals.cjs, by the quotation's Chinese.
  const found = existsSync(originalsPath)
    ? JSON.parse(readFileSync(originalsPath, 'utf8'))
    : { matched: {}, unmatched: [] };
  const originals = checkOriginals(found, lookedUp);
  const unmatched = new Set(originals.unmatched.map(({ chinese }) => chinese));

  // Second pass: the English. Her quotations are her own words, with her
  // English page; the rest (the compiler's headings) is the translation.
  // The Bible quotations' tokens become BSB text, as on the printed page.
  let sources = [];
  // Ellen G. White's quotations open with “ and the Bible's with 「. One of hers
  // that ends in a Bible reference would otherwise print only that verse.
  const isHers = (paragraph) => /──\s*(?:《|同上)/.test(paragraph) || /^“/.test(forTranslation(paragraph));
  const script = loadAppsScript((text) => {
    // Kept apart, as the translation would keep them.
    if (onlyBibleTokens(text)) return text.replace(/(SABBATH_BSB_TOKEN_\d+)\s*(?=SABBATH_BSB_TOKEN_)/g, '$1 ').trim();
    if (!cache[text]) throw new Error(`No translation for: ${text}`);
    const chinesePieces = text.split(/SABBATH_BSB_TOKEN_\d+/).map((piece) => piece.trim());
    const tokens = text.match(/SABBATH_BSB_TOKEN_\d+/g) || [];
    const englishPieces = cache[text].split(/SABBATH_BSB_TOKEN_\d+/).map((piece) => piece.trim());
    return englishPieces
      .map((english, index) => {
        const original = originals.matched[chinesePieces[index]];
        if (original) sources.push({ found: true, reference: original.reference });
        else if (unmatched.has(chinesePieces[index])) sources.push({ found: false });
        const piece = original ? `${original.text} — *${original.title}*, ${original.where}` : english;
        return [piece, tokens[index]].filter(Boolean).join(' ');
      })
      .join(' ');
  });
  const output = pages.map((paragraphs, index) => ({
    page: index + 1,
    paragraphs: paragraphs.map((simplified) => {
      sources = [];
      const whole = wholeParagraph(simplified);
      if (whole) sources.push({ found: true, reference: whole.reference });
      const english = whole
        ? `${whole.text} — *${whole.title}*, ${whole.where}`
        : script.translateParagraph(forTranslation(simplified)).trim();
      const references = sources.filter(({ found }) => found).map(({ reference }) => reference);
      return {
        ...(isHeading(simplified) ? { heading: true } : {}),
        simplified,
        traditional: script.toTraditional(simplified),
        english,
        // Her words in her English, or still to be looked up, shown as a
        // machine translation and marked as one.
        // A quotation of hers with a Bible reference inside it prints only
        // the BSB verse, as the printed bulletin does, so it's looked up too.
        ...(sources.some(({ found }) => !found) || (!sources.length && isHers(simplified))
          ? { englishSource: 'pending' }
          : references.length
            ? { englishSource: 'original', references }
            : {}),
      };
    }),
  }));
  output.forEach(({ page, paragraphs }) => {
    if (!paragraphs[0] || !paragraphs[0].heading) throw new Error(`Page ${page} doesn't open with its title`);
  });
  const listed = new Set(originals.unmatched.map(({ chinese }) => chinese));
  const alsoPending = output.flatMap(({ page, paragraphs }) =>
    paragraphs
      .filter(({ englishSource, simplified }) => englishSource === 'pending' && ![...listed].some((chinese) => simplified.includes(chinese)))
      .map(({ simplified }) => ({ page, chinese: simplified, cited: (simplified.match(/──.*$/) || [null])[0], candidates: [] })),
  );
  const notes = existsSync(lookupNotesPath) ? JSON.parse(readFileSync(lookupNotesPath, 'utf8')) : {};
  writeFileSync(
    lookupListPath,
    describeLookupList([...originals.unmatched, ...alsoPending].sort((a, b) => a.page - b.page), notes),
  );
  writeFileSync(outputPath, `${JSON.stringify(output, null, 1)}\n`);
  console.log(`Wrote ${output.length} readings to ${outputPath}`);
};

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
