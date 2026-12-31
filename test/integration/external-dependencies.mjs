#!/usr/bin/env node

import { appendFile, readFile, writeFile } from 'node:fs/promises';
import { comingSabbath } from './coming-sabbath.mjs';

const REPORT_PATH = process.env.EXTERNAL_CHECK_REPORT || 'external-dependency-report.json';
const TIMEOUT_MS = Number(process.env.EXTERNAL_CHECK_TIMEOUT_MS || 20_000);
const RETRIES = Number(process.env.EXTERNAL_CHECK_RETRIES || 2);
const day = Math.floor(Date.now() / 86_400_000);
const checks = [];

const describeError = (error) => {
  const details = [];
  const seen = new Set();
  let current = error;
  while (current && !seen.has(current)) {
    seen.add(current);
    const code = typeof current === 'object' && current && 'code' in current
      ? ` [${current.code}]`
      : '';
    const message = current instanceof Error ? current.message : String(current);
    details.push(`${message}${code}`);
    current = typeof current === 'object' && current && 'cause' in current
      ? current.cause
      : undefined;
  }
  return details.join(' <- ');
};

// The alarm (an issue, from the workflow) is for failures only. A check can
// also warn: one odd item, such as a single moved hymn page or audio file, or
// lessons published late at the start of a quarter. Warnings show in the run's
// summary and report without raising the alarm.
const failedRuns = new Map();

const runCheck = async (entry, run) => {
  const started = Date.now();
  const warnings = [];
  try {
    const detail = await run((message) => warnings.push(message));
    Object.assign(entry, { status: warnings.length ? 'warned' : 'passed', durationMs: Date.now() - started, detail });
    delete entry.error;
    if (warnings.length) entry.warnings = warnings;
    else delete entry.warnings;
    if (warnings.length) console.warn(`WARN ${entry.provider}: ${entry.name} — ${warnings.join('; ')}`);
    else console.log(`PASS ${entry.provider}: ${entry.name}`);
    failedRuns.delete(entry);
  } catch (error) {
    const message = describeError(error);
    Object.assign(entry, { status: 'failed', durationMs: Date.now() - started, error: message });
    console.error(`FAIL ${entry.provider}: ${entry.name} — ${message}`);
    failedRuns.set(entry, run);
  }
};

const record = async (name, provider, run) => {
  const entry = { name, provider };
  checks.push(entry);
  await runCheck(entry, run);
};

// Cloudflare's bot protection answers some scripts with a challenge page:
// HTTP 403 with `cf-mitigated: challenge`. A script can't pass it, so a retry
// doesn't help.
const isCloudflareChallenge = (response) =>
  response.status === 403 && response.headers.get('cf-mitigated') === 'challenge';

const request = async (url, options = {}) => {
  const { accept429 = false, acceptChallenge = false, ...fetchOptions } = options;
  let lastError;
  for (let attempt = 0; attempt <= RETRIES; attempt += 1) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), TIMEOUT_MS);
    try {
      const response = await fetch(url, {
        redirect: 'follow',
        ...fetchOptions,
        headers: {
          'user-agent': 'NYCCSDA-PWA-dependency-monitor/1.0 (+https://github.com/New-York-Chinese-Seventh-day-Adventist/sda-church-app)',
          ...fetchOptions.headers,
        },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      // Fetch follows ordinary redirects. A surfaced retryable status can
      // indicate a temporary provider challenge or an unusable response.
      const retryableStatus =
        (response.status >= 300 && response.status < 400) ||
        response.status === 400 ||
        response.status === 408 ||
        response.status === 425 ||
        (response.status === 429 && !accept429) ||
        (response.status === 403 && !(acceptChallenge && isCloudflareChallenge(response))) ||
        response.status >= 500;
      if (retryableStatus && attempt < RETRIES) {
        await response.body?.cancel();
        await new Promise((resolve) => setTimeout(resolve, 750 * (attempt + 1)));
        continue;
      }
      return response;
    } catch (error) {
      clearTimeout(timeout);
      const reason = describeError(error);
      const timedOut = error instanceof Error && error.name === 'AbortError';
      lastError = new Error(
        `${url} ${timedOut ? `timed out after ${TIMEOUT_MS}ms` : `failed: ${reason}`} (attempt ${attempt + 1}/${RETRIES + 1})`,
        error instanceof Error ? { cause: error } : undefined,
      );
      if (attempt < RETRIES) {
        await new Promise((resolve) => setTimeout(resolve, 750 * (attempt + 1)));
        continue;
      }
    }
  }
  throw lastError;
};

const expectOk = (response, url, allowed = []) => {
  if (!response.ok && !allowed.includes(response.status)) {
    throw new Error(`${url} returned HTTP ${response.status}`);
  }
};

const expectFinalHost = (response, url, expectedHosts = []) => {
  if (!expectedHosts.length) return;
  const finalHost = new URL(response.url || url).hostname;
  if (!expectedHosts.includes(finalHost)) {
    throw new Error(`${url} redirected to unexpected host ${finalHost}`);
  }
};

const describeResponse = (response) =>
  `HTTP ${response.status}${response.redirected ? ` -> ${response.url}` : ''}`;

const getTextPage = async (url, { allowed = [], expectedHosts = [] } = {}) => {
  const response = await request(url);
  expectOk(response, url, allowed);
  expectFinalHost(response, url, expectedHosts);
  return { response, text: await response.text() };
};

const getText = async (url, options) => (await getTextPage(url, options)).text;

const getJson = async (url) => {
  const response = await request(url, { headers: { accept: 'application/json' } });
  expectOk(response, url);
  return response.json();
};

const probe = async (
  url,
  { binary = false, allowed = [], expectedHosts = [], contentTypes = /(audio|image|octet-stream)/i } = {},
) => {
  const response = await request(url, {
    ...(binary ? { headers: { range: 'bytes=0-1023' } } : {}),
    accept429: allowed.includes(429),
  });
  expectOk(response, url, allowed);
  expectFinalHost(response, url, expectedHosts);
  if (binary) {
    const contentType = response.headers.get('content-type') || '';
    if (!contentTypes.test(contentType)) {
      throw new Error(`${url} returned unexpected content-type ${contentType || '(missing)'}`);
    }
  }
  await response.body?.cancel();
  return describeResponse(response);
};

const readJson = async (path) => JSON.parse(await readFile(path, 'utf8'));
// Stable for one UTC day so retries probe the same URL; mixed enough to spread
// samples across a large catalog instead of walking it sequentially.
const dailySample = (values, salt = 0) => {
  let value = (day + salt + 0x9e3779b9) | 0;
  value ^= value << 13;
  value ^= value >>> 17;
  value ^= value << 5;
  return values[(value >>> 0) % values.length];
};
// Several distinct items for today, also stable for the day. The first is the
// one dailySample picks.
const dailySamples = (values, salt, count = 3) => {
  const picked = [];
  for (let index = 0; picked.length < Math.min(count, values.length) && index < count * 10; index += 1) {
    const value = dailySample(values, salt + index * 7919);
    if (!picked.includes(value)) picked.push(value);
  }
  return picked;
};

