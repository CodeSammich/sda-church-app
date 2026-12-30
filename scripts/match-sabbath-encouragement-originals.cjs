#!/usr/bin/env node
/**
 * Finds Ellen G. White's original English for each quotation in the Sabbath
 * Encouragement readings (#936), so the app's English column is her own
 * wording, not a translation back from the Chinese.
 *
 * The Chinese compilation quotes Chinese translations of her writings, and
 * cites them by book and page (often the Chinese edition's page), so a page
 * number alone can't find the English. This script searches her English
 * text instead:
 *
 * 1. It downloads the cited books, and the compilations and periodicals that
 *    reprint her manuscripts and articles, as the EPUBs the Ellen G. White
 *    Estate offers for download (media2.egwwritings.org), into --epubs.
 * 2. It splits them into sentences, with each one's book, paragraph and page,
 *    and embeds them with a local model through Ollama (nomic-embed-text).
 * 3. For each quotation, it embeds the machine English that
 *    build-sabbath-encouragement.cjs made (only as a search query; it's never
 *    shown), finds her sentences closest to each of its sentences in the
 *    cited book, and keeps the passage where they cluster.
 *
 * It writes scripts/data/sabbath-encouragement-originals.json: for each
 * quotation (keyed by its Chinese text), her English and its reference, or
 * the best candidates when no passage matched with confidence. Those go on
 * a list for a person to look up; the app never fills them in with a
 * machine translation without saying so.
 *
 *   node scripts/match-sabbath-encouragement-originals.cjs --epubs <dir>
 *
 * The machine English it searches with is
 * scripts/data/sabbath-encouragement-translations.json, which
 * build-sabbath-encouragement.cjs keeps. Run this, then that script again.
 */
const { execFileSync } = require('node:child_process');
const { existsSync, mkdirSync, readFileSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');
const { createContext, runInContext } = require('node:vm');

const root = join(__dirname, '..');
const argument = (name, fallback) => {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] : fallback;
};
const epubDir = argument('--epubs', null);
const translationsPath = argument('--translations', join(root, 'scripts/data/sabbath-encouragement-translations.json'));
const outputPath = join(root, 'scripts/data/sabbath-encouragement-originals.json');
if (require.main === module && !epubDir) {
  console.error('Usage: --epubs <dir for the EPUBs and their indexes> [--translations <file>]');
  process.exit(1);
}

// Her English titles, by the Estate's book codes.
const TITLES = {
  PP: 'Patriarchs and Prophets',
  DA: 'The Desire of Ages',
  GC: 'The Great Controversy',
  AA: 'The Acts of the Apostles',
  PK: 'Prophets and Kings',
  Ed: 'Education',
  COL: "Christ's Object Lessons",
  EW: 'Early Writings',
  TM: 'Testimonies to Ministers and Gospel Workers',
  CG: 'Child Guidance',
  RH: 'The Review and Herald',
  YI: "The Youth's Instructor",
  ST: 'The Signs of the Times',
};
for (let volume = 1; volume <= 9; volume += 1) TITLES[`${volume}T`] = `Testimonies for the Church, vol. ${volume}`;
for (let volume = 1; volume <= 3; volume += 1) {
  TITLES[`${volume}TT`] = `Testimony Treasures, vol. ${volume}`;
  TITLES[`${volume}SM`] = `Selected Messages, book ${volume}`;
}
for (let volume = 1; volume <= 7; volume += 1) TITLES[`${volume}BC`] = `The SDA Bible Commentary, vol. ${volume}`;
for (let volume = 1; volume <= 21; volume += 1) TITLES[`${volume}MR`] = `Manuscript Releases, vol. ${volume}`;

// Where she reprinted manuscripts and articles, searched when a quotation
// isn't in the book it cites, or cites a manuscript or periodical.
// The large periodicals come last, only for what the compilations don't have.
const WIDER = [
  [
    ...['1SM', '2SM', '3SM'],
    ...Array.from({ length: 21 }, (_, index) => `${index + 1}MR`),
    ...Array.from({ length: 7 }, (_, index) => `${index + 1}BC`),
  ],
  ['YI', 'RH'],
  ['ST'],
];

