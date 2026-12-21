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
 *   node scripts/match-sabbath-encouragement-originals.cjs --epubs <dir> --translations <cache.json>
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
const translationsPath = argument('--translations', null);
const outputPath = join(root, 'scripts/data/sabbath-encouragement-originals.json');
if (require.main === module && (!epubDir || !translationsPath)) {
  console.error('Usage: --epubs <dir> --translations <cache.json from build-sabbath-encouragement.cjs>');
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
  for (const href of spine) {
    const html = execFileSync('unzip', ['-p', path, `OEBPS/${href}`], { encoding: 'utf8', maxBuffer: 1 << 28 });
    for (const [, tag, body] of html.matchAll(/<(h[1-6]|p)\b[^>]*>([\s\S]*?)<\/\1>/g)) {
      const pages = [...body.matchAll(/title="(\d+)"[^>]*class="pagebreak"|class="pagebreak"[^>]*title="(\d+)"/g)];
      const startPage = page;
      const text = decodeEntities(
        body.replace(/<span[^>]*class="pagebreak"[^>]*>[^<]*<\/span>/g, ' ').replace(/<[^>]+>/g, ''),
      )
        .replace(/\s+/g, ' ')
        .trim();
      if (pages.length) page = Number(pages[pages.length - 1][1] || pages[pages.length - 1][2]);
      if (!text) continue;
      if (tag !== 'p') {
        heading = text;
        continue;
      }
      paragraphs.push({ page: startPage ?? page, endPage: page, heading, text });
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
/** A book's sentences and their embeddings, cached beside its EPUB. */
const loadIndex = async (code) => {
  if (indexes.has(code)) return indexes.get(code);
  const cachePath = join(epubDir, `${code}.index.json`);
  const vectorPath = join(epubDir, `${code}.index.f32`);
  let index;
  if (existsSync(cachePath) && existsSync(vectorPath)) {
    index = JSON.parse(readFileSync(cachePath, 'utf8'));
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
    index = { code, paragraphs, sentences: list };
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

// A sentence counts as hers when it's this close; a passage, when most of
// the quotation's sentences find one near each other.
const SENTENCE_MATCH = 0.86;
const PASSAGE_SHARE = 0.75;
const WINDOW = 12; // paragraphs

const matchIn = async (codes, queryVectors) => {
  // Every query sentence's best few sentences across these books.
  const candidates = queryVectors.map(() => []);
  for (const code of codes) {
    const index = await loadIndex(code);
    queryVectors.forEach((query, q) => {
      index.vectors.forEach((vector, s) => {
        const score = dot(query, vector);
        if (score < 0.7) return;
        candidates[q].push({ code, s, score, paragraphIndex: index.sentences[s].paragraphIndex });
      });
      candidates[q].sort((a, b) => b.score - a.score).splice(8);
    });
  }
  // The place most of the best matches point to.
  const votes = new Map();
  candidates.forEach((list) => {
    const best = list[0];
    if (best && best.score >= SENTENCE_MATCH) {
      const key = `${best.code}:${Math.floor(best.paragraphIndex / WINDOW)}`;
      votes.set(key, (votes.get(key) || 0) + 1);
    }
  });
  const [place] = [...votes.entries()].sort((a, b) => b[1] - a[1])[0] || [];
  if (!place) return { candidates, chosen: [] };
  const [code, bucket] = place.split(':');
  const centre = Number(bucket) * WINDOW;
  const chosen = candidates.map(
    (list) =>
      list.find(
        (candidate) =>
          candidate.code === code &&
          candidate.score >= SENTENCE_MATCH &&
          Math.abs(candidate.paragraphIndex - centre) <= WINDOW * 2,
      ) || null,
  );
  return { candidates, chosen, code };
};

/** Her sentences in her order, with … where the compiler left some out. */
const composeOriginal = (index, picks) => {
  const ordered = [...new Set(picks.map(({ s }) => s))].sort((a, b) => a - b);
  // One sentence between two that matched is very likely merged into a
  // neighbour by the translation, so it's kept.
  const filled = [];
  ordered.forEach((s, i) => {
    if (i > 0 && s - ordered[i - 1] === 2) filled.push(s - 1);
    filled.push(s);
  });
  let text = '';
  filled.forEach((s, i) => {
    const sentence = index.sentences[s].text;
    if (i === 0) text = sentence;
    else text += filled[i] - filled[i - 1] === 1 ? ` ${sentence}` : ` … ${sentence}`;
  });
  const first = index.paragraphs[index.sentences[filled[0]].paragraphIndex];
  const last = index.paragraphs[index.sentences[filled[filled.length - 1]].paragraphIndex];
  const periodical = ['RH', 'YI', 'ST'].includes(index.code);
  const where = periodical
    ? first.heading
    : first.page === last.endPage || !last.endPage
      ? `p. ${first.page}`
      : `pp. ${first.page}–${last.endPage}`;
  return {
    text,
    title: TITLES[index.code],
    where,
    reference: `${index.code} ${first.page ?? where}`,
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

  const results = {};
  const unmatched = [];
  for (const [n, quotation] of quotations.entries()) {
    const querySentences = sentences(quotation.query);
    if (!querySentences.length) continue;
    const queryVectors = await embed(querySentences, 'search_query');
    let match = quotation.books.length ? await matchIn(quotation.books, queryVectors) : { chosen: [] };
    const share = (m) => m.chosen.filter(Boolean).length / querySentences.length;
    for (const tier of WIDER) {
      if (share(match) >= PASSAGE_SHARE) break;
      const wider = await matchIn([...new Set([...quotation.books, ...tier])], queryVectors);
      if (share(wider) > share(match)) match = wider;
    }
    process.stdout.write(`\r${n + 1}/${quotations.length}`);
    if (share(match) >= PASSAGE_SHARE) {
      const index = await loadIndex(match.code);
      results[quotation.chinese] = {
        page: quotation.page,
        ...composeOriginal(index, match.chosen.filter(Boolean)),
        share: Math.round(share(match) * 100) / 100,
      };
    } else {
      const best = match.candidates
        .flat()
        .sort((a, b) => b.score - a.score)
        .slice(0, 3);
      const candidates = [];
      for (const candidate of best) {
        const index = await loadIndex(candidate.code);
        const paragraph = index.paragraphs[candidate.paragraphIndex];
        candidates.push({
          reference: `${TITLES[candidate.code]}, p. ${paragraph.page}`,
          score: Math.round(candidate.score * 100) / 100,
          text: paragraph.text.slice(0, 240),
        });
      }
      unmatched.push({ page: quotation.page, chinese: quotation.chinese, cited: quotation.cited, candidates });
    }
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

module.exports = { embed, loadIndex, matchIn, sentences };