// Checks a few of a catalog's items, picked fresh each day. One bad item, such
// as a single moved page or file, is a warning; the check fails only when most
// of the samples fail, which means the provider itself is down or has changed.
const spotCheck = async (items, salt, check, warn, { label = String, count = 3 } = {}) => {
  const picked = dailySamples(items, salt, count);
  if (!picked.length) throw new Error('there is nothing to sample');
  const passed = [];
  const failures = [];
  for (const item of picked) {
    try {
      passed.push(`${label(item)}: ${await check(item)}`);
    } catch (error) {
      failures.push(`${label(item)}: ${describeError(error)}`);
    }
  }
  if (failures.length * 2 > picked.length) {
    throw new Error(`${failures.length} of ${picked.length} samples failed: ${failures.join('; ')}`);
  }
  failures.forEach(warn);
  return `${passed.length} of ${picked.length} samples passed (${passed.join('; ')})`;
};

const normalizedIds = (html, catId) => new Set(
  [...html.matchAll(new RegExp(`catid=${catId}(?:&amp;|&)id=(\\d+)`, 'g'))].map((match) => Number(match[1])),
);

const assertSameSet = (actual, expected, label) => {
  const missing = [...expected].filter((item) => !actual.has(item));
  const extra = [...actual].filter((item) => !expected.has(item));
  if (missing.length || extra.length) {
    throw new Error(`${label} differs (missing ${missing.slice(0, 5).join(', ') || 'none'}; extra ${extra.slice(0, 5).join(', ') || 'none'})`);
  }
};

const assertContainsSet = (actual, expected, label) => {
  const missing = [...expected].filter((item) => !actual.has(item));
  if (missing.length) {
    throw new Error(`${label} is missing ${missing.slice(0, 5).join(', ')}`);
  }
};