const NUMERALS = { 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 };
const chineseNumber = (numeral) => {
  const [tens, ones] = numeral.split('十');
  if (ones === undefined) return NUMERALS[numeral];
  return (tens ? NUMERALS[tens] : 1) * 10 + (ones ? NUMERALS[ones] : 0);
};

// The books the readings cite, by their Chinese titles.
const citedBooks = (title, volume) => {
  switch (title) {
    case '先祖与先知': return ['PP'];
    case '历代愿望': return ['DA'];
    case '善恶之争': return ['GC'];
    case '使徒行述': return ['AA'];
    case '先知与君王': return ['PK'];
    case '教育论': return ['Ed'];
    case '天路': return ['COL'];
    case '早期著作': return ['EW'];
    case '给传道人的证言': return ['TM'];
    case '儿童指导': return ['CG'];
    case '证言精选': return ['1TT', '2TT', '3TT'];
    case '证言': return volume ? [`${volume}T`] : Array.from({ length: 9 }, (_, index) => `${index + 1}T`);
    case '青年导报': return ['YI'];
    case '评论与通讯': return ['RH'];
    case '怀氏文稿': return [];
    default: return null;
  }
};

const CITATION = /──\s*(?:《([^》]+)》|(同上))\s*(?:卷([一二三四五六七八九十]+))?/;

// --- Her English, from the Estate's EPUBs ---------------------------------

const download = (code) => {
  mkdirSync(epubDir, { recursive: true });
  const path = join(epubDir, `en_${code}.epub`);
  if (!existsSync(path)) {
    execFileSync('curl', ['-sSfL', '-o', path, `https://media2.egwwritings.org/epub/en_${code}.epub`]);
  }
  return path;
};

/** Takes out tags until none is left, so no piece of one can join into another. */
const withoutTags = (html) => {
  let text = html;
  let previous;
  do {
    previous = text;
    text = text.replace(/<[^>]+>/g, '');
  } while (text !== previous);
  return text;
};

const decodeEntities = (text) =>
  text
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCodePoint(parseInt(code, 16)))
    .replace(/&nbsp;/g, ' ')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');

