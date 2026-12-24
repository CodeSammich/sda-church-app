#!/usr/bin/env node
/**
 * Builds public/library/sabbath_encouragement_english.pdf, the English of the
 * 52 Sabbath Encouragement readings (#936), from the text the app shows
 * (features/sabbath-encouragement/pages.json). The reading page links it
 * beside the original Chinese PDF. After the cover, each reading starts its
 * own page, numbered as in the Chinese PDF.
 *
 *   node scripts/build-sabbath-encouragement-pdf.cjs --chrome <Chrome or Chromium>
 *
 * Run it after scripts/build-sabbath-encouragement.cjs changes the English.
 * It records what it built from in scripts/data/sabbath-encouragement-pdf.json,
 * and test/sabbath-encouragement.test.ts fails when the PDF is out of date.
 */
const { execFileSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const { mkdtempSync, readFileSync, rmSync, writeFileSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { pathToFileURL } = require('node:url');

const root = join(__dirname, '..');
const pdfPath = join(root, 'public/library/sabbath_encouragement_english.pdf');
const recordPath = join(root, 'scripts/data/sabbath-encouragement-pdf.json');

const sha256 = (content) => createHash('sha256').update(content).digest('hex');
/** What the PDF is built from: each paragraph's English and its references. */
const englishHash = (pages) =>
  sha256(JSON.stringify(pages.map(({ paragraphs }) => paragraphs.map(({ english, references }) => [english, references || []]))));

const escapeHtml = (text) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
// Titles are in *asterisks*, as on the reading page.
const toHtml = (text) => escapeHtml(text).replace(/\*([^*]+)\*/g, '<i>$1</i>');
const count = (text, mark) => text.split(mark).length - 1;

// An indented verse doesn't need the quotation marks around it, only its own.
const withoutOuterQuotes = (verse) => {
  let text = verse.trim();
  while (text.endsWith('”') && count(text, '”') > count(text, '“')) text = text.slice(0, -1);
  if (count(text, '“') > count(text, '”')) {
    const lastSingle = text.lastIndexOf('‘');
    text += lastSingle >= 0 && !text.slice(lastSingle).includes('’') ? '’”' : '”';
  }
  return text;
};

const describe = ({ english, heading, englishSource, references = [] }) => {
  if (heading) return `<h2>${toHtml(english)}</h2>`;
  if (englishSource === 'original') {
    const [, words, source] = english.match(/^([^]*?) — (\*[^*]+\*[^*]*)$/) || [];
    if (!words) throw new Error(`No source at the end of: ${english}`);
    const codes = [...new Set(references)].join('; ');
    return `<p>${toHtml(words)} <span class="source">— ${toHtml(source)} [${escapeHtml(codes)}]</span></p>`;
  }
  if (englishSource === 'pending') return `<p>${toHtml(english)} <span class="source">(machine translation)</span></p>`;
  const [, verse, reference] = english.match(/^“([^]*)”\s*\((.*), BSB\)$/) || [];
  if (!verse) throw new Error(`Not a Bible quotation: ${english}`);
  return `<p class="bible">${toHtml(withoutOuterQuotes(verse))} <span class="source">(${reference}, BSB)</span></p>`;
};

const describeBook = (pages) => {
  const hers = pages.flatMap(({ paragraphs }) => paragraphs).filter(({ englishSource }) => englishSource === 'original');
  const words = hers.reduce((total, { english }) => total + english.replace(/ — \*[^]*$/, '').split(/\s+/).length, 0);
  const readings = pages.map(
    ({ page, paragraphs }) =>
      `<section>${paragraphs.map(describe).join('')}<div class="footer">Reading ${page} of ${pages.length} · page ${page} of the Chinese PDF</div></section>`,
  );
  return `<!DOCTYPE html><html lang="en"><meta charset="utf-8">
<title>Sabbath Encouragement: English text of the ${pages.length} weekly readings</title>
<style>
@page { size: Letter; margin: 0.8in 0.95in 0.7in; }
body { color: #111; font: 11pt/1.45 "Liberation Serif", "Times New Roman", serif; margin: 0; }
section { break-after: page; }
section:last-child { break-after: auto; }
h1 { font-size: 28pt; margin: 0; }
h2 { font-size: 15pt; line-height: 1.25; margin: 0 0 12pt; }
p { margin: 0 0 9pt; orphans: 3; widows: 3; }
li { margin-bottom: 8pt; }
.cover { padding-top: 1.2in; }
.subtitle { font-size: 14pt; margin-bottom: 24pt; }
.bible { border-left: 2px solid #999; margin-left: 0.3in; padding-left: 0.12in; }
.source { color: #444; font-size: 9.5pt; }
.footer { color: #555; font-size: 8.5pt; margin-top: 16pt; }
</style>
<body><section class="cover"><h1>Sabbath Encouragement</h1>
<p class="subtitle">English text of the ${pages.length} weekly readings</p>
<p>New York Chinese Seventh-day Adventist Church</p>
<p>This is the English that goes with the Chinese compilation. Each reading has the same number as its page in the Chinese PDF.</p>
<ul>
<li><b>Ellen G. White:</b> ${hers.length} passages, about ${(Math.round(words / 100) * 100).toLocaleString('en-US')} words, in her original English wording. This is not a translation from the Chinese. Each passage ends with its source, page and reference code. An ellipsis (…) marks words the compilation leaves out.</li>
<li><b>Bible verses (indented):</b> Berean Standard Bible (BSB). Verses inside an Ellen G. White passage are as she quoted them.</li>
<li><b>Headings:</b> the compiler’s own, machine translated from the Chinese and only approximate.</li>
</ul></section>
${readings.join('\n')}</body></html>`;
};

const main = () => {
  const flag = process.argv.indexOf('--chrome');
  const chrome = flag >= 0 ? process.argv[flag + 1] : undefined;
  if (!chrome) throw new Error('Name the browser: --chrome <path to Chrome or Chromium>');
  const pages = JSON.parse(readFileSync(join(root, 'features/sabbath-encouragement/pages.json'), 'utf8'));
  const folder = mkdtempSync(join(tmpdir(), 'sabbath-encouragement-'));
  try {
    const htmlPath = join(folder, 'readings.html');
    writeFileSync(htmlPath, describeBook(pages));
    execFileSync(chrome, ['--headless', '--no-pdf-header-footer', `--print-to-pdf=${pdfPath}`, pathToFileURL(htmlPath).href], {
      stdio: 'inherit',
    });
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
  writeFileSync(recordPath, `${JSON.stringify({ english: englishHash(pages), pdf: sha256(readFileSync(pdfPath)) }, null, 2)}\n`);
  console.log(`Wrote ${pages.length} readings to ${pdfPath}`);
};

if (require.main === module) main();
module.exports = { englishHash, sha256 };