const manifestSource = await readFile('constants/CuvAdventistAudioManifest.ts', 'utf8');
const adventistEntries = [...manifestSource.matchAll(/["'](CUV_B\d{2}C\d{3}\.mp3)["']:\s*["'](https:\/\/[^"']+)["']/g)]
  .map(([, filename, url]) => ({ filename, url }));

await record('all 1,189 local audio assets are mapped', 'Adventist Connect', async () => {
  if (adventistEntries.length !== 1189) throw new Error(`found ${adventistEntries.length} manifest entries`);
  if (new Set(adventistEntries.map(({ filename }) => filename)).size !== 1189) throw new Error('duplicate canonical filenames');
  if (new Set(adventistEntries.map(({ url }) => url)).size !== 1189) throw new Error('duplicate asset URLs');
  return '1,189 unique mappings';
});

await record('daily audio samples', 'Adventist Connect', (warn) =>
  spotCheck(adventistEntries, 11, ({ url }) => probe(url, { binary: true }), warn, {
    label: ({ filename }) => filename,
  }));

// The church's copies are the fallback for the Cantonese and Spanish
// recordings after HelloAO's (#749, #770), and their only other copy;
// WordProject's own servers are never used (see docs/LEGAL.md). A failure here
// and in HelloAO's samples means those listeners have no audio.
for (const [label, prefix, manifestPath, salt] of [
  ['Cantonese', 'CANTONESE', 'constants/CantoneseAdventistAudioManifest.ts', 23],
  ['Spanish RV1909', 'RV1909', 'constants/Rv1909AdventistAudioManifest.ts', 29],
]) {
  const source = await readFile(manifestPath, 'utf8');
  const entries = [...source.matchAll(new RegExp(`["'](${prefix}_B\\d{2}C\\d{3}\\.mp3)["']:\\s*["'](https:\\/\\/[^"']+)["']`, 'g'))]
    .map(([, filename, url]) => ({ filename, url }));

  await record(`all 1,189 ${label} audio assets are mapped`, 'Adventist Connect', async () => {
    if (entries.length !== 1189) throw new Error(`found ${entries.length} manifest entries`);
    if (new Set(entries.map(({ url }) => url)).size !== 1189) throw new Error('duplicate asset URLs');
    return '1,189 unique mappings';
  });

  await record(`daily ${label} audio samples`, 'Adventist Connect', (warn) =>
    spotCheck(entries, salt, ({ url }) => probe(url, { binary: true }), warn, {
      label: ({ filename }) => filename,
    }));
}

// The word-by-word recording (#935) plays from the church's copy. A chapter that fails plays the CUV's other recordings.
const wordByWordEntries = [
  ...(await readFile('constants/WordByWordAudioManifest.ts', 'utf8')).matchAll(
    /"([1-3a-z][a-z]{2}-\d{2,3}\.mp3)": "(https:\/\/[^"]+)"/g,
  ),
].map(([, filename, url]) => ({ filename, url }));
await record('daily word-by-word audio samples', 'Adventist Connect', (warn) => {
  if (!wordByWordEntries.length) throw new Error('no word-by-word chapters in the manifest');
  return spotCheck(wordByWordEntries, 31, ({ url }) => probe(url, { binary: true }), warn, {
    label: ({ filename }) => filename,
  });
});

let audioPowerUrls = [];
await record('published CUV catalog contains 1,189 recordings', 'Audio Power', async () => {
  const html = await getText('https://theaudiopower.org/translations/cuv/');
  const links = new Set([...html.matchAll(/(?:https?:\/\/theaudiopower\.com)?\/?CUV\/Recordings\/[^"'<>]+\.mp3/gi)].map((match) => match[0]));
  if (links.size !== 1189) throw new Error(`catalog lists ${links.size} recordings`);
  audioPowerUrls = [...links].map((link) => new URL(link, 'https://theaudiopower.com/').href);
  return '1,189 unique recordings';
});

await record('daily CUV audio samples', 'Audio Power', (warn) => {
  if (!audioPowerUrls.length) throw new Error('catalog was unavailable, so no sample can be selected');
  return spotCheck(audioPowerUrls, 23, (url) => probe(url, { binary: true }), warn, {
    label: (url) => url.split('/').pop(),
  });
});

await record('metadata contains every canonical CUV recording', 'Archive.org', async () => {
  const metadata = await getJson('https://archive.org/metadata/CUV_201911');
  const actual = new Set((metadata.files || []).map(({ name }) => name).filter((name) => /^CUV_B\d{2}C\d{3}\.mp3$/.test(name)));
  assertSameSet(actual, new Set(adventistEntries.map(({ filename }) => filename)), 'Archive catalog');
  return '1,189 canonical recordings';
});

await record('daily CUV audio samples', 'Archive.org', (warn) =>
  spotCheck(
    adventistEntries,
    37,
    ({ filename }) => probe(`https://archive.org/download/CUV_201911/${filename}`, { binary: true }),
    warn,
    { label: ({ filename }) => filename },
  ));

const hymnCatalogs = [
  ['Chinese 505', 59, 'features/hymnal/Chinese505Hymnal.json'],
  ['Chinese 506', 90, 'features/hymnal/Chinese506Hymnal.json'],
  ['Chinese 707 v1', 15, 'features/hymnal/Chinese707HymnalV1.json'],
  ['Chinese 707 v2', 20, 'features/hymnal/Chinese707HymnalV2.json'],
  ['Chinese 707 v3', 234, 'features/hymnal/Chinese707HymnalV3.json'],
];

for (const [name, catId, path] of hymnCatalogs) {
  await record('directory contains every locally mapped page ID', name, async () => {
    const data = await readJson(path);
    const url = `https://m.zgaxr.com/index.php?m=content&c=index&a=lists&catid=${catId}`;
    const actual = normalizedIds(await getText(url), catId);
    // A few 505 hymns have no page, only a title (#606).
    const expected = new Set(Object.values(data).flatMap(({ pageId }) => (pageId ? [pageId] : [])));
    assertContainsSet(actual, expected, `${name} directory`);
    return `${expected.size} mapped page IDs present (${actual.size} published)`;
  });

  await record('daily hymn page samples', name, async (warn) => {
    const data = await readJson(path);
    return spotCheck(
      Object.values(data).filter(({ pageId }) => pageId),
      Number(catId),
      ({ pageId }) => probe(`https://m.zgaxr.com/index.php?m=content&c=index&a=show&catid=${catId}&id=${pageId}`),
      warn,
      { label: ({ pageId }) => `page ${pageId}` },
    );
  });
}

// oEmbed answers only for public videos, so a removed or private recording fails.
await record('daily 506 hymn recording samples', 'YouTube', async (warn) => {
  const { videos } = await readJson('features/hymnal/Chinese506YouTube.json');
  return spotCheck(Object.entries(videos), 506, async ([number, videoId]) => {
    const watchUrl = `https://www.youtube.com/watch?v=${videoId}`;
    const video = await getJson(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(watchUrl)}`);
    if (Number(String(video.title).match(/^\s*(\d+)/)?.[1]) !== Number(number)) {
      throw new Error(`${watchUrl} is now titled "${video.title}"`);
    }
    return video.title;
  }, warn, { label: ([number]) => `hymn ${number}` });
});

await record('daily 505 hymn piano accompaniment samples', 'YouTube', async (warn) => {
  const { videos } = await readJson('features/hymnal/Chinese505PianoYouTube.json');
  return spotCheck(Object.entries(videos), 505, async ([number, videoId]) => {
    const watchUrl = `https://www.youtube.com/watch?v=${videoId}`;
    const video = await getJson(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(watchUrl)}`);
    if (Number(String(video.title).match(/^\s*(\d+)/)?.[1]) !== Number(number)) {
      throw new Error(`${watchUrl} is now titled "${video.title}"`);
    }
    return video.title;
  }, warn, { label: ([number]) => `hymn ${number}` });
});

await record('daily English hymn piano accompaniment samples', 'YouTube', async (warn) => {
  const { videos } = await readJson('features/hymnal/EnglishHymnalPianoYouTube.json');
  return spotCheck(Object.entries(videos), 1985, async ([number, videoId]) => {
    const watchUrl = `https://www.youtube.com/watch?v=${videoId}`;
    const video = await getJson(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(watchUrl)}`);
    const titleNumber = [...String(video.title).matchAll(/SDA\s*HYMNAL\s*(\d{1,3})\b/gi)].at(-1)?.[1];
    if (Number(titleNumber) !== Number(number)) {
      throw new Error(`${watchUrl} is now titled "${video.title}"`);
    }
    return video.title;
  }, warn, { label: ([number]) => `hymn ${number}` });
});

await record('directory publishes the expected English hymnal links', 'Hymns for Worship', async () => {
  const url = 'https://hymnsforworship.org/sda-hymnal/the-seventh-day-adventist-hymnal-1985-edition/';
  const { response, text: html } = await getTextPage(url, {
    expectedHosts: ['hymnsforworship.org'],
  });
  const numbers = new Set([...html.matchAll(/sdah-(\d{3})/g)].map((match) => Number(match[1])));
  // The site leaves out the hymns it has no page for, such as #262, which the
  // app links to this directory instead (#779).
  if (numbers.size < 690 || [...numbers].some((number) => number < 1 || number > 695)) {
    throw new Error(`directory lists ${numbers.size} valid hymn numbers`);
  }
  return `${numbers.size} published hymn links; ${describeResponse(response)}`;
});

// The app links each hymn to its page's #hymn-score anchor. Not every hymn has
// a score on the site (SDAH 509 links to sheet music elsewhere, with no
// anchor), and its link then opens at the top of the hymn page. So the daily
// sample needs only the hymn's heading, and SDAH 001, which has a score, shows
// the anchor still exists.
const getHymnPage = async (number) => {
  const paddedNumber = String(number).padStart(3, '0');
  const url = `https://hymnsforworship.org/sdah-${paddedNumber}#hymn-score`;
  const { response, text: html } = await getTextPage(url, {
    expectedHosts: ['hymnsforworship.org'],
  });
  const finalPath = new URL(response.url).pathname;
  if (!finalPath.startsWith(`/sdah-${paddedNumber}`)) {
    throw new Error(`${url} resolved to unexpected hymn path ${finalPath}`);
  }
  if (!html.includes(`SDAH ${paddedNumber}`)) {
    throw new Error(`${url} did not publish the expected hymn heading`);
  }
  return { url, response, html };
};

// The app links these to the directory, so they have no page to sample (#779).
const { hymns: englishHymnsWithoutAPage } = await readJson('features/hymnal/EnglishHymnalMissingPages.json');

await record('daily English hymn page samples', 'Hymns for Worship', (warn) =>
  spotCheck(
    Array.from({ length: 695 }, (_, index) => index + 1)
      .filter((number) => !englishHymnsWithoutAPage.includes(number)),
    695,
    async (number) => describeResponse((await getHymnPage(number)).response),
    warn,
    { label: (number) => `SDAH ${number}` },
  ));

await record('hymn score anchor (SDAH 001)', 'Hymns for Worship', async () => {
  const { url, response, html } = await getHymnPage(1);
  if (!/id=["']hymn-score["']/.test(html)) {
    throw new Error(`${url} no longer has the score anchor the app links to`);
  }
  return `${describeResponse(response)} with score anchor`;
});

const libraryCatalogSource = await readFile('features/library/LibraryCatalog.ts', 'utf8');
const gutenbergBooks = [...libraryCatalogSource.matchAll(
  /sourceUrl:\s*'(https:\/\/(?:www\.)?gutenberg\.org\/ebooks\/(\d+))'/g,
)].map(([, url, ebookId]) => ({ url, ebookId }));

const archiveBooks = [...libraryCatalogSource.matchAll(
  /sourceUrl:\s*'(https:\/\/archive\.org\/details\/([A-Za-z0-9._-]+))'/g,
)].map(([, url, identifier]) => ({ url, identifier }));

// Every public-domain book links to Gutenberg, the Internet Archive, or the
// Christian Classics Ethereal Library, so a count mismatch means a link
// pattern stopped matching the catalog's format.
// Only books count, at the catalog's top level: an edition in another
// language, nested inside its book, is checked with the other editions.
const topLevelCount = (pattern) =>
  [...libraryCatalogSource.matchAll(new RegExp(`^ {4}${pattern}`, 'gm'))].length;
const publicDomainEntryCount = topLevelCount(String.raw`rights:\s*'public-domain-us'`);
const publicDomainBookLinkCount = topLevelCount(
  String.raw`sourceUrl:\s*'https:\/\/(?:(?:www\.)?gutenberg\.org\/ebooks\/\d+|archive\.org\/details\/[A-Za-z0-9._-]+|www\.ccel\.org\/ccel\/[a-z0-9/._-]+\.html)'`,
);

await record('catalog has one unique link per public-domain book', 'Project Gutenberg', async () => {
  if (
    !gutenbergBooks.length ||
    publicDomainBookLinkCount !== publicDomainEntryCount
  ) {
    throw new Error(
      `found ${publicDomainBookLinkCount} Project Gutenberg, Internet Archive, and CCEL links for ${publicDomainEntryCount} public-domain books`,
    );
  }
  if (new Set(gutenbergBooks.map(({ url }) => url)).size !== gutenbergBooks.length) {
    throw new Error('catalog contains duplicate Project Gutenberg links');
  }
  return `${gutenbergBooks.length} unique ebook records`;
});

await record('daily public-domain book samples', 'Project Gutenberg', (warn) =>
  spotCheck(gutenbergBooks, 131, ({ url }) => probe(url, { allowed: [429] }), warn, {
    label: ({ ebookId }) => `ebook ${ebookId}`,
  }));

// A book page on a publisher's or library's own site, which must still be at
// its own address: a page that moves may redirect elsewhere on the same site.
// These sites rate-limit bots (Amazing Facts answered HTTP 429 after about a
// dozen quick requests on 2026-11-10), so a 429 passes, like other
// navigational websites'.
const probeBookPage = async (url) => {
  const response = await request(url, { accept429: true });
  expectOk(response, url, [429]);
  expectFinalHost(response, url, [new URL(url).hostname]);
  await response.body?.cancel();
  if (response.ok && new URL(response.url || url).pathname !== new URL(url).pathname) {
    throw new Error(`${url} redirected to ${response.url}`);
  }
  return describeResponse(response);
};

const egwCatalogSource = await readFile('features/library/EgwBookCatalog.ts', 'utf8');
const egwCoverBaseUrl = egwCatalogSource.match(
  /EGW_COVER_BASE_URL\s*=\s*'(https:\/\/[^']+)'/,
)?.[1];
// EGW currently redirects cover thumbnails from the public API host to its
// media CDN. Both hosts are official EGW Writings endpoints.
const egwCoverHosts = [
  'a.egwwritings.org',
  'media1.egwwritings.org',
  'media2.egwwritings.org',
  'media3.egwwritings.org',
  'media4.egwwritings.org',
];
const probeEgwCover = (bookId) => {
  if (!egwCoverBaseUrl) throw new Error('cover base URL is missing');
  return probe(`${egwCoverBaseUrl}${bookId}?type=small`, { binary: true, expectedHosts: egwCoverHosts });
};

// Since 2026-12-17, EGW Writings' Cloudflare bot protection has answered the
// monitor's requests for text pages with a challenge, while people in a
// browser get through (#965). A challenge shows the site answered, but not
// the page, so the book's cover on EGW's API, which the bot protection lets
// through, stands in: a 404 there means the book is gone. Any other answer,
// such as a plain 403, a 404, a 5xx, or a timeout, still fails, and once EGW
// lets the monitor through again, the page itself is read as before.
const getEgwTextPage = async (url) => {
  const response = await request(url, { acceptChallenge: true });
  if (isCloudflareChallenge(response)) {
    await response.body?.cancel();
    const bookId = new URL(url).pathname.match(/^\/read\/(\d+)\./)?.[1];
    if (!bookId) throw new Error(`${url} is not an EGW Writings paragraph link`);
    return { challenged: true, detail: `Cloudflare challenge, book ${bookId}'s cover ${await probeEgwCover(bookId)}` };
  }
  expectOk(response, url);
  expectFinalHost(response, url, ['text.egwwritings.org']);
  return { challenged: false, response, html: await response.text() };
};

// Spanish readers see a book's Spanish edition when it has one. Those open on
// EGW Writings, on Amazing Facts (sampled with the free originals below), or
// in the publisher's own free copy.
const spanishEditionUrls = [...libraryCatalogSource.matchAll(
  /spanish:\s*\{[^}]*?sourceUrl:\s*'(https:\/\/[^']+)'/g,
)].map(([, url]) => url);

await record('Spanish editions open', 'Library', async () => {
  if (spanishEditionUrls.length !== 9) {
    throw new Error(`found ${spanishEditionUrls.length} Spanish edition links, expected 9`);
  }
  let challenged = 0;
  for (const url of spanishEditionUrls) {
    const { hostname } = new URL(url);
    if (hostname === 'text.egwwritings.org') {
      if ((await getEgwTextPage(url)).challenged) challenged += 1;
    } else if (hostname === 'www.amazingfacts.org') {
      continue;
    } else {
      // Chapel Library serves its books as PDFs.
      await probe(url, {
        binary: true,
        expectedHosts: ['www.chapellibrary.org', 'chapellibrary.org'],
        contentTypes: /(pdf|octet-stream)/i,
      });
    }
  }
  const covers = challenged ? `, ${challenged} on EGW Writings checked by cover (Cloudflare challenge)` : '';
  return `${spanishEditionUrls.length} Spanish editions, Amazing Facts' sampled with the free originals${covers}`;
});

// Chinese readers see a book's Chinese edition when it has one: a
// public-domain scan in HathiTrust's page viewer, or a book in the Chinese
// Union Mission's reader, which the reader check below covers. The viewer
// turns away scripts, so check HathiTrust's catalog record that the volume is
// still public domain and in full view.
const chineseEditionUrls = [...libraryCatalogSource.matchAll(
  /chineseEdition:\s*\{[^}]*?sourceUrl:\s*'(https:\/\/[^']+)'/g,
)]
  .map(([, url]) => url)
  .filter((url) => new URL(url).hostname !== 'read.sdabible.org');

await record('Chinese editions stay public domain', 'HathiTrust', async () => {
  if (chineseEditionUrls.length !== 1) {
    throw new Error(`found ${chineseEditionUrls.length} Chinese edition links, expected 1`);
  }
  for (const url of chineseEditionUrls) {
    const { hostname, searchParams } = new URL(url);
    const htid = searchParams.get('id');
    if (hostname !== 'babel.hathitrust.org' || !htid) {
      throw new Error(`${url} is not a HathiTrust volume`);
    }
    const catalogRecord = await getJson(`https://catalog.hathitrust.org/api/volumes/brief/htid/${htid}.json`);
    const item = catalogRecord?.items?.find((entry) => entry.htid === htid);
    if (!item) throw new Error(`${htid} is missing from HathiTrust's catalog`);
    if (item.rightsCode !== 'pd' || item.usRightsString !== 'Full view') {
      throw new Error(`${htid} is now ${item.rightsCode} (${item.usRightsString})`);
    }
  }
  return `${chineseEditionUrls.length} public-domain Chinese edition(s) in full view`;
});

// An Internet Archive item can later be moved into a lending collection or
// restricted, which usually means someone found it is still under copyright.
// Recheck each linked scan so the library stops pointing at it.
const ARCHIVE_LENDING_COLLECTIONS = ['inlibrary', 'printdisabled', 'lendinglibrary'];

await record('public-domain scans stay openly downloadable', 'Internet Archive', async () => {
  if (!archiveBooks.length) return 'no Internet Archive books in the catalog';
  for (const { identifier } of archiveBooks) {
    const item = await getJson(`https://archive.org/metadata/${identifier}`);
    const metadata = item?.metadata || {};
    const collections = [metadata.collection].flat().filter(Boolean);
    if (!metadata.identifier || item.is_dark) {
      throw new Error(`${identifier} is missing or dark`);
    }
    if (String(metadata['access-restricted-item']) === 'true') {
      throw new Error(`${identifier} is now access-restricted`);
    }
    const lending = collections.filter((name) => ARCHIVE_LENDING_COLLECTIONS.includes(name));
    if (lending.length) {
      throw new Error(`${identifier} is now in lending collection ${lending.join(', ')}`);
    }
    // Catalog dates come as 1838, [1914], c1897, 1909?, or 01-22-1926.
    const year = Number(String(metadata.year || metadata.date || '').match(/(?<!\d)(1[5-9]\d\d|20\d\d)(?!\d)/)?.[1]);
    if (!(year > 0 && year < 1928)) {
      throw new Error(`${identifier} records an edition year of ${year || 'unknown'}`);
    }
  }
  return `${archiveBooks.length} openly downloadable pre-1928 scan(s)`;
});

const chineseLibrarySource = await readFile('features/library/ChineseLibrary.ts', 'utf8');
// The Mission's id for each of Ellen G. White's books, which keys her Chinese
// covers and opens her Chinese editions in the Mission's reader.
const chineseEgwBookIds = [...egwCatalogSource.matchAll(
  /chineseEdition\(\s*'[^']+'\s*,\s*(\d+)\s*\)/g,
)].map(([, bookId]) => Number(bookId));
const chineseLibraryCatalogUrl = chineseLibrarySource.match(
  /CHINESE_LIBRARY_CATALOG_URL\s*=\s*\n?\s*'(https:\/\/api\.sdabible\.org\/[^']+)'/,
)?.[1];

await record('current EGW cover catalog', 'Chinese Union Mission library', async (warn) => {
  if (!chineseLibraryCatalogUrl) throw new Error('cover catalog URL is missing');
  const catalog = await getJson(chineseLibraryCatalogUrl);
  const books = Array.isArray(catalog.childCategories) ? catalog.childCategories : [];
  const curatedIds = chineseEgwBookIds;
  if (curatedIds.length !== 11) throw new Error(`found ${curatedIds.length} Chinese editions, expected 11`);
  const availableIds = new Set(books.map(({ book_id }) => book_id));
  // A book or two leaving the catalog shows its cover's fallback; most of them
  // leaving means the catalog changed.
  const missing = curatedIds.filter((id) => !availableIds.has(id));
  if (missing.length * 2 > curatedIds.length) {
    throw new Error(`Chinese cover catalog is missing ${missing.length} of ${curatedIds.length} curated books`);
  }
  if (missing.length) warn(`Chinese cover catalog is missing curated books ${missing.join(', ')}`);
  const covers = books.filter(({ book_id, thumbnail }) => curatedIds.includes(book_id) && thumbnail);
  return spotCheck(
    covers,
    149,
    ({ thumbnail }) => probe(new URL(thumbnail, 'https://cms.sdabible.site/storage/').href, {
      binary: true,
      expectedHosts: ['cms.sdabible.site'],
    }),
    warn,
    { label: ({ book_id }) => `book ${book_id}` },
  );
});

// English and Spanish editions open on EGW Writings; the Chinese ones open in
// the Chinese Union Mission's reader, checked below with its other books.
const egwEditions = [...egwCatalogSource.matchAll(
  /edition\(\s*'(en|es)'\s*,\s*'[^']+'\s*,\s*(\d+)\s*,\s*'(\d+\.\d+)'\s*\)/g,
)].map(([, language, bookId, firstParagraph]) => ({
  language,
  bookId: Number(bookId),
  firstParagraph,
  url: `https://text.egwwritings.org/read/${firstParagraph}`,
}));

await record('catalog contains eleven deep links per language', 'EGW Writings', async () => {
  for (const language of ['en', 'es']) {
    const editions = egwEditions.filter((entry) => entry.language === language);
    if (editions.length !== 11) throw new Error(`${language} has ${editions.length} editions`);
    if (editions.some(({ bookId, firstParagraph }) => !firstParagraph.startsWith(`${bookId}.`))) {
      throw new Error(`${language} contains a mismatched book and paragraph ID`);
    }
  }
  if (new Set(egwEditions.map(({ url }) => url)).size !== 22) {
    throw new Error('edition deep links are not unique');
  }
  return '22 unique English and Spanish edition links';
});

for (const language of ['en', 'es']) {
  await record(`daily ${language} cover samples`, 'EGW Writings', async (warn) => {
    const editions = egwEditions.filter((entry) => entry.language === language);
    return spotCheck(editions, language.charCodeAt(0) + 41, ({ bookId }) => probeEgwCover(bookId), warn, {
      label: ({ bookId }) => `book ${bookId}`,
    });
  });
}

for (const language of ['en', 'es']) {
  await record(`daily ${language} text edition samples`, 'EGW Writings', async (warn) => {
    const editions = egwEditions.filter((entry) => entry.language === language);
    return spotCheck(editions, language.charCodeAt(0), async ({ url }) => {
      const page = await getEgwTextPage(url);
      if (page.challenged) return page.detail;
      const { response, html } = page;
      if (
        !html.includes('data-booktype="egwwritings"') ||
        !html.includes('reader-tools-fontsize-increase') ||
        !html.includes('js-btn-set-theme')
      ) {
        throw new Error(`${url} did not publish the expected text reader controls`);
      }
      return `${describeResponse(response)} with text reader controls`;
    }, warn, { label: ({ firstParagraph }) => firstParagraph });
  });
}

// The Library's Chinese books open in the Chinese Union Mission's online reader
// (#554): Ellen G. White's at `egw-<book id>`, the others at the slugs in
// LibraryCatalog.ts, each with the reader's cover. The reader is a small
// server, so batched requests to its own API check every book, ten at a time:
// its firewall refuses a batch of 25 (HTTP 403).
const SDA_BIBLE_READER = 'https://read.sdabible.org';
const sdaBibleBooks = [
  ...chineseEgwBookIds.map((bookId) => ({ slug: `egw-${bookId}` })),
  ...[...libraryCatalogSource.matchAll(
    /sourceUrl:\s*'https:\/\/read\.sdabible\.org\/library\/work\/([^']+)',\s*coverUrl:\s*'(https:\/\/read\.sdabible\.org\/api\/library\/assets\/\d+\/thumb)'/g,
  )].map(([, slug, coverUrl]) => ({ slug, coverUrl })),
];