// Splits English into sentences, keeping closing quotation marks with them.
const sentences = (text) =>
  (text.match(/[^.!?]+(?:[.!?]+[”’"')\]]*|$)/g) || [])
    .map((sentence) => sentence.trim())
    .filter((sentence) => /[A-Za-z]{2}/.test(sentence));

/** A book's paragraphs, each with its page and the heading it falls under. */
const readBook = (code) => {
  const path = download(code);
  const opf = execFileSync('unzip', ['-p', path, 'OEBPS/content.opf'], { encoding: 'utf8' });
  const hrefs = Object.fromEntries(
    [...opf.matchAll(/<item [^>]*id="([^"]+)"[^>]*href="([^"]+)"/g)].map(([, id, href]) => [id, href]),
  );
  const spine = [...opf.matchAll(/<itemref idref="([^"]+)"/g)].map(([, id]) => hrefs[id]).filter((href) => /^content/.test(href || ''));
  const paragraphs = [];
  let page = null;
  let heading = '';
  // A periodical's issues are headed by their dates, such as June 11, 1874.
  let date = null;
  for (const href of spine) {
    const html = execFileSync('unzip', ['-p', path, `OEBPS/${href}`], { encoding: 'utf8', maxBuffer: 1 << 28 });
    for (const [, tag, body] of html.matchAll(/<(h[1-6]|p)\b[^>]*>([\s\S]*?)<\/\1>/g)) {
      const pages = [...body.matchAll(/<span[^>]*class="pagebreak"[^>]*>\[(\d+)\]<\/span>/g)];
      const startPage = page;
      const text = decodeEntities(
        withoutTags(body.replace(/<span[^>]*class="pagebreak"[^>]*>[^<]*<\/span>/g, ' ')),
      )
        .replace(/\s+/g, ' ')
        .trim();
      if (pages.length) page = Number(pages[pages.length - 1][1]);
      if (!text) continue;
      if (tag !== 'p') {
        if (/^[A-Z][a-z]+ \d{1,2}, \d{4}$/.test(text)) date = text;
        else heading = text;
        continue;
      }
      paragraphs.push({ page: startPage ?? page, endPage: page, heading, date, text });
    }
  }
  return paragraphs;
};

// --- Embeddings, through Ollama -------------------------------------------

const embed = async (texts, kind) => {
  const vectors = [];
  for (let start = 0; start < texts.length; start += 64) {
    const response = await fetch('http://localhost:11434/api/embed', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: 'nomic-embed-text',
        input: texts.slice(start, start + 64).map((text) => `${kind}: ${text}`),
      }),
    });
    if (!response.ok) throw new Error(`Ollama: ${response.status} ${await response.text()}`);
    const { embeddings } = await response.json();
    for (const vector of embeddings) {
      const array = Float32Array.from(vector);
      const length = Math.hypot(...array);
      vectors.push(array.map((value) => value / length));
    }
  }
  return vectors;
};

const indexes = new Map();
const INDEX_VERSION = 3;
/** A book's sentences and their embeddings, cached beside its EPUB. */
const loadIndex = async (code) => {
  if (indexes.has(code)) return indexes.get(code);
  const cachePath = join(epubDir, `${code}.index.json`);
  const vectorPath = join(epubDir, `${code}.index.f32`);
  let index;
  if (existsSync(cachePath) && existsSync(vectorPath)) {
    index = JSON.parse(readFileSync(cachePath, 'utf8'));
    if (index.version !== INDEX_VERSION) {
      // Same sentences, newer details (such as a periodical's dates): the
      // embeddings stay.
      index.paragraphs = readBook(code);
      index.version = INDEX_VERSION;
      writeFileSync(cachePath, JSON.stringify({ ...index, vectors: undefined }));
    }
    const buffer = readFileSync(vectorPath);
    const all = new Float32Array(buffer.buffer, buffer.byteOffset, buffer.byteLength / 4);
    index.vectors = index.sentences.map((_, i) => all.subarray(i * 768, (i + 1) * 768));
  } else {
    const paragraphs = readBook(code);
    const list = [];
    paragraphs.forEach((paragraph, paragraphIndex) =>
      sentences(paragraph.text).forEach((text, sentenceIndex) =>
        list.push({ paragraphIndex, sentenceIndex, text }),
      ),
    );
    process.stdout.write(`Embedding ${code}: ${list.length} sentences\n`);
    const vectors = await embed(list.map(({ text }) => text), 'search_document');
    index = { code, version: INDEX_VERSION, paragraphs, sentences: list };
    writeFileSync(cachePath, JSON.stringify(index));
    const all = new Float32Array(vectors.length * 768);
    vectors.forEach((vector, i) => all.set(vector, i * 768));
    writeFileSync(vectorPath, Buffer.from(all.buffer));
    index.vectors = vectors;
  }
  indexes.set(code, index);
  return index;
};

const dot = (left, right) => {
  let sum = 0;
  for (let i = 0; i < left.length; i += 1) sum += left[i] * right[i];
  return sum;
};

// --- Matching -------------------------------------------------------------

// A quotation is placed by its closest sentence of hers: this close in a
// book it cites, or closer still in one it doesn't. Around that place, the
// local model copies out her words (extractOriginal).
// Calibrated on Patriarchs and Prophets p. 47, where her sentences scored
// 0.91 to 0.93 and the next best 0.88.
const ANCHOR = 0.82;
const ANCHOR_ELSEWHERE = 0.86;

/** Each query sentence's best few sentences in these books. */
const search = async (codes, queryVectors) => {
  const candidates = queryVectors.map(() => []);
  for (const code of codes) {
    const index = await loadIndex(code);
    queryVectors.forEach((query, q) => {
      index.vectors.forEach((vector, s) => {
        const score = dot(query, vector);
        if (score < 0.75) return;
        candidates[q].push({ code, s, score, paragraphIndex: index.sentences[s].paragraphIndex });
      });
      candidates[q].sort((a, b) => b.score - a.score).splice(5);
    });
  }
  return candidates;
};

/** The places the quotation may come from, best first. */
const locate = async (codes, cited, queryVectors) => {
  const candidates = await search(codes, queryVectors);
  // A book the quotation cites wins a near tie with a reprint elsewhere.
  const weight = (candidate) => candidate.score + (cited.includes(candidate.code) ? 0.03 : 0);
  const anchors = [];
  for (const candidate of candidates.flat().sort((a, b) => weight(b) - weight(a))) {
    if (candidate.score < (cited.includes(candidate.code) ? ANCHOR : ANCHOR_ELSEWHERE)) continue;
    const near = anchors.some(
      (anchor) => anchor.code === candidate.code && Math.abs(anchor.paragraphIndex - candidate.paragraphIndex) <= 3,
    );
    if (!near) anchors.push(candidate);
    if (anchors.length === 3) break;
  }
  return { candidates, anchors };
};

// --- Her exact words ------------------------------------------------------

const normalize = (text) =>
  text
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[—–]/g, '-')
    .replace(/\s+/g, ' ')
    .trim();

