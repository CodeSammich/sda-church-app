# Design Doc: Bible Integration (HelloAO and fetch(bible))

## 1. Objective

Provide a seamless, multi-language Bible reading experience (English, Chinese Traditional,
Chinese Simplified, Spanish) in the native apps and web/PWA preview. The goal is to provide
a fast, offline-capable interface that respects API rate limits and protects developer
credentials across every supported target.

## 2. Technical Architecture

### 2.1 Translated Bible Source Routing

Instead of proprietary embeds, every reader translation ships with the app as raw JSON files,
read with no network. HelloAO and fetch(bible) are only where the build scripts get the text:
the app never requests a translation's text from them, so reading works fully offline. The
public app translation IDs remain stable even though the texts come from different sources:

| App translation               | Files in the app (`assets/bible/`) | Built from | Reason                                                                                                                       |
| ----------------------------- | ---------------------------------- | ---------- | ---------------------------------------------------------------------------------------------------------------------------- |
| BSB (`BSB`)                   | `bsb`          | HelloAO's complete translation | Genesis sampling found the same notes on both providers; HelloAO retains richer chapter structure, narrator links included |
| Traditional CUV (`cmn_cuv`)   | `cuv1919/hant` | WordProject's 1919 text, with reviewed corrections | The public-domain 1919 text, in fetch(bible)'s book format; see [LEGAL.md](../LEGAL.md#chinese-union-version-text-1919) |
| Simplified CUV (`cmn_cu1`)    | `cuv1919/hans` | The Traditional text, converted | The same text, converted to Simplified characters                                                                            |
| Reina-Valera 1909 (`spa_r09`) | `rv1909`       | fetch(bible)'s `spa_rv` | HelloAO omits the edition's translation notes; fetch(bible) retains them                   |

Reading the text online instead would have one advantage, a corrected text reaching
members without an app update, and it isn't worth the cost: the Bible would stop working
offline, and every chapter would depend on two outside services. A correction ships with
the next release instead, by re-running the build script.

The English routing was audited against Genesis 1, 4, 12, 22, 37, and 49. The BSB had
identical note counts between providers in every sampled chapter, and the Genesis 1 note
contents matched after normalizing reference prefixes. Re-run this comparison if either
provider revises its underlying resource.

HelloAO remains the shared source of translated-edition book names, which the build scripts
copy into each translation's `books.biblejson`. The BSB and RV1909 take their chapter and
verse counts from HelloAO too; the CUV's are counted from the 1919 text.
`BibleService.fetchChapter` routes chapter content according to the table above, and a
translation without bundled files can't open: nothing falls back to the network.

BSB chapters come straight from HelloAO, audio links included. HelloAO's BSB
chapters carry links to its narrator recordings, which the app plays from the hosts
HelloAO links to (as of October 2026, three on HelloAO's audio host and one on
`openbible.com`; see [LEGAL.md](../LEGAL.md#bible-sources-and-licensing)) and lists
Souer first, then Hays, then David, then any others (`getOrderedBibleAudioReaders` in
`services/BibleAudioService.ts`).

Traditional and simplified CUV chapters use the chapter-level Mandarin recordings
published by [Audio Power](https://theaudiopower.org/translations/cuv/#nar1). The
recordings are not bundled in the Git repository, but the church downloads and self-hosts
an authorized copy. Audio Power's owner explicitly approved
the church app's use, download, and self-hosting of the recordings; the permanent project
record is maintained in
[issue #134](https://github.com/New-York-Chinese-Seventh-day-Adventist/sda-church-app/issues/134#issuecomment-5274730608).
Audio Power credits the recordings to 基督徒团契 (Christian Fellowship), and its
simplified-Chinese filenames are shared by both CUV text variants.

Both CUV variants also offer a Cantonese narrator, `粵語 (WordProject)`, listed after
the Mandarin one so that Mandarin stays the default. The recording comes from
[WordProject](https://www.wordproject.org/bibles/audio/13_cantonese/index.htm), and the
church hosts it on Adventist Connect under canonical names such as
`CANTONESE_B43C003.mp3`. It plays from HelloAO's copy first and the church's copy
second ([#749](https://github.com/New-York-Chinese-Seventh-day-Adventist/sda-church-app/issues/749)), and never from WordProject's servers; WordProject's terms, and
why they rule that out, are in
[WordProject Cantonese audio](../LEGAL.md#wordproject-cantonese-audio).
The generated `constants/CantoneseAdventistAudioManifest.ts` maps each canonical name to
the church's URL; `npm run extract:cantonese-adventist-manifest` rebuilds it from the
church site's public media list. While the Cantonese narrator is selected, the chapter
shows a credit that links to WordProject's Cantonese page, which also offers its app.

Because the two CUV recordings differ in spoken language, not just in narrator, the
app presents them as languages. The audio bar's left button shows the selected one,
國語 or 粵語 (国语 or 粤语 with the simplified text), instead of the generic narrator
icon, so listeners can see that a choice exists. In audio settings, the list is titled
"Audio language" and shows each language with its recording's credit underneath.
`CUV_AUDIO_READERS` in `services/BibleAudioSources.ts` maps each narrator to its
language. Both editions share the recordings, so the chosen language is saved once
for both (`getAudioReaderPreferenceKey`): switching between CUV and CUVS keeps it.

The Reina-Valera 1909 uses WordProject's Spanish recording the same way, under the same
terms ([WordProject Spanish audio](../LEGAL.md#wordproject-spanish-audio-reina-valera-1909)):
a single narrator named WordProject, played from HelloAO's copy first and then the
church's, files named `RV1909_B43C003.mp3` and so on on Adventist Connect, as for
Cantonese ([#770](https://github.com/New-York-Chinese-Seventh-day-Adventist/sda-church-app/issues/770)). `npm run extract:rv1909-adventist-manifest`
builds `constants/Rv1909AdventistAudioManifest.ts`; the same script
(`scripts/extract-wordproject-audio-manifest.mjs`) builds the Cantonese manifest.
`hasChurchHostedAudio` and `getChurchHostedAudioLinks` in `BibleAudioSources.ts` are
the one place that decides which translations play the church's copies. While the
Spanish narrator is selected, the chapter shows a credit linking to WordProject's
Spanish page.

The Mandarin CUV recording is represented as one narrator with four ordered hosting
sources rather than four narrator choices. HelloAO's Free Use Bible API, which hosts the
same recording with the church's verse times
([HelloAO's Bible API issue #112](https://github.com/HelloAOLab/bible-api/issues/112#issuecomment-6858082592), [measured on #749](https://github.com/New-York-Chinese-Seventh-day-Adventist/sda-church-app/issues/749#issuecomment-7075320847)),
is first, as it is for the English narrators ([#749](https://github.com/New-York-Chinese-Seventh-day-Adventist/sda-church-app/issues/749)). The generated Adventist
Connect manifest supplies the church-controlled copy second, the complete
[Internet Archive collection](https://archive.org/download/CUV_201911) is the third
tier, and Audio Power's host is the fourth, so that an outage of the first two copies
doesn't move every listener onto the ministry's small server. A
source that cannot load within the player timeout is skipped without asking the listener
to select a different host. The manifest generator extracts only public asset URLs from
the WordPress upload HAR; authentication data and other HAR contents must not be checked
into the repository.

The church's tier is storage-provider agnostic at runtime. The checked-in manifest maps
canonical chapter filenames to stable public HTTPS URLs; it currently points to the
church's files on `assets.adventistconnect.org`, the managed asset host used by Adventist
Connect. A future deployment may use an S3-compatible bucket, CDN, or another
church-controlled object host without changing the player, provided that it preserves the
same manifest contract, serves the files as MP3 audio, supports byte-range requests for
seeking, and does not require listener authentication. Hosting terms, capacity, egress,
and the church's redistribution permission must be confirmed before changing providers.
`extract-cuv-adventist-audio-manifest.mjs` is the ingestion adapter for the current
Adventist Connect deployment, not a runtime dependency or a requirement for future hosts.

Audio responsibilities are split by layer. `BibleAudioSources.ts` owns the pure provider
catalog, permission context, manifest lookup, and ordered fallback URLs.
`BibleAudioService.ts` owns playback configuration, narrator/source selection, metadata,
and queue construction, while `BibleAudioPlayer` supplies the platform-specific player.
`BibleService.ts` only attaches the resolved links to its chapter response so the reader
can load text and available audio together; it does not know provider URLs or hosting
rules.

`BibleService.parseScriptureReference` converts a bulletin's Bible entry into canonical
USFM coordinates: a book, a chapter, and an optional verse range within that chapter.
Its localized 66-book table accepts and formats English, Traditional Chinese, Simplified
Chinese, and Spanish book names. It also reads each book's USFM code and published short
forms (`services/BibleBookAbbreviations.ts`; see [4.6](#46-whole-bible-search-done)),
full-width digits and colons, and "3.16" or "3 16" for 3:16. A trailing translation in
parentheses, such as `(KJV)`, is ignored. It reads only the first passage:

- An entry with several passages is cut at the first semicolon or comma (either width),
  or line break, so `John 3:16; Romans 8:1` and `John 3:16, 18, 20` both give John 3:16.
- A range across chapters gives only its first verse: `Psalms 15:1-16:2` gives
  Psalms 15:1.
- A bare book name gives chapter 1. In the one-chapter books (Obadiah, Philemon, 2 John,
  3 John, and Jude), a bare number is a verse: `Jude 9` gives Jude 1:9.
- An unknown book, a backwards range such as `John 3:16-10`, a chapter range such as
  `John 3-5`, or other text it can't read gives no result, and
  `resolveScriptureReference` falls back to Genesis 1:1.

On the bulletin, an entry that parses is shown as its parsed reference in the app
language, so only the first passage of a multi-passage entry appears; one that doesn't
parse keeps its entered text. A tap on it (#757) opens the current app language's
default translation at that reference, or at Genesis 1:1, and scrolls to the first
requested verse without selecting it. Blank and `TBD` fields can't be tapped.

- **No Auth:** The build scripts download the BSB, Reina-Valera, and original-language
  texts with no API keys. This aligns with Tenet 1, 2, and 3 by avoiding user-tracked tokens
  or developer credentials.
- **Format:** Both services return structured JSON that is adapted into the app's native
  chapter, verse, heading, and footnote model.
- **Performance Optimization:** Each bundled book is read once, cached as an in-memory
  promise, and sliced into chapters. The original-language texts are bundled by book and
  cached the same way.
- **Rate Limiting:** The selected static resources do not require a metered commercial API
  tier. Their CDN-oriented delivery aligns with **Tenet 1 (Sustainable)**.

Provider references:

- https://bible.helloao.org/docs/reference/#available-translations
- https://fetch.bible/access/manual/

### 2.2 fetch(bible) Resources

#### 2.2.1 Translated Chapter Adapter

fetch(bible's normalized plain-text JSON stores a whole book as 1-based chapter and verse
arrays. Inline `heading` and `note` objects are converted into the existing
`ChapterHeading`, `VerseFootnoteReference`, and `ChapterFootnote` models. This preserves
the reader UI, saved references, search, sharing, and app-level translation IDs while
allowing the richer provider resource to be authoritative.

The translated book promise is cached by bundled collection and canonical lowercase USFM
book ID. Failed promises are evicted so a later request can retry.

The Chinese Union Version uses the same adapter, but its books are files in
`assets/bible/cuv1919/{hant,hans}` that ship with the app, along with each script's book
list (`books.biblejson`). Metro bundles them as assets (`metro.config.js`), and
`services/BundledBible.ts` reads a book's file the first time it opens: a local file on a
phone, a file on the website on the web. `scripts/build-cuv-1919.mjs` builds them from
WordProject's 1919 text and the reviewed corrections in `scripts/cuv-1919-corrections.json`.
The 1919 text's 〔〕 notes become footnotes, marked where each note stood, as the 1988
text's were. A verse printed wholly in 〔〕, one the oldest manuscripts lack (Matthew
18:11), stays as the verse's text, and a 〔細拉〕 ending a verse goes on its own line for
the Selah marker.

#### 2.2.2 Original-Language Reference Lookup

The lookup is independent of the displayed translation. `BibleService` looks up the
canonical USFM book ID, chapter number, and verse number in fetch(bible)'s normalized
plain-text books, which ship with the app in `assets/bible/original/{hbo_sr,grc_sr}`.
fetch(bible) uses lowercase USFM book IDs and mostly standardizes its distributed formats
to the common KJV-style versification, so an English, Chinese, or Spanish translation can
usually resolve the same original-language verse by its number, without attempting a
fragile one-to-one text match.

Where a translation numbers a verse differently, `ORIGINAL_VERSE_NUMBERING` in
`BibleService` names the original verses that hold it, and the popup shows the original's
reference beside its language, such as "Koine Greek (Original) · 13:12". The cases differ
by translation:

- **All three:** Isaiah 64:1 is the end of the Hebrew's 63:19, and Nehemiah 7:68's horses
  and mules are in its 7:69.
- **BSB and CUV:** Acts 19:41 is in the Greek's 19:40. The Greek puts "All the saints
  greet you" in 2 Corinthians 13:12, so their 13:13 is its 13:12, and their 13:14 its
  13:13.
- **BSB only:** it joins the Greek's Revelation 12:17–18 and 3 John 1:14–15.
- **Reina-Valera 1909 only:** it folds 2 Samuel 20:26, 2 Chronicles 33:25, Job 35:16,
  Hosea 14:9, and Zechariah 11:17 into the verse before, and opens Revelation 13:1 with
  the Greek's 12:18.

Some passages are left out of these critical editions, because the oldest manuscripts
lack them, and for those the popup says the original-language text is unavailable:

- in every translation: Ezekiel 40:30, Matthew 16:3, Mark 16:9–20, Luke 22:43–44, and
  John 7:53–8:11;
- in the CUV and Reina-Valera, 16 more verses that the BSB also leaves out, such as
  Matthew 18:11, John 5:4, and Acts 8:37.

`test/original-language-texts.test.ts` checks every verse of every translation: each
gets its original verse, or is one of those left out, and no original verse goes
unshown.

The original-language book promise uses the same book-level caching strategy and extracts
the requested 1-based chapter and verse array. This keeps repeat popup views responsive.

The displayed sources are critical editions reconstructed from manuscript witnesses; they
are not scans, facsimiles, or diplomatic transcriptions of a single “latest manuscript.”
The selected open editions are:

| Testament     | fetch(bible) ID | Edition                                     | Display language                                |
| ------------- | --------------- | ------------------------------------------- | ----------------------------------------------- |
| Old Testament | `hbo_sr`        | Solid Rock Hebrew Bible                     | Hebrew, including the Biblical Aramaic passages |
| New Testament | `grc_sr`        | Statistical Restoration Greek New Testament | Koine Greek                                     |

For presentation, the parser omits separate note objects from fetch(bible's plain-text
payload and collapses layout whitespace so word-per-line Greek data reads naturally in a
React Native text block. It otherwise preserves the source character strings and textual
sigla. Hebrew/Aramaic is rendered right-to-left with Ezra SIL; Greek is rendered
left-to-right with Gentium. Font sources and their separate licenses are documented in
[`assets/fonts/README.md`](../../assets/fonts/README.md).

#### 2.2.3 Licensing Boundary: Free Service vs. Licensed Content

fetch(bible) is free to access, but that doesn't make every work on it public domain: the
two original-language editions are CC BY 4.0, with conditions. The required attribution,
links, and review before changing an edition are in
[LEGAL.md](../LEGAL.md#free-to-access-doesnt-necessarily-mean-public-domain). Both
editions ship with the app (`assets/bible/original`), so the church distributes them: the
popup's credit links the edition's source and the license.

### 2.3 Longevity

1. **Legal Sustainability (Non-Profit Governance) - Tenet 2**

AO Lab is a 501(c)(3) non-profit organization dedicated to open-access Bible data. Unlike
commercial startups, its governance model is mission-driven rather than profit-driven.
Choosing CC0 translations like the BSB mitigates the liabilities mentioned in **Tenet 2
(Liability-Free)**.

Furthermore, the Berean Standard Bible (BSB) is released under Creative Commons Zero
(CC0). This ensures that the legal right to host and distribute the text is irrevocable,
independent of any single provider's existence.

2. **Technical Resilience (Open Architecture) - Tenet 1**

Unlike "black box" proprietary APIs, the HelloAO API is essentially a wrapper around
static assets.

- **Static Assets:** The data architecture avoids complex database maintenance, relying
  instead on static JSON files.
- **Infrastructure Portability:** The entire API engine and transformation scripts are
  open-source. In a scenario where the primary service becomes unavailable, the repository
  fork allows for rapid redeployment to a self-hosted environment (e.g., GitHub Pages or
  AWS).

This portability is essential for **Tenet 1 (Sustainable)**, ensuring the app remains free
and maintainable regardless of external corporate changes.

### 2.4 Contingency & Sustainability

To ensure the longevity of the application and mitigate risks if the 501c3 (HelloAO Lab)
shuts down:

- **Source Fork:** The core API engine and data scripts have been forked from the original
  repository to a maintainer's fork (`<your-fork>/bible-api`).
- **Contingency Plan:** If the primary API becomes unavailable, the project can be
  redeployed as a collection of static JSON files via GitHub Pages or a self-hosted
  instance.

### 2.5 Alternatives

#### 2.5.1 Why YouVersion is not Preferred

While YouVersion (Digital Bible Library) offers an extensive catalog, it was excluded for
this specific native-first architecture due to:

1.  **The WebView Trap:** YouVersion's API is primarily designed for WebViews/Iframes.
    This creates a "latency tax" where the UI flickers during chapter transitions.
2.  **Branding Constraints:** It is nearly impossible to inject custom CSS into an iframe
    to match our theme. Maintaining internal rendering supports **Tenet 7 (Focused)**.
3.  **Offline Blockers:** Browser security (SOP) prevents the app from reading text inside
    a cross-origin iframe. This makes it impossible to cache YouVersion content into
    `IndexedDB` for offline church use.
4.  **UI Overhead:** Rerendering a WebView is heavier than rendering text strings, which
    violates **Tenet 5 (Simplicity)** regarding smooth performance on older hardware.

#### 2.5.2 api.bible (American Bible Society)

While api.bible offers a wide range of translations, it was excluded due to the following
technical and operational constraints:

1. **Request Quotas:** The free tier is limited to 5,000 API calls per month. This
   dependency on a tiered pricing model violates the "Free to maintain" goal of **Tenet
   1**.
2. **Translation Limits:** Access is restricted to a maximum of three copyright-protected
   translations.
3. **Provisioning Requirements:** Access requires manual developer registration and
   approval, which introduces friction for open-source contributors.

#### 2.5.3 bible-api.com

bible-api.com was considered for its simplicity but rejected for several technical
reasons:

1. **Restricted Catalog:** The service primarily offers English Public Domain
   translations, lacking the multi-language depth (e.g., CUV, RVR) required for the
   community.
2. **Rate Limiting:** Aggressive throttling (15 requests every 30 seconds) significantly
   impacts performance during initial data synchronization or rapid navigation.
3. **Availability Guarantees:** Lacks formal uptime commitments or service level
   agreements (SLAs) necessary for a reliable production environment.

---

## 3. Bible Translation Requirements

While the NIV is a global standard, it introduces several "Enterprise" hurdles that
conflict with our tenets:

1. **Legal Risk:** Biblica owns the copyright. Usage requires strict adherence to
   licensing. This creates the "data liabilities" and "legal vulnerabilities" we seek to
   avoid in **Tenet 2**.
2. **API Barriers:** Accessing restricted translations via providers like
   [api.bible](https://api.bible/sign-up) requires developer registration, manual approval
   for API keys, and is subject to strict **rate limits** that can cause "jank" or
   failures during peak usage times.
3. **Caching Restrictions:** Most commercial licenses forbid local storage/caching of the
   full text. This would break our goal of providing a "Frictionless interface" for
   spiritual growth (**Tenet 6**) during offline scenarios.

Preference criteria for primary English Bible:

1. Gender inclusive (adelphoi -> brothers & sisters > brothers)
2. Culturally common (The LORD > Yahweh)
3. No archaic language (you > thee/thou)
4. Public domain to avoid copyright or scaling issues with Biblica (NIV)
5. **Internal Focus:** Native rendering ensures the user stays within our "Digital Home"
   (**Tenet 7**).

See full comparison below:

### 3.1 The Community Test: James 1:2

_Focus: Gender-inclusive language._

| Translation | Verse Text                                                                                     | Legal Status            |
| :---------- | :--------------------------------------------------------------------------------------------- | :---------------------- |
| **BSB**     | "Consider it pure joy, my **brothers and sisters**, whenever you face trials of many kinds..." | **Public Domain (CC0)** |
| **NIV**     | "Consider it pure joy, my **brothers and sisters**, whenever you face trials of many kinds..." | Licensed (Needs Credit) |
| **WEBBE**   | "Count it all joy, my **brothers**, when you fall into various temptations..."                 | **Public Domain**       |
| **WEB**     | "Count it all joy, my **brothers**, when you fall into various temptations..."                 | **Public Domain**       |
| **KJV**     | "My **brethren**, count it all joy when ye fall into divers temptations..."                    | Public Domain (US)      |

---

### 3.2 The Gospel Test: John 3:16

_Focus: Modern tone vs. archaic "high English."_

| Translation | Verse Text                                                              | Tone    |
| :---------- | :---------------------------------------------------------------------- | :------ |
| **BSB**     | "For God so loved the world that He gave His **one and only Son**..."   | Modern  |
| **NIV**     | "For God so loved the world that he gave his **one and only Son**..."   | Modern  |
| **WEBBE**   | "For God so loved the world, that he gave his **one and only Son**..."  | Modern  |
| **WEB**     | "For God so loved the world, that he gave his **one and only Son**..."  | Modern  |
| **KJV**     | "For God so loved the world, that he gave his **only begotten Son**..." | Archaic |

---

### 3.3 The Name Test: Psalm 23:1

_Focus: Use of "The LORD" vs. "Yahweh."_

| Translation | Verse Text                                           | Handling of Tetragrammaton |
| :---------- | :--------------------------------------------------- | :------------------------- |
| **BSB**     | "**The LORD** is my shepherd; I shall not want."     | Standard (The LORD)        |
| **NIV**     | "**The Lord** is my shepherd, I lack nothing."       | Standard (The Lord)        |
| **WEBBE**   | "**The LORD** is my shepherd: I shall lack nothing." | Standard (The LORD)        |
| **WEB**     | "**Yahweh** is my shepherd: I shall lack nothing."   | Transliterated (Yahweh)    |
| **KJV**     | "**The LORD** is my shepherd; I shall not want."     | Standard (The LORD)        |

---

### 3.4 The Service Test: Romans 12:1

_Focus: Sentence structure and "natural" flow._

| Translation | Verse Text                                                                                       | Clarity Level         |
| :---------- | :----------------------------------------------------------------------------------------------- | :-------------------- |
| **BSB**     | "...present your bodies as a living sacrifice... this is your **spiritual service of worship**." | High (Formal)         |
| **NIV**     | "...offer your bodies as a living sacrifice... this is your **true and proper worship**."        | High (Conversational) |
| **WEBBE**   | "...present your bodies a living sacrifice... which is your **spiritual service**."              | Medium (Literal)      |
| **WEB**     | "...present your bodies a living sacrifice... which is your **spiritual service**."              | Medium (Literal)      |
| **KJV**     | "...present your bodies a living sacrifice... which is your **reasonable service**."             | Low (Archaic)         |

---

### 3.5 Summary Comparison Matrix

| Feature               | **BSB**        | **WEBBE** | **WEB**     | **NIV**            | **KJV**      |
| :-------------------- | :------------- | :-------- | :---------- | :----------------- | :----------- |
| **Gender-Inclusive?** | **YES**        | NO        | NO          | YES                | NO           |
| **"The LORD"?**       | **YES**        | **YES**   | NO (Yahweh) | YES                | YES          |
| **Modern English?**   | **YES**        | YES       | YES         | YES                | NO           |
| **Legal Risk?**       | **ZERO (CC0)** | **ZERO**  | **ZERO**    | LOW (Needs Credit) | ZERO (in US) |

The KJV was kept for reference at first, with the BSB as the default English. It was dropped
in 1.4.0: in the United Kingdom the Crown's patent restricts publishing it, and the church
prefers a modern, scholarly English text. The BSB is that: it translates the critical
Greek text and footnotes where later manuscripts differ (for example 1 John 5:7 and the
end of the Lord's Prayer, Matthew 6:13). A member who had chosen the KJV now reads the BSB,
the default for English.

The American Standard Version (1901) was tried as a second English translation in its place
and left out (#526): it's public domain everywhere, but its archaic English ("Jehovah hath
made himself known") is hard to read, and it has no audio.

**Supported Translations** (`SUPPORTED_TRANSLATIONS` in `services/BibleService.ts`):

1. BSB - Modern Public Domain English
2. CUV (Traditional) - 1919 edition (Public Domain).
3. CUVS (Simplified) - Public Domain.
4. RVR09 (Reina-Valera 1909, Spanish Traditional) - Public Domain.
5. The CUV and the CUVS with English under each word (`cmn_cuv_eng`, `cmn_cu1_eng`), for learning English. They have
   a section of their own in the picker, and the BSB always shows under each verse, whatever the dual-language setting.
   See [Word-by-Word English](word_by_word_english.md).

There is no modern Spanish translation in the app.

## 4. Future Work

### 4.1 Caching and Offline Access

The web/PWA preview's service worker (`public/sw.js`) is network-first: it caches each
complete answer to a GET request for the website's own files, including Bible chapters, and serves
the cached copy when the network fails. Explicit persistence in `IndexedDB` is planned for that browser target. `IndexedDB`
is preferred there over `AsyncStorage` due to the large payload size of full Bible chapters
and better performance with structured data queries. On iOS and Android, the app caches
a book's file in memory once it opens. Every reader translation ships with the app
(`assets/bible`), and so do the verse popup's Hebrew and Greek, so the text opens with no
network. Audio streams, but on a phone a member can download a book, a section, a
Testament, or the whole Bible to listen offline, in the You tab's Offline Bible Audio (#556). `scripts/build-bundled-bibles.mjs`
(BSB, RV1909, and the Hebrew and Greek) and `scripts/build-cuv-1919.mjs` (CUV) rebuild the files. A BSB file
holds each chapter as HelloAO's chapter API returns it, without its audio timings.
`scripts/build-bible-audio-timings.mjs` keeps those in `assets/bible/audio-timings`, one
file per narrator and book, so the reader can mark the verse being read (#561).
[What the app keeps on the phone](on_device_storage.md)
says where the bundled texts, downloaded audio, and the app's other saved data live on
each platform, what's backed up, and what the store policies say.

### 4.2 Bible Sharing Feature (done)

- **Mechanism:** React Native `Share.share` on iOS and Android. On web, the Web Share API
  when the browser has it.
- **Implementation:** the share button in the verse details sheet's title row ("Share
  Verse" to screen readers, #870), and **Share** in the bar that appears while verses
  are selected (press and hold a verse to start).
- **Payload:** Plain text only: the verse text in quotes, then a line with the reference
  and translation, such as `— John 3:16 (BSB)`. Several selected verses are joined, and the
  reference lists their ranges (for example `John 3:1-4, 16`). The text has no link back to
  the app.

### 4.3 Additional Language Support

Indonesian, German, Japanese also have free public bibles. Can consider later.

Notably, Tibetan (Moravian Version Yoseb Gergan, 1948) is also public domain. While UTF-8
encoding was historically challenging, the HelloAO API provides TBTI (Central Tibetan) via
their source metadata, offering a Unicode-encoded path for these scripts.

### 4.4. Highlighting & Personal Saved Verses

Saved verses are done. They are stored on the device (`services/SavedVersesService.ts`,
AsyncStorage), shaded in the reader with the theme's verse highlight color, and listed
under **Saved Verses**, sorted by recently saved or Bible order.

Colored highlighting, where users pick a color as in the YouVersion Bible app, is not
built.

### 4.5 Custom Fonts

Users should be able to select some high quality fonts for reading. The reader has no font
choice today. The interface uses Plus Jakarta Sans for Latin script (`constants/Themes.ts`),
verse text sets a Georgia / Times New Roman serif stack (`styles/ReaderStyles.ts`), and the
original-language popup uses Ezra SIL for Hebrew and Aramaic and Gentium for Greek.
AdventSans is not bundled; `constants/Themes.ts` notes it is for physical signage and
branding.

### 4.6 Whole-Bible Search (done)

The Bible's search box (#516) looks through every verse of the translations on screen, on
the phone, over the texts that ship with the app, so it works offline. It once searched only
the open chapter.

- **Reading the text:** `BibleService.readTranslationVerseTexts` reads a translation's book
  files and keeps each verse's words, without headings or footnotes, and with line breaks as
  spaces. `services/BibleSearch.ts` does this once, the first time a translation is searched
  or the search box opens, and keeps the result in memory. That took well under half a
  second per translation in Node, and a search then took a few to about 20 ms.
- **Chinese:** matched as a substring, ignoring Traditional or Simplified, spaces (the 1919
  text's space before 神), and punctuation. The CUV and the CUVS are the same text, verse
  for verse, so each verse is searched as both print it. That matters because the CUVS
  converted some characters in context (藉著 to 借着), while 藉 typed alone stays 藉. A query
  is also converted, as the Simplified text was: with its phrase fixes
  (`services/BibleSimplifiedFixes.json`) and its two rare characters' usual forms (蔯 as 陈,
  and 鐏 kept). So 茵蔯 finds 茵陈, and a variant such as 裏 finds the CUV's 裡. Tests check
  that converting every CUV verse that way gives the CUVS, and that every character of
  every verse, in either script, finds that verse in either reader.
- **English and Spanish:** each word matches from the start of a word, ignoring case and
  accents: "love" finds "loved" but not "beloved", and "sabado" finds "sábado". Several
  words find verses with every word, in any order.
- **Dual-language reading:** both translations are searched, and a result shows both.
- **Results:** the open chapter's matches first, then the whole Bible's, by book, with a
  count for each (`hooks/useBibleSearch.ts`). Tapping one opens it in the reader, keeping
  its translations, as a verse link does.
- **References:** text that reads as a reference with a chapter number is offered first, to
  jump to. `parseScriptureReference` reads each book's full name in every app language, its
  USFM code, and the short forms in `services/BibleBookAbbreviations.ts`: the SBL Handbook's,
  Bible Gateway's, the Reina-Valera's own, and the Chinese Union Version's (創, 約, 林前,
  約壹), each with its source. It reads full-width digits and colons (約３：１６), Roman
  numerals ("I Cor"), and "3.16" or "3 16" for 3:16. A book's abbreviation alone, such as
  可 or 路, stays a word search, since it's also an everyday word. The bulletin uses the same
  parser, so a short form there opens too.
- **Not searched:** pinyin, which the old chapter search also matched when it was shown.
- The `bible-search` key screen opens the search with `search=`, which only a key-screens
  build reads.

### 4.7 The Verse Being Read Aloud (done)

While a chapter's audio plays, or is paused partway, the reader marks the verse being read
with a thin bar in the primary color and keeps it in the middle of the screen (#561). It
scrolls when the narrator reaches each verse, and again, without animating, when the
verse moves because the text size, the window, or the text above it changes. Only a
scroll by hand shows or hides the tab bar: following leaves it, and the audio controls,
where they are. Scrolling by hand pauses following. Five seconds after the last touch while the audio plays, or when play
is pressed, the reader scrolls back. Each move is one native scroll every few seconds, so
following adds no work between verses. When the audio moves on to the next chapter, the reader opens it
and keeps following.

- **Times:** `assets/bible/audio-timings/<narrator>/<book>.biblejson` holds, for each
  chapter, when each verse starts, in seconds, by verse number (null for a verse with no
  time). `services/BibleAudioTimings.ts` reads them and finds the verse at the playback
  position. The player reports its position about once a second, so the mark is set to
  change half a second before each verse's time, which on average puts the change in the
  pause before the verse rather than after it starts.
- **English:** HelloAO publishes verse times for three of its four BSB narrators.
  `scripts/build-bible-audio-timings.mjs` keeps a chapter's times only when HelloAO's
  recording is the one the app plays and the verse numbers match the bundled text. That
  leaves out Leviticus 19 for all three, and one psalm each for two of them. Gilbert has no
  times.
- **Mandarin, Cantonese, and Spanish:** these recordings had no published times, so they
  were made by forced alignment
  ([Bible audio verse times](../operations/bible-audio-verse-times.md) has the steps, for
  a new narrator or language too): a speech model lines up the
  bundled text with each recording, and the start of each verse's first word is its time,
  corrected by the recording's pauses (`snap.py`). A start the aligner put at the end of
  the verse before, or in the pause after it, moves to where speech resumes. Any other
  start more than half a second from where speech resumes moves to the nearest such place
  within 1.5 s.
  `scripts/bible-audio-alignment/` holds the steps: `download.py` copies every recording as
  hosted (nothing is changed or re-uploaded), `align.py` aligns each chapter on a GPU
  (torchaudio's MMS_FA, with the Chinese as toneless pinyin or jyutping), `resnap.py`
  applies `snap.py` again to saved alignments without the speech model, and `finish.py`
  writes the app's files. `finish.py` gives a chapter no times if it failed to align, has
  the wrong number of verses, its starts don't increase, or verse 1 starts too late, and it
  records each recording's size and SHA-256 in
  `scripts/bible-audio-timing-sources/`, so a recording replaced later can be found and
  aligned again. The Cantonese narrator reads the CUV's notes aloud and the Mandarin
  narrator doesn't, so the notes are aligned as text for one and skipped for the other.
  `finish.py` also gives no time to the CUV's 66 verses that only say 見上節 ("see the verse
  before"), which the narrators skip. For a verse that opens with a few words and a colon,
  such as "Y dijo:", it keeps the aligner's start when the pause rule moved it more than
  0.5 s later (110 Spanish verses): the narrator reads the phrase straight on from the verse
  before and pauses after it.
- **Checks:** speech recognizers that don't share the aligner's model heard every chapter
  (`check_verse_times.py`, with SenseVoice for Chinese and Whisper for Spanish), and each
  verse's time was compared with when its first word was heard, if its first two were
  heard in order (#573). Each verse more than 1 s off was checked by ear.
  `scripts/bible-audio-alignment/corrections.json` holds the starts checked by ear: 22
  Mandarin, 56 Cantonese, and 14 Spanish. Two of the Cantonese confirm a start that was
  right, and 12 are the Hebrews 12 verses the recording leaves out. Of the verses whose
  first words were heard, 99.99% of 30,471 Mandarin, 99.77% of 27,747 Cantonese, and
  99.66% of 26,379 Spanish are within 0.3 s. The few still more than 1 s off are the
  recognizer's or the check's mistakes, such as matching a passage that repeats, as in
  Numbers 7, or deliberate, such as a verse read twice starting at its first reading.
  Before that, sampled chapters (`spot_check_chinese.py`, `spot_check_spanish.py`) chose the
  pause rule: in Cantonese it put 99.5–99.9% of 1,698 verses within 0.3 s, where an earlier
  rule had 95.5%.
- **Running them again:** a Python environment with `torch` and `torchaudio` 2.8, `numpy`,
  `pypinyin`, `ToJyutping`, and `imageio-ffmpeg` (and `funasr`, `faster-whisper`, and
  `transformers` for the checks). On a consumer GPU each chapter takes 3 to 5 seconds, so
  all 3,567 take about four hours, plus the downloads. Checking every verse takes another
  2 to 3 hours a narrator.

### 4.8 Picking Up Where the Listener Stopped (done)

After the app is closed and opened again, Play in the chapter the listener was hearing
starts where they stopped, not at 0:00, by itself, with no button or question
([#803](https://github.com/New-York-Chinese-Seventh-day-Adventist/sda-church-app/issues/803)).
The place is saved for the chapter and its recording, named by its narrator
(`getBibleAudioNarrator`), so the two CUV scripts share it and another narrator starts at
the beginning. It's saved every 5 seconds while the audio plays, and exactly when the
listener pauses, the sleep timer pauses it, the translation changes, or the app goes to
the background, from where it can be closed. Only one place is kept, in AsyncStorage
(`bible-audio-resume`), and it's forgotten when the chapter plays to its end or the reader
moves to another chapter, whether the listener chose it or the audio moved on to it. A
phone switched off while playing loses at most the last 5 seconds.
`services/BibleAudioResume.ts` keeps the place, and `BibleAudioSourceController.start`
starts there.