await record('Library books open in the reader', 'Chinese Union Mission library', async (warn) => {
  if (sdaBibleBooks.length !== 25) {
    throw new Error(`found ${sdaBibleBooks.length} reader books, expected 11 of Ellen G. White's and 14 others`);
  }
  const results = [];
  for (let start = 0; start < sdaBibleBooks.length; start += 10) {
    const batch = sdaBibleBooks.slice(start, start + 10);
    const input = Object.fromEntries(
      batch.map(({ slug }, index) => [index, { json: { slug, locale: 'tc' } }]),
    );
    const answers = await getJson(
      `${SDA_BIBLE_READER}/api/trpc/${batch.map(() => 'library.work').join(',')}` +
        `?batch=1&input=${encodeURIComponent(JSON.stringify(input))}`,
    );
    if (!Array.isArray(answers) || answers.length !== batch.length) {
      throw new Error('the reader answered in an unexpected shape');
    }
    results.push(...answers);
  }
  const problems = [];
  sdaBibleBooks.forEach(({ slug, coverUrl }, index) => {
    const work = results[index]?.result?.data?.json;
    if (!work) problems.push(`${slug} is gone`);
    else if (!work.hasFullText) problems.push(`${slug} no longer has its text`);
    else if (coverUrl && `${SDA_BIBLE_READER}${work.coverThumbUrl}` !== coverUrl) {
      problems.push(`${slug}'s cover moved to ${work.coverThumbUrl}`);
    }
  });
  // A book or two leaving the reader is a warning to replace them; most of
  // them failing means the reader itself changed.
  if (problems.length * 2 > sdaBibleBooks.length) {
    throw new Error(`${problems.length} of ${sdaBibleBooks.length} books failed: ${problems.join('; ')}`);
  }
  for (const problem of problems) warn(problem);
  const covers = sdaBibleBooks.filter(({ coverUrl }) => coverUrl);
  const coverSamples = await spotCheck(
    covers,
    313,
    ({ coverUrl }) => probe(coverUrl, { binary: true, expectedHosts: ['read.sdabible.org'] }),
    warn,
    { label: ({ slug }) => slug },
  );
  return `${sdaBibleBooks.length - problems.length} of ${sdaBibleBooks.length} books with their text; covers ${coverSamples}`;
});