const EXTRACT_PROMPT = [
  'You are given a Chinese translation of a passage by Ellen G. White, and English text from her writings.',
  'Copy, word for word, the English sentences that the Chinese translates, in the same order.',
  'Where the Chinese leaves out English sentences between two it translates (often marked ……), put … between them.',
  'Copy exactly as written: do not change, add, shorten or translate anything.',
  'If the English text does not contain what the Chinese translates, reply NONE.',
  'Reply with the copied English only.',
].join('\n');

// A reply that runs on is cut off, and a call that hangs is tried once more.
const askModel = async (chinese, english, attempt = 1) => {
  let response;
  try {
    response = await fetch('http://localhost:11434/api/chat', {
    signal: AbortSignal.timeout(240_000),
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: argument('--model', 'qwen3.5:9b'),
      stream: false,
      think: false,
      options: { temperature: 0, num_ctx: 8192, num_predict: 1200 },
      messages: [
        { role: 'system', content: EXTRACT_PROMPT },
        { role: 'user', content: `CHINESE:\n${chinese}\n\nENGLISH:\n${english}` },
      ],
    }),
    });
  } catch (error) {
    if (attempt > 1) return '';
    return askModel(chinese, english, attempt + 1);
  }
  if (!response.ok) throw new Error(`Ollama: ${response.status} ${await response.text()}`);
  const { message } = await response.json();
  return message.content.trim();
};

/**
 * Her words for a quotation, from the passage around where it was placed:
 * the local model copies out the sentences the Chinese translates, and they
 * count only if every piece is word for word in her text and, together,
 * they're about as long as the quotation and say the same thing.
 */