// Seven of those books were written in English and are free there: English
// and Spanish readers open them on Amazing Facts or the Christian Classics
// Ethereal Library instead (#703). Three of those pages, with Amazing Facts'
// Spanish ones, are checked each day.
const freeOriginalUrls = [...libraryCatalogSource.matchAll(
  /^ {4}sourceUrl:\s*'(https:\/\/www\.(?:amazingfacts|ccel)\.org\/[^']+)'/gm,
)].map(([, url]) => url);
const amazingFactsSpanishUrls = spanishEditionUrls.filter(
  (url) => new URL(url).hostname === 'www.amazingfacts.org',
);

await record("free originals of the reader's books open", 'Library', async (warn) => {
  if (freeOriginalUrls.length !== 7) {
    throw new Error(`found ${freeOriginalUrls.length} Amazing Facts and CCEL links, expected 7`);
  }
  if (amazingFactsSpanishUrls.length !== 6) {
    throw new Error(`found ${amazingFactsSpanishUrls.length} Amazing Facts Spanish links, expected 6`);
  }
  return spotCheck([...freeOriginalUrls, ...amazingFactsSpanishUrls], 703, probeBookPage, warn, {
    label: (url) => new URL(url).pathname,
  });
});

// Every Bible text ships with the app (assets/bible), the verse popup's Hebrew
// and Greek included, so none is fetched at run time. The BSB's narrator links are inside those files, so check
// that they still play. scripts/build-bundled-bibles.mjs rebuilds them if not.
const bsbNarratorLinks = [];
for (const { id } of JSON.parse(await readFile('assets/bible/bsb/books.biblejson', 'utf8'))) {
  const book = JSON.parse(await readFile(`assets/bible/bsb/${id.toLowerCase()}.biblejson`, 'utf8'));
  book.chapters.forEach((chapter, number) => {
    for (const [narrator, url] of Object.entries(chapter?.thisChapterAudioLinks ?? {})) {
      bsbNarratorLinks.push({ label: `${id} ${number} ${narrator}`, url });
    }
  });
}

await record('daily BSB narrator samples from the app', 'HelloAO', (warn) =>
  spotCheck(bsbNarratorLinks, 37, ({ url }) => probe(url, { binary: true }), warn, {
    label: ({ label }) => label,
  }));

// The Chinese Union Version recordings play from HelloAO first, then the
// church's copies (#749), so check that HelloAO still serves both.
const helloaoCuvLinks = [];
for (const { id, numberOfChapters } of JSON.parse(await readFile('assets/bible/bsb/books.biblejson', 'utf8'))) {
  for (let chapter = 1; chapter <= numberOfChapters; chapter += 1) {
    for (const recording of ['mandarin', 'wordproject_cantonese']) {
      helloaoCuvLinks.push({
        label: `${id} ${chapter} ${recording}`,
        url: `https://audio.bible.helloao.org/api/cmn_cuv/${id}/${chapter}/audio/${recording}.mp3`,
      });
    }
  }
}

await record('daily Mandarin and Cantonese samples, played first', 'HelloAO', (warn) =>
  spotCheck(helloaoCuvLinks, 41, ({ url }) => probe(url, { binary: true }), warn, {
    label: ({ label }) => label,
  }));

// And the Spanish recording of the Reina-Valera 1909 (#770).
const helloaoRv1909Links = [];
for (const { id, numberOfChapters } of JSON.parse(await readFile('assets/bible/bsb/books.biblejson', 'utf8'))) {
  for (let chapter = 1; chapter <= numberOfChapters; chapter += 1) {
    helloaoRv1909Links.push({
      label: `${id} ${chapter}`,
      url: `https://audio.bible.helloao.org/api/spa_r09/${id}/${chapter}/audio/wordproject.mp3`,
    });
  }
}

await record('daily Spanish RV1909 samples, played first', 'HelloAO', (warn) =>
  spotCheck(helloaoRv1909Links, 43, ({ url }) => probe(url, { binary: true }), warn, {
    label: ({ label }) => label,
  }));

// The printed bulletins' Apps Script fetches its verses from HelloAO's text API
// (fetchPhysicalBibleChapter_ in google-apps-script/PrintedBulletin.gs), in the
// English and Chinese translations it uses by default. John 3 has 36 verses in both.
await record('Bible text API, as the printed bulletins read it', 'HelloAO', async () => {
  for (const translation of ['BSB', 'cmn_cuv']) {
    const data = await getJson(`https://bible.helloao.org/api/${translation}/JHN/3.simple.json`);
    const verses = (Array.isArray(data?.chapter?.content) ? data.chapter.content : []).filter(
      (item) => item?.type === 'verse' && item.number,
    );
    if (verses.length !== 36) throw new Error(`${translation} John 3 has ${verses.length} verses, not 36`);
  }
  return 'BSB and CUV John 3';
});

// Today's Verse comes from HelloAO's verse of the day list, which ships with
// the app (assets/verse-of-the-day, #858). HelloAO only changes a year that
// hasn't started, so a new list needs a refresh before that year: run
// `npm run update:verse-of-the-day`, then the tests. Its MIT License is
// reproduced in the app, so a new license needs a person to review it.
await record('verse of the day list, as the app ships it', 'HelloAO', async () => {
  const live = await getJson('https://bible.helloao.org/api/d/verse-of-the-day/verses.json');
  const bundled = JSON.parse(await readFile('assets/verse-of-the-day/verses.json', 'utf8'));
  const { licenseUrl, licenseNotes } = live?.dataset ?? {};
  if (licenseUrl !== bundled.dataset.licenseUrl || !/\bMIT License\b/.test(licenseNotes ?? '')) {
    throw new Error(`HelloAO's verse of the day list has a new license: ${licenseUrl} (${licenseNotes})`);
  }
  const key = (verse) => JSON.stringify(verse);
  const liveVerses = new Set((live.verses ?? []).map(key));
  const bundledVerses = new Set(bundled.verses.map(key));
  const added = [...liveVerses].filter((verse) => !bundledVerses.has(verse)).length;
  const dropped = [...bundledVerses].filter((verse) => !liveVerses.has(verse)).length;
  const holidaysChanged = JSON.stringify(live.holidays) !== JSON.stringify(bundled.holidays);
  if (added || dropped || holidaysChanged) {
    throw new Error(
      `HelloAO's verse of the day list changed (${added} entries new or changed, ${dropped} gone` +
        `${holidaysChanged ? ', holidays changed' : ''}): run npm run update:verse-of-the-day`,
    );
  }
  return `${bundled.verses.length} verses and ${bundled.holidays.length} holidays, as shipped`;
});