const extractOriginal = async (index, anchorParagraph, quotation, queryText) => {
  const first = Math.max(0, anchorParagraph - 2);
  const paragraphs = index.paragraphs.slice(first, anchorParagraph + 4);
  const chinese = quotation.chinese.replace(/──.*$/, '').trim();
  const reply = await askModel(chinese, paragraphs.map(({ text }) => text).join('\n\n'));
  if (!reply || /^NONE\b/.test(reply)) return null;
  const pieces = reply
    .split(/\s*(?:…|\.\.\.)\s*/)
    .map((piece) => piece.trim())
    .filter((piece) => /[A-Za-z]{3}/.test(piece));
  if (!pieces.length) return null;
  // Each piece must be her text, and the paragraph it's in gives its page.
  const found = [];
  for (const piece of pieces) {
    const at = paragraphs.findIndex(({ text }) => normalize(text).includes(normalize(piece)));
    if (at < 0) return null;
    found.push({ piece, paragraph: paragraphs[at] });
  }
  const text = pieces.join(' … ');
  const ratio = text.length / Math.max(1, queryText.length);
  if (ratio < 0.6 || ratio > 1.7) return null;
  const [mine, theirs] = await embed([text, queryText], 'search_query');
  if (dot(mine, theirs) < 0.85) return null;
  const periodical = ['RH', 'YI', 'ST'].includes(index.code);
  const firstPage = found[0].paragraph.page;
  const lastPage = found[found.length - 1].paragraph.endPage ?? firstPage;
  const where = periodical
    ? found[0].paragraph.date || found[0].paragraph.heading
    : !lastPage || firstPage === lastPage
      ? `p. ${firstPage}`
      : `pp. ${firstPage}–${lastPage}`;
  return {
    text,
    title: TITLES[index.code],
    where,
    reference: `${index.code} ${periodical ? where : firstPage}`,
  };
};

const describeCandidate = async ({ code, paragraphIndex, score }) => {
  const index = await loadIndex(code);
  const paragraph = index.paragraphs[paragraphIndex];
  const periodical = ['RH', 'YI', 'ST'].includes(code);
  return {
    reference: `${TITLES[code]}, ${periodical ? paragraph.date || paragraph.heading : `p. ${paragraph.page}`}`,
    score: Math.round(score * 100) / 100,
    text: paragraph.text.slice(0, 240),
  };
};

const loadAppsScript = (translate) => {
  const context = createContext({
    CacheService: { getScriptCache: () => ({ get: () => null, put: () => {} }) },
    LanguageApp: { translate },
    Logger: { log: () => {} },
  });
  runInContext(
    readFileSync(join(root, 'google-apps-script/SabbathEncouragement.gs'), 'utf8') +
      '\nthis.exported = { pages: SABBATH_ENCOURAGEMENT_PAGES, normalize: normalizeSabbathEncouragementText_, ' +
      'translateParagraph: translateSabbathEncouragementParagraph_ };',
    context,
  );
  return context.exported;
};