const navigationLinks = [
  ['church building image', 'https://assets.adventistconnect.org/newyork2/2026/07/13221703/church_building.jpg', true],
  ['pastor image', 'https://assets.adventistconnect.org/newyork2/2026/07/13221020/moses_fang-1536x1024.jpg', true],
  ['Bible worker image', 'https://assets.adventistconnect.org/newyork2/2026/07/13221317/sarah_fang-1536x1024.jpg', true],
  ['Flushing fellowship image', 'https://assets.adventistconnect.org/newyork2/2026/07/01230029/flushing_fellowship_3.jpg', true],
  ['Elmhurst Sabbath image', 'https://assets.adventistconnect.org/newyork2/2026/07/19124827/elmhurst_sabbath.png', true],
  ['English-to-Chinese hymnal lookup image', 'https://assets.adventistconnect.org/newyork2/2026/08/09144957/SDAH_1985_to_Chinese_505_Hymnal_Lookup-scaled.jpg', true],
  ['Chinese-to-English hymnal lookup image', 'https://assets.adventistconnect.org/newyork2/2026/08/09144912/Chinese_505_Hymnal_to_SDAH_1985_Lookup-scaled.jpg', true],
  ['PWA install guide', 'https://youtu.be/5IwrG8BTylw?si=7FW6G4DWiJmLkz89&t=15'],
  // The schedule sheet the bulletin is made from. The app no longer opens it
  // (#553), but if it's gone, so is the bulletin. It needs a church sign-in, so
  // 401 or 403 means it's there.
  ['bulletin schedule sheet', 'https://docs.google.com/spreadsheets/d/1FqFJ8YvBA-IybOlVU1SW6ynrBGNs8Cd-9xlWz6SkkDA/edit?usp=sharing', false, [401, 403]],
  // Its bot protection answers some networks with 403 (seen from a home
  // connection on 2026-10-01), so 403 means "up, but blocking the monitor".
  ['Adventist Giving', 'https://adventistgiving.org/donate/AN48CO', false, [403]],
  // Donor-advised fund sponsors on the Give page (#646). Fidelity Charitable's
  // grant link redirects to its sign-in, behind the same kind of bot protection
  // as the others. DAFgiving360's answers scripts with 403 (seen 2026-11-04);
  // Vanguard Charitable's was down for scheduled maintenance at the time.
  ['Fidelity Charitable grant', 'https://charitablegift.fidelity.com/cgfweb/CGFLogon.cgfdo?Npo_Id=113004814&Device_Type=Widget&App_Id=MDNR&source=widget', false, [403]],
  ['DAFgiving360', 'https://www.dafgiving360.org/', false, [403]],
  ['Vanguard Charitable', 'https://www.vanguardcharitable.org/', false, [403]],
  ['Spotify podcast', 'https://open.spotify.com/show/6Ig7RqU3A5vivl4x3FJFLV'],
  ['Zoom class', 'https://us06web.zoom.us/j/2541879535?pwd=Rmhsa0pFK3hQVTRHMzVqQ2swZlBodz09'],
  ['sermon archive', 'https://www.youtube.com/playlist?list=PLX85oBoVF4TKC4p0hJ6EK6X_2zXOB53eW'],
  ['Sabbath stream', 'https://www.youtube.com/@newyorkchinesesdachurch1334/streams'],
  ['Sabbath School English', 'https://sabbath-school.adventech.io/en'],
  ['Sabbath School Chinese', 'https://sabbath-school.adventech.io/zh'],
  ['Sabbath School Spanish', 'https://sabbath-school.adventech.io/es'],
  // The weekly mission video (#508). Vercel's security checkpoint answers
  // every request from a script with 429, even for a page that doesn't exist,
  // so these show only that the site is still there.
  ['Mission Spotlight', 'https://adventistmission.org/mission-plus/mission-promotion/for-sabbath-school/mission-spotlight'],
  ['Mission Spotlight Spanish', 'https://adventistmission.org/mission-plus/mission-promotion/for-sabbath-school/mission-spotlight/mission-spotlight-spanish'],
  ['Chinese hymnal iOS', 'https://apps.apple.com/us/app/506%E8%AE%9A%E7%BE%8E%E8%A9%A9-traditional-chinese/id6498894032'],
  ['Chinese hymnal Android', 'https://play.google.com/store/apps/details?id=org.chumadventist.hymnal506.next'],
  ['church map', 'https://www.google.com/maps/search/?api=1&query=760%2041st%20Ave%20Elmhurst%20NY%2011373'],
  ['Adventist beliefs', 'https://adventist.org/beliefs#official-beliefs'],
  ['Greater New York Conference', 'https://gnyc.org/'],
];

for (const [name, url, binary = false, allowed = []] of navigationLinks) {
  await record(name, 'App navigation', () => probe(url, { binary, allowed: [...allowed, 429] }));
}

// The mission video in Mandarin (#508): CHTV posts it to YouTube as 聖工剪影 on
// the Tuesday before its Sabbath, and phones find it in the channel's feed
// (features/sabbath-school/ChineseMissionSpotlight.ts, which reads titles the
// same way). Until they do, they offer the last one they found, so nothing here
// fails. From Friday, a missing video, or a feed YouTube won't serve, is a
// warning. Earlier in the week the feed often errors briefly, and that's ignored.
const chineseSpotlightSource = await readFile('features/sabbath-school/ChineseMissionSpotlight.ts', 'utf8');
const chtvChannelId = chineseSpotlightSource.match(/CHTV_CHANNEL_ID = '([\w-]{24})'/)?.[1];
await record("this week's 聖工剪影", 'YouTube', async (warn) => {
  if (!chtvChannelId) throw new Error('features/sabbath-school/ChineseMissionSpotlight.ts has no CHTV_CHANNEL_ID');
  const today = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', year: 'numeric', month: 'numeric', day: 'numeric', weekday: 'short' })
      .formatToParts(new Date())
      .map(({ type, value }) => [type, value]),
  );
  const weekday = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(today.weekday);
  const sabbath = new Date(Date.UTC(Number(today.year), Number(today.month) - 1, Number(today.day) + 6 - weekday));
  const [year, month, day] = [sabbath.getUTCFullYear(), sabbath.getUTCMonth() + 1, sabbath.getUTCDate()];
  const fromFriday = weekday >= 5;
  let feed;
  try {
    feed = await getText(`https://www.youtube.com/feeds/videos.xml?channel_id=${chtvChannelId}`);
  } catch (error) {
    if (fromFriday) warn(`CHTV's feed couldn't be read: ${describeError(error)}`);
    return `feed unavailable today: ${describeError(error)}`;
  }
  const date = new RegExp(`(?:^|\\D)${month}月${day}日`);
  const title = [...feed.matchAll(/<title>([^<]*)<\/title>/g)]
    .map(([, text]) => text)
    .find((text) => text.includes('聖工剪影') && !/粵語|粤语/.test(text) && text.includes(String(year)) && date.test(text));
  if (title) return title;
  if (fromFriday) warn(`CHTV's feed has no 聖工剪影 for ${year}年${month}月${day}日`);
  return `${month}月${day}日's 聖工剪影 isn't in CHTV's feed yet`;
});

// Children's Sabbath School (#336): each age group opens this week's lesson PDF,
// falling back to English and then to its Alive in Jesus website. These checks
// fail when the English lessons for this quarter can't be found, which means
// the app is showing the website instead. The quarter follows
// features/sabbath-school/ChildrenLessons.ts.
const quarterStart = (weekStartsOn) => {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const starts = [today.getFullYear() - 1, today.getFullYear(), today.getFullYear() + 1]
    .flatMap((year) => [1, 2, 3, 4].map((quarter) => {
      const start = new Date(year, (quarter - 1) * 3, 1);
      start.setDate(start.getDate() - (weekStartsOn === 'sunday' ? start.getDay() : (start.getDay() + 1) % 7));
      return { quarter, start, year };
    }))
    .filter(({ start }) => start <= today);
  return { ...starts[starts.length - 1], today };
};
const childrenQuarter = (weekStartsOn) => {
  const { quarter, year } = quarterStart(weekStartsOn);
  return `${year}-${String(quarter).padStart(2, '0')}`;
};