const main = async () => {
  const translations = JSON.parse(readFileSync(translationsPath, 'utf8'));

  // Each page's prose, as the Apps Script sends it to be translated.
  const pages = [];
  let current = null;
  const script = loadAppsScript((text) => {
    current.push(text);
    return text;
  });
  script.pages.forEach((page, pageIndex) => {
    const prose = [];
    script
      .normalize(page)
      .split('\n\n')
      .forEach((paragraph) => {
        current = [];
        script.translateParagraph(paragraph);
        current.forEach((text) => prose.push({ paragraph, text }));
      });
    pages.push({ page: pageIndex + 1, prose });
  });

  // Her quotations: the prose between Bible quotations that's in quotation
  // marks or cited, with the book its citation names (同上: the last one).
  const quotations = [];
  let lastBooks = null;
  for (const { page, prose } of pages) {
    const pieces = prose.flatMap(({ text }) =>
      text.split(/SABBATH_BSB_TOKEN_\d+/).map((chinese, piece) => ({ withTokens: text, piece, chinese: chinese.trim() })),
    );
    pieces.forEach((item, i) => {
      if (!item.chinese || /^[一二三四五六七八九十]+、/.test(item.chinese)) return;
      const citation = item.chinese.match(CITATION);
      let books = null;
      if (citation) {
        books = citation[2] ? lastBooks : citedBooks(citation[1], citation[3] ? chineseNumber(citation[3]) : null);
        lastBooks = books;
      } else {
        // A quotation that runs on into the next paragraph is cited there.
        const next = pieces.slice(i + 1).find(({ chinese }) => CITATION.test(chinese));
        const nextCitation = next && next.chinese.match(CITATION);
        books = nextCitation
          ? nextCitation[2]
            ? lastBooks
            : citedBooks(nextCitation[1], nextCitation[3] ? chineseNumber(nextCitation[3]) : null)
          : null;
      }
      const isHers = Boolean(citation) || /[“”「」]/.test(item.chinese);
      if (!isHers) return;
      const english = translations[item.withTokens];
      if (!english) throw new Error(`No machine English for: ${item.withTokens}`);
      const englishPiece = (english.split(/SABBATH_BSB_TOKEN_\d+/)[item.piece] || '')
        // Without its citation, such as — *Patriarchs and Prophets*, p. 275.
        .replace(/\s*[—–]+\s*(?:\*|Ibid)[^]*$/, '')
        .trim();
      quotations.push({ page, chinese: item.chinese, books: books || [], query: englishPiece, cited: citation ? citation[0] : null });
    });
  }
  console.log(`${quotations.length} quotations`);

  // The books the compilation cites, for a quotation with no citation.
  const MAIN = ['PP', 'DA', 'GC', 'AA', 'PK', 'Ed', 'COL', 'EW', 'TM', 'CG', '1TT', '2TT', '3TT'].concat(
    Array.from({ length: 9 }, (_, index) => `${index + 1}T`),
  );
  // Each quotation's result is kept as it's found, so a run that stops
  // picks up where it left off.
  const progressPath = join(epubDir, 'progress.json');
  const progress = existsSync(progressPath) ? JSON.parse(readFileSync(progressPath, 'utf8')) : {};
  const results = {};
  const unmatched = [];
  for (const [n, quotation] of quotations.entries()) {
    const done = progress[quotation.chinese];
    if (done) {
      if (done.matched) results[quotation.chinese] = done.matched;
      else unmatched.push(done.unmatched);
      continue;
    }
    const querySentences = sentences(quotation.query);
    if (!querySentences.length) continue;
    const queryVectors = await embed(querySentences, 'search_query');
    let original = null;
    let candidates = [];
    const tried = new Set();
    for (const codes of [quotation.books.length ? quotation.books : MAIN, ...WIDER]) {
      const located = await locate([...new Set([...quotation.books, ...codes])], quotation.books, queryVectors);
      if (!candidates.length) candidates = located.candidates;
      for (const anchor of located.anchors) {
        const key = `${anchor.code}:${anchor.paragraphIndex}`;
        if (tried.has(key)) continue;
        tried.add(key);
        original = await extractOriginal(await loadIndex(anchor.code), anchor.paragraphIndex, quotation, quotation.query);
        if (original) break;
      }
      if (original) break;
    }
    process.stdout.write(`\r${n + 1}/${quotations.length}`);
    if (original) {
      results[quotation.chinese] = { page: quotation.page, ...original };
      progress[quotation.chinese] = { matched: results[quotation.chinese] };
    } else {
      const best = candidates.flat().sort((a, b) => b.score - a.score).slice(0, 3);
      unmatched.push({
        page: quotation.page,
        chinese: quotation.chinese,
        cited: quotation.cited,
        candidates: await Promise.all(best.map(describeCandidate)),
      });
      progress[quotation.chinese] = { unmatched: unmatched[unmatched.length - 1] };
    }
    writeFileSync(progressPath, JSON.stringify(progress));
  }
  process.stdout.write('\n');
  mkdirSync(join(root, 'scripts/data'), { recursive: true });
  writeFileSync(outputPath, `${JSON.stringify({ matched: results, unmatched }, null, 1)}\n`);
  console.log(`Matched ${Object.keys(results).length}; ${unmatched.length} left for a person to look up`);
};

if (require.main === module) {
  main().catch((error) => {
    console.error(error);
    process.exit(1);
  });
}

module.exports = { citedBooks, chineseNumber, CITATION, embed, extractOriginal, loadIndex, locate, sentences };