// Adventech often publishes a quarter's lessons late, and the app falls back to
// the English PDF and then the Alive in Jesus website meanwhile (#336). So for
// the quarter's first two weeks, missing lessons are a warning, not a failure.
const QUARTER_GRACE_DAYS = 14;
const withQuarterGrace = (weekStartsOn, run) => async (warn) => {
  try {
    return await run(warn);
  } catch (error) {
    const { start, today } = quarterStart(weekStartsOn);
    const days = Math.round((today - start) / 86_400_000);
    if (days >= QUARTER_GRACE_DAYS) throw error;
    warn(`${describeError(error)} (day ${days + 1} of the quarter, when lessons are often published late)`);
    return 'not published yet';
  }
};

for (const level of ['beginner', 'kindergarten', 'primary', 'junior', 'teen', 'youth']) {
  await record(`Alive in Jesus ${level} website`, 'Children Sabbath School', () =>
    probe(`https://${level}.aliveinjesus.info/`));
}

for (const book of ['bg', 'bg-tg', 'kd', 'kd-tg', 'pr', 'pr-tg']) {
  const id = `${childrenQuarter('sunday')}-${book}`;
  await record(`Alive in Jesus ${id} PDFs`, 'Children Sabbath School', withQuarterGrace('sunday', async () => {
    const pdfs = await getJson(`https://sabbath-school.adventech.io/api/v3/en/aij/${id}/pdf.json`);
    const weeks = pdfs.filter(({ target }) => new RegExp(`^en/aij/${id}/\\d+$`).test(target || ''));
    if (!weeks.length) throw new Error(`en/aij/${id} has no weekly PDFs`);
    return `${weeks.length} weekly PDFs`;
  }));
}

await record('English children\'s quarterlies this quarter', 'Children Sabbath School', withQuarterGrace('saturday', async () => {
  const catalog = await getJson('https://sabbath-school.adventech.io/api/v2/en/quarterlies/index.json');
  const ids = new Set(catalog.map(({ id }) => id));
  const expected = ['pp', 'rt', 'cc'].map((suffix) => `${childrenQuarter('saturday')}-${suffix}`);
  const missing = expected.filter((id) => !ids.has(id));
  if (missing.length) throw new Error(`the catalog doesn't list ${missing.join(', ')}`);
  return expected.join(', ');
}));

// The store listings, the app, and printed QR codes point at these pages, so
// they must keep working through the church's own domain. See
// docs/operations/admin-runbook.md#the-app-website-appnyccsdaorg.
const websitePages = [
  ['privacy policy page', 'https://app.nyccsda.org/privacy-policy.html', 'Privacy Policy'],
  ['legal disclaimer page', 'https://app.nyccsda.org/legal.html', 'Legal Disclaimer'],
  ['app support page', 'https://app.nyccsda.org/support.html', 'App Support'],
  ['app download page', 'https://app.nyccsda.org/download', 'play.google.com/store/apps/details?id=org.nyccsda.app'],
];

for (const [name, url, expectedText] of websitePages) {
  await record(name, 'App website', async () => {
    const { response, text } = await getTextPage(url, {
      expectedHosts: ['app.nyccsda.org', 'new-york-chinese-seventh-day-adventist.github.io'],
    });
    if (!text.includes(expectedText)) throw new Error(`${url} no longer contains "${expectedText}"`);
    return describeResponse(response);
  });
}

await record('public bulletin JSON contract', 'Bulletin API', async () => {
  const date = process.env.BULLETIN_TEST_DATE || comingSabbath();
  // client=check: the API doesn't take this check for an older app (#580).
  const data = await getJson(`https://script.google.com/macros/s/AKfycbxN9zD_y3s3KcdXlT0RTbtRQPRlsVPcQJYPCuKXlArqrBEmrwKikAgkZjqKmtwrHnJR_Q/exec?date=${date}&client=check`);
  if (data?.ok !== true || data.bulletin?.date !== date || !data.bulletin?.queens || !data.bulletin?.brooklyn) {
    throw new Error('bulletin response fields are missing');
  }
  if (/(email|timestamp)/i.test(JSON.stringify(data))) throw new Error('private field name appears in the public response');
  return `bulletin ${date}`;
});

await record('sunset JSON contract', 'Sunrise-Sunset API', async () => {
  const data = await getJson('https://api.sunrise-sunset.org/json?lat=40.74546&lng=-73.88914&date=today&formatted=0');
  if (data.status !== 'OK' || !data.results?.sunset) throw new Error('sunset response fields are missing');
  return `sunset ${data.results.sunset}`;
});

// A provider can be briefly unreachable, beyond the request's own quick
// retries. Check each failure once more, a minute later, so only failures that
// last raise the alarm.
const RECHECK_DELAY_MS = Number(process.env.EXTERNAL_CHECK_RECHECK_DELAY_MS ?? 60_000);
if (failedRuns.size) {
  console.log(`\nRechecking ${failedRuns.size} failed check${failedRuns.size === 1 ? '' : 's'} in ${RECHECK_DELAY_MS / 1000}s.`);
  await new Promise((resolve) => setTimeout(resolve, RECHECK_DELAY_MS));
  for (const [entry, run] of [...failedRuns]) {
    await runCheck(entry, run);
    entry.rechecked = true;
  }
}

const failed = checks.filter(({ status }) => status === 'failed');
const warned = checks.filter(({ status }) => status === 'warned');
const report = {
  generatedAt: new Date().toISOString(),
  summary: {
    total: checks.length,
    passed: checks.length - failed.length - warned.length,
    warned: warned.length,
    failed: failed.length,
  },
  checks,
};
await writeFile(REPORT_PATH, `${JSON.stringify(report, null, 2)}\n`);
console.log(`\n${report.summary.passed}/${report.summary.total} checks passed, ${warned.length} with warnings. Report: ${REPORT_PATH}`);
if (warned.length) {
  console.warn(`\n${warned.length} check${warned.length === 1 ? '' : 's'} passed with warnings (no alarm):`);
  for (const { provider, name, warnings } of warned) {
    console.warn(`- ${provider}: ${name} — ${warnings.join('; ')}`);
  }
}
if (failed.length) {
  console.error(`\n${failed.length} external dependency check${failed.length === 1 ? '' : 's'} failed:`);
  for (const { provider, name, error } of failed) {
    console.error(`- ${provider}: ${name} — ${error}`);
  }
  process.exitCode = 1;
}

if (process.env.GITHUB_STEP_SUMMARY) {
  const escapeCell = (value) => String(value).replaceAll('|', '\\|').replaceAll('\n', '<br>');
  const lines = [
    '## External dependency monitor',
    '',
    `**${report.summary.passed}/${report.summary.total} checks passed; ${report.summary.warned} warned; ${report.summary.failed} failed.**`,
  ];
  if (failed.length) {
    lines.push(
      '',
      '| Provider | Check | Error |',
      '| --- | --- | --- |',
      ...failed.map(({ provider, name, error }) => `| ${escapeCell(provider)} | ${escapeCell(name)} | ${escapeCell(error)} |`),
    );
  }
  if (warned.length) {
    lines.push(
      '',
      'Warnings, which raise no alarm: one odd item, or lessons not yet published early in a quarter.',
      '',
      '| Provider | Check | Warning |',
      '| --- | --- | --- |',
      ...warned.map(({ provider, name, warnings }) => `| ${escapeCell(provider)} | ${escapeCell(name)} | ${escapeCell(warnings.join('; '))} |`),
    );
  }
  lines.push('', `Full JSON report: \`${REPORT_PATH}\``);
  await appendFile(process.env.GITHUB_STEP_SUMMARY, `${lines.join('\n')}\n`);
}
