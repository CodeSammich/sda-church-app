# Legal, Licensing, and Privacy

Last legal review: 2026-08-09. Facts about the app updated: 2026-11-01.

This document centralizes the project's licensing records, third-party source reviews,
privacy disclosures, branding restrictions, and legal disclaimer. It records engineering
decisions and public evidence; it is not legal advice or a guarantee that third-party
terms, ownership, or permissions will remain unchanged.

## Contents

- [Bible Sources and Licensing](#bible-sources-and-licensing)
- [Library Sources and Licensing](#library-sources-and-licensing)
- [Sabbath School Lessons](#sabbath-school-lessons)
- [English Hymnal Integration and Link Safety](#english-hymnal-integration-and-link-safety)
- [Chinese Hymnal Source and Link Safety](#chinese-hymnal-source-and-link-safety-rationale)
- [Hymnal Cover Images](#hymnal-cover-images)
- [Branding & Trademarks](#branding--trademarks)
- [Privacy Policy](#privacy-policy)
- [Legal Disclaimer](#legal-disclaimer)

---

## Bible Sources and Licensing

Every reader translation ships with the app, so the Bible opens with no network. The
build scripts got the text from three content services; the app doesn't request a
translation's text from any of them:

- [HelloAO](https://bible.helloao.org/) is the source of the English reader text (the
  BSB) and every translation's book list. `scripts/build-bundled-bibles.mjs` builds
  it from HelloAO's complete translation. HelloAO also supplies the BSB's English
  audio:
  each BSB chapter comes with HelloAO's narrator links, and the app offers each one
  as a narrator. The app's BSB files, built in October 2026, have four: three play from
  HelloAO's audio host (`audio.bible.helloao.org`) and one, Gilbert, from
  `openbible.com`. HelloAO has since dropped Gilbert, so the next rebuild leaves him out.
  HelloAO also publishes when each verse starts in its three recordings, and the
  app ships those times so the reader can mark the verse being read
  (`scripts/build-bible-audio-timings.mjs`, #561). HelloAO's
  [terms](https://bible.helloao.org/docs/) allow it: "Cache, store and download
  without expiry", and "AO Lab adds no restrictions". Since November 2026 HelloAO
  also hosts both Chinese Union Version recordings, Mandarin
  ([HelloAO's Bible API issue #112](https://github.com/HelloAOLab/bible-api/issues/112#issuecomment-6858082592)) and Cantonese (listed in [its API](https://bible.helloao.org/api/cmn_cuv/JHN/3.json)), with the
  church's verse times, and the app plays them from HelloAO first ([#749](https://github.com/New-York-Chinese-Seventh-day-Adventist/sda-church-app/issues/749)).
  HelloAO also hosts WordProject's Spanish recording of the Reina-Valera 1909 (listed
  in [its API](https://bible.helloao.org/api/spa_r09/JHN/3.json)), which the app plays
  from HelloAO first too ([#770](https://github.com/New-York-Chinese-Seventh-day-Adventist/sda-church-app/issues/770)). HelloAO has no verse times for it yet.
  HelloAO's Free Use Bible API also publishes a curated list of verses of the day
  (v1.16.0, [MIT License](https://github.com/HelloAOLab/bible-api/blob/main/LICENSE), "A
  curated list of well-known verses by AO Lab", per its
  [`available_datasets.json`](https://bible.helloao.org/api/available_datasets.json)).
  The app ships the list (`assets/verse-of-the-day`), not any verse text from it: the list
  holds references only, and the text comes from the Bibles the app already ships. The
  MIT License's notice is under [Open-source software notices](#open-source-software-notices)
  and in the app ([#858](https://github.com/New-York-Chinese-Seventh-day-Adventist/sda-church-app/issues/858)).
- [fetch(bible)](https://fetch.bible/) is the source of Reina-Valera 1909, bundled the
  same way from its public-domain `spa_rv`, whose normalized resource keeps the
  edition's translation footnotes. It's also the source of the original-language
  critical editions shown in the verse-detail popup, which ship with the app too, so
  no Bible text loads over the network.
- [WordProject](https://www.wordproject.org/) is the source of the Chinese Union
  Version: the public-domain 1919 text, from WordProject's Traditional Chinese download,
  checked verse by verse and shipped in Traditional and Simplified characters
  (`scripts/build-cuv-1919.mjs`). See
  [Chinese Union Version text](#chinese-union-version-text-1919).

The BSB is public domain (HelloAO lists it so, and Berean dedicated it in 2023), and so
is Reina-Valera 1909 (published 1909). The app no longer has the King James Version, which
it showed until 1.4.0: the KJV is public domain everywhere except the United Kingdom, where
the Crown's patent restricts publishing it, and the app is in the UK stores. The printed
bulletin's menu still offers the KJV for its verses, since it's printed in New York.

Chinese Union Version audio is streamed chapter by chapter from
[Audio Power](https://theaudiopower.org/translations/cuv/#nar1), which credits the
recordings to 基督徒团契 (Christian Fellowship). The app plays HelloAO's copies
first, then the church's copies on Adventist Connect, with Internet Archive and Audio
Power copies as the last fallbacks ([#749](https://github.com/New-York-Chinese-Seventh-day-Adventist/sda-church-app/issues/749)); the repository does not bundle
the recordings. All four serve the same recording, in files of the same size
([measured on #749](https://github.com/New-York-Chinese-Seventh-day-Adventist/sda-church-app/issues/749#issuecomment-7075320847)). Audio Power's owner
explicitly approved the church app's use, download, and self-hosting of these recordings in
[issue #134](https://github.com/New-York-Chinese-Seventh-day-Adventist/sda-church-app/issues/134#issuecomment-5274730608).

Cantonese audio for the same editions comes from WordProject, played from HelloAO's
copies first and then the church's copies on Adventist Connect, never from
WordProject's servers; see
[WordProject Cantonese audio](#wordproject-cantonese-audio). The Reina-Valera 1909
audio comes from WordProject too, played the same way: HelloAO's copy first, then the
church's; see
[WordProject Spanish audio](#wordproject-spanish-audio-reina-valera-1909).

### Chinese Union Version text (1919)

The app's Chinese Union Version is the **1919 text** (官話和合譯本), in its 神
edition. It's in the public domain: it was published in 1919, before 1929, so its US
copyright has expired. Wikisource marks its transcription `{{Pd/1923}}`.

**Why not the 1988 edition.** Until 1.4.0 the app showed the 1988 New Punctuation
edition (新標點和合本) from fetch(bible), which labels it public domain after
eBible.org. That edition adds modern punctuation, paragraphs, section headings, and
updated names to the 1919 text, and its publisher claims it: "© 1988, 1989, 1996
United Bible Societies", with the Hong Kong Bible Society as copyright agent. The
church asked the Hong Kong Bible Society for permission on October 26, 2026. It
replied the next day, pointing members to the Adventist Chinese Union Mission's
licensed app and the Society's online Bible, without granting permission, so the
app switched to the 1919 text. The full history is in
[#517](https://github.com/New-York-Chinese-Seventh-day-Adventist/sda-church-app/issues/517),
and the reply is in the church's IT Admin shared drive.

**Source.** The text is [WordProject's](https://www.wordproject.org/download/bibles/index.htm)
Traditional Chinese download (`big5_new.zip`). It is the 1919 text: the 1919
names (流便, 希底結), punctuation (、 ．), notes in 〔〕, spellings (他 for every
gender, 喫, 阿, 麼), no section headings, and the full-width space before each 神 that
means God. WordProject's [Disclaimer](https://www.wordproject.org/contact/new/disclaim.htm)
allows this: "you are allowed to adapt the data (text format only!) for your
purposes" (copies of its terms are in
[`docs/rights-records/wordproject-2026-09-30/`](rights-records/wordproject-2026-09-30/)).
Its Simplified Chinese download is a later edition (modern punctuation, 她), so the
app's Simplified text is converted from the Traditional with `opencc-js`, with the
few phrases it misreads fixed (`services/BibleSimplifiedFixes.json`).

**How it was checked.** WordProject's copy has copying errors: for example 撒都該
written into Old Testament names about 220 times, missing words, a verse of the next
chapter pasted onto Genesis 33:20, and private-use characters where its font lacked a
glyph. Every verse was compared with [Wikisource's transcription of the 1919
text](https://zh.wikisource.org/wiki/聖經_(和合本)). Where the two disagreed on
wording, the 1988 text, which keeps the 1919 wording almost everywhere, decided which
copy had the error; none of its text is used. A fourth copy, open-bibles', then checked
the result. The 517 reviewed fixes are in `scripts/cuv-1919-corrections.json`, and
`test/cuv-1919-witnesses.test.ts` checks every verse against Wikisource and open-bibles
on every test run. The method and results are in
[`docs/rights-records/cuv-1919-2026-10-27/`](rights-records/cuv-1919-2026-10-27/README.md).
Verse divisions follow the 1988 text and the BSB (3 John 1:15, Revelation 12:18),
with the 1919 words unchanged.

The reader credits it as "Public domain (1919). Text adapted from WordProject.", in the
app's language: in Traditional Chinese, "公有領域（1919）。經文取自 WordProject，並經校訂。"
(`getTranslationAttribution` in `services/BibleService.ts`, #807).
`scripts/build-cuv-1919.mjs` rebuilds it.

### Word-by-word English for the Chinese Union Version

The word-by-word editions (`cmn_cuv_eng`, `cmn_cu1_eng`, #935) put English under each word of the 1919 text above,
with the BSB's verse under each verse. The word pairs are this project's own work, made with an AI model from those
two public-domain texts. The recording is made with [Kokoro](https://huggingface.co/hexgrad/Kokoro-82M) (Apache-2.0):
the app ships none of the model, only when each word is said. Both are under this repository's license. The app labels
the English as machine translated, for learning English only. See
[Word-by-Word English](feature_designs/word_by_word_english.md#sources-and-licences).

### Audio Power permission scope

The permission covers **only Audio Power's own Chinese Union Version narration**. That
is all the app uses from Audio Power: its audio sources are limited to the Chinese Union
Version (`cmn_cuv`, `cmn_cu1`, and their word-by-word editions, which have the same text)
in `services/BibleAudioSources.ts`. The quoted permission
and its limits are recorded as text in
[issue #134](https://github.com/New-York-Chinese-Seventh-day-Adventist/sda-church-app/issues/134#issuecomment-5851783677).

Audio Power's site also carries **Spanish and English recordings that belong to
others**, so they are not Audio Power's to license and are **not covered**:

| Recording | Rights holder | Status |
| --- | --- | --- |
| KJV (Hosanna) | Believed to be Faith Comes By Hearing (Hosanna); unconfirmed | Believed free for non-commercial use; unconfirmed. See the Faith Comes By Hearing status below. |
| KJV (D. Wagner) | Unconfirmed | Audio Power once bought a commercial license; current status unconfirmed. |
| Spanish Reina-Valera 1909 | Unconfirmed | Reported as publicly available; unconfirmed. The recording's status is separate from the 1909 text. |

**Faith Comes By Hearing (FCBH), as of August 2026.** The church asked FCBH about
KJV and Reina-Valera 1909 audio, including the Hosanna KJV recording above. FCBH
replied that it **does not have KJV English or Reina-Valera 1909 Spanish audio**
filesets, nor the New Tibetan Bible or the public-domain Japanese translations
requested. Still open:

- Whether FCBH (Hosanna) owns the Hosanna KJV recording that Audio Power hosts, and
  whether the church may use it. FCBH's replies covered only its current catalog.
- Whether any FCBH audio may be downloaded and hosted on the church's own storage.
  FCBH said it would check.
- Redistributing FCBH audio through this public repository would need FCBH's
  separate approval. FCBH noted that an audio recording can carry its own copyright
  even when the Bible text is public domain.
- The church's application for FCBH API access was approved on September 30, 2026
  (see below).

### Bible Brain API license (Faith Comes By Hearing): planned, not in use

> [!NOTE]
> **Not in use.** The app does **not** use Bible Brain or any Faith Comes By Hearing
> content today. FCBH issued the church an API key on September 30, 2026. It's kept in
> the church's IT Admin shared drive, which only certain administrators can open, and
> nothing uses it yet. This section records the license terms, so any use of the key
> follows them. Plans for Bible audio and text in more languages, including a Cloudflare
> Worker designed to keep the key out of the app (on hold), are tracked in
> [#241](https://github.com/New-York-Chinese-Seventh-day-Adventist/sda-church-app/issues/241).

Using FCBH audio through its Bible Brain API (the Digital Bible Platform, DBP) would
mean agreeing to the [API License Agreement](https://www.faithcomesbyhearing.com/bible-brain/license)
(last modified April 15, 2021), which the key application requires. Its terms that
would affect this project, quoted from the agreement (not legal advice):

| Topic | The agreement says | What it would mean here |
| --- | --- | --- |
| Downloading and offline use | "No DBP Content may be downloaded or made available for offline use by any person or outside of DBP except for DBP Content that is accessible via the /download endpoint." | No hosting FCBH audio or text on church storage, no caching it in a proxy, and offline listening only for content offered through `/download`, unless FCBH grants specific permission. |
| Proxies | "You do not create a proxy distribution network for DBP Content (for instance, enabling other developers to use DBP Content or metadata via your servers or API instead of ours)." | A key-hiding proxy must serve only this app: forward only the specific requests the app needs, and never act as an open relay others could use. Whether even a private proxy is acceptable has been asked of FCBH. |
| The API key | "You may not share your API Key with any other person and may only use the API through your assigned API Key." | The key must never ship in the app or the repository. Keep it as a server-side secret. |
| Cost to users | "You enable your End Users to access DBP Content completely free of charge." | Matches the app, which must stay free anyway (see the [App stores](architecture.md#app-stores) rule). |
| Attribution | You must "conspicuously post all proprietary rights notices on all DBP Content and FCBH Marks that is/are made available through Your Application." | The app must display FCBH's copyright notice wherever it plays or shows FCBH content. |
| Copying by users | "Your Application shall not allow End Users to reproduce, copy, or replicate any DBP Content", apart from `/download` content. | No share-audio-file or export features for FCBH content. |
| Termination | FCBH "may immediately terminate or suspend this Agreement … at any time and for any reason". | FCBH audio must never be the only source for a feature; keep a fallback, as the CUV audio has. |

Any service that holds the key for the app must follow the proxy and caching terms
above, and must never be able to bill the church.
[#241](https://github.com/New-York-Chinese-Seventh-day-Adventist/sda-church-app/issues/241)
records the design built for that and why it's on hold.

Before the app uses or hosts any of these, get written confirmation from the
recording's rights holder and record it in #134 and in this section. Adding Spanish
and KJV audio, and the other routes to it, is tracked in
[#142](https://github.com/New-York-Chinese-Seventh-day-Adventist/sda-church-app/issues/142). Audio Power can
be reached at info@theaudiopower.com, the contact address on its website.

### WordProject Cantonese audio

[WordProject](https://www.wordproject.org/bibles/audio/13_cantonese/index.htm), a
registered name of the International Biblical Association (a nonprofit registered in
Macau), publishes a Cantonese audio Bible (廣東話) with every chapter of all 66 books.
Its [audio list](https://www.wordproject.org/bibles/audio/) labels it "Cantonese -
CUV". The app offers it as the Cantonese narrator, 粵語 (WordProject), for both
Chinese Union Version editions
([#353](https://github.com/New-York-Chinese-Seventh-day-Adventist/sda-church-app/issues/353)).

**The basis is WordProject's published terms.** Audio Power's recordings are used on
the strength of its owner's email, because Audio Power's site says nothing about apps.
WordProject's terms speak to apps directly, and its book pages invite downloading, so
the church relies on those terms rather than a separate permission. Quoted from its
[Disclaimer](https://www.wordproject.org/contact/new/disclaim.htm),
[Copyrights](https://www.wordproject.org/contact/new/copyrights.htm) page, and
Cantonese book pages, as read on September 30, 2026 (not legal advice):

| Topic | WordProject says | What it means here |
| --- | --- | --- |
| Use in apps | "You are ONLY allowed to use the audio files for non-profit evangelization (without in APP ads or for-sale APPs)." | Allowed while the app stays free and without ads, which it must anyway (see the [App stores](architecture.md#app-stores) rule). |
| Nonprofit only | "All available audio is copyrighted and its use is allowed for NON-PROFIT only - (evangelization/education)." | The church is a nonprofit, and the app sells nothing. |
| Downloading | Each book page: "右鍵單擊本頁末尾的“Zip_”，然後“鏈接另存為”以下載整本書。" ("Right-click 'Zip_' at the end of this page, then 'Save link as', to download the whole book.") | The church downloaded each book once, from these zips. |
| WordProject's servers | "If you wish to link to our audio, you are obliged to tell us and get our approval." and "DO NOT make a Bible web site or APP and link the whole audio Bible (or Bibles) to our servers." | The app plays HelloAO's copies of the Cantonese and Spanish recordings, then the church's ([#749](https://github.com/New-York-Chinese-Seventh-day-Adventist/sda-church-app/issues/749), [#770](https://github.com/New-York-Chinese-Seventh-day-Adventist/sda-church-app/issues/770)). It must never link to WordProject's servers, even as a fallback, without WordProject's written approval. |
| Changing the audio | "you are allowed to adapt the data (text format only!) for your purposes but NOT the audio files." | Host the files exactly as downloaded: no re-encoding, trimming, joining, volume changes, or tag edits. Only the file names change, so that each chapter's name is unique. |
| Credit | Not specified. The Copyrights page asks sites to "place a link to our website and our audio APP". | The narrator is named 粵語 (WordProject). While it's selected, each chapter shows a credit that links to WordProject's Cantonese page, which offers its app. |

**Who owns the recordings is unknown.** WordProject warns that a breach "may result
in prosecution by respective owners", so some of what it publishes belongs to others.
The files suggest several sources:

- The New Testament files are tagged "Cantonese Bible", most with a comment from
  赞美诗网 (zanmeishi.com).
- Exodus is also tagged "Cantonese Bible". The rest of the Old Testament is tagged
  "Cantonese Holy Bible".
- Most files are 16 kbps, but 1 and 2 Samuel and 1 Kings are 32 to 40 kbps, and two
  chapters of 2 Samuel carry a "www.NextUp.com" tag.

WordProject's Copyrights page explains its stance. It publishes the Bible "in good
faith claiming the right of fair use for non-profit and educational purposes and public
benefit", and it accepts narrations from people who "narrate the Bible in your own
language and place it in the public domain". So WordProject means its recordings to be
shared freely for non-profit use, but it doesn't claim a license from each recording's
owner.

The church relies on WordProject's terms as the publisher. If a rights holder objects,
remove the recording, or the books concerned, promptly and record why here.

**Notice to WordProject (September 30, 2026).** The church wrote to both addresses
WordProject publishes: wp@abiblica.org on its
[contact page](https://www.wordproject.org/contact/new/index.htm), and
js@wordproject.org in its Disclaimer. The notice described the plan above and offered
to change course if WordProject objects. It asked:

- who holds the rights, and whether to contact anyone else;
- which Chinese text is read (labeled the CUV, but not yet confirmed by listening),
  and whether one reader reads both testaments;
- whether a higher-quality version exists;
- how WordProject would like the recordings credited.

Record the reply in #353 and here. Copies of the pages quoted above, as retrieved on
September 30, 2026, are in
[rights-records/wordproject-2026-09-30](rights-records/wordproject-2026-09-30/README.md),
in case the pages change. Keep a copy of the notice in the church's IT Admin shared
drive, with the other rights records.

**Hosting and privacy.** The church's copies are in its Adventist Connect media
library, like the Mandarin CUV recordings (see
[Adventist Connect media hosting](operations/adventist-connect-media.md)). The
repository doesn't bundle them. The app contacts no new service, so the privacy
policy doesn't change.

**HelloAO's copies (November 2026).** HelloAO's Free Use Bible API added both CUV
recordings, with the church's verse times, after the church asked: the Mandarin on
2026-11-13 ([HelloAO's Bible API issue #112](https://github.com/HelloAOLab/bible-api/issues/112#issuecomment-6858082592)), and the Cantonese soon after
(listed in [its API](https://bible.helloao.org/api/cmn_cuv/JHN/3.json)). In the same comment HelloAO wrote that it had asked
WordProject about its audio and hadn't heard back. HelloAO's copies are on HelloAO's
servers, not WordProject's, and they appear to be the church's files: on 2026-11-22,
all 1,189 chapters of both recordings on HelloAO had the size the app expects, and the
five chapters of each compared matched byte for byte ([measured on #749](https://github.com/New-York-Chinese-Seventh-day-Adventist/sda-church-app/issues/749#issuecomment-7075320847)). The app plays HelloAO's copies first, and the church's
if HelloAO fails ([#749](https://github.com/New-York-Chinese-Seventh-day-Adventist/sda-church-app/issues/749)). If WordProject objects to HelloAO's copy, or
HelloAO removes it, take HelloAO out of `getCantoneseCuvChapterUrls` in
`services/BibleAudioSources.ts`.

### WordProject Spanish audio (Reina-Valera 1909)

[WordProject's Spanish audio Bible](https://www.wordproject.org/bibles/audio/06_spanish/index.htm)
reads the Reina-Valera 1909, the edition the app shows. The app offers it as the RVR09
narrator, named WordProject
([#142](https://github.com/New-York-Chinese-Seventh-day-Adventist/sda-church-app/issues/142)). The terms and what they require are the same as for the
Cantonese recording above. Its Spanish book pages also invite downloading: "Haga clic
derecho en 'zip' en la parte inferior de la página y 'guardar enlace como' para
descargar el libro completo." ("Right-click 'zip' at the bottom of the page and 'save
link as' to download the whole book.") So the church downloaded the book zips once,
hosts unmodified copies on Adventist Connect, never links to WordProject's servers, and
credits WordProject with a link to its Spanish page.

**HelloAO's copy (November 2026).** HelloAO's Free Use Bible API added the Spanish
recording too. On 2026-11-23 HelloAO wrote that WordProject still hadn't responded,
and that it now hosts audio for many translations, `spa_r09` among them
([HelloAO's Bible API issue #112](https://github.com/HelloAOLab/bible-api/issues/112#issuecomment-7105481721)).
It's on HelloAO's servers, not WordProject's, and it's the same files as the church's
copies, WordProject's unchanged: the same day, all 1,189 chapters on HelloAO had the
size the app expects, and five chapters from each Testament matched the church's copies
byte for byte ([measured on #770](https://github.com/New-York-Chinese-Seventh-day-Adventist/sda-church-app/issues/770#issuecomment-7121832434)).
The app plays HelloAO's copy first, and the church's if HelloAO fails ([#770](https://github.com/New-York-Chinese-Seventh-day-Adventist/sda-church-app/issues/770)). The app
uses its own bundled verse times, as for every recording; HelloAO has none for this one
yet. HelloAO is already one of the
app's services, so the privacy policy doesn't change. If WordProject objects to
HelloAO's copy, or HelloAO removes it, take HelloAO out of `getRv1909ChapterLinks` in
`services/BibleAudioSources.ts`.

**No one claims the recording.** No file has a copyright, owner, or publisher tag,
and WordProject's Spanish pages name no narrator or rights holder. 1,178 chapters are
tagged album "El Antiguo/Nuevo Testamento, Antigua Version Reina-Valera de 1909",
artist "La Biblia", year 2010.

**11 chapters have incorrect tags.** They came from other sources, but each was
checked by listening against the 1909 text in the app on October 1, 2026, and all 11
read the Reina-Valera 1909:

| Chapter | Album tag | Artist tag | Year tag |
| --- | --- | --- | --- |
| Judges 1–2 | Antiguo Testamento | La Biblia Sagrada | (none) |
| Judges 3–9 | Antiguo Testamento | Biblia | (none) |
| 2 Kings 5 | El Antiguo Testamento #1 | Spanish Bible RV1960 | 1960 |
| Proverbs 16 | Antigo Testamiento | La Biblia | (none) |

2 Kings 5 is tagged as the 1960 revision but reads the 1909 text (verse 1: "gran
varón… salvamento"). The tags are left as they are: WordProject's terms don't allow
changing the audio files, and the app doesn't read the tags. Details are in
[#142](https://github.com/New-York-Chinese-Seventh-day-Adventist/sda-church-app/issues/142).

### WordProject audio in other languages: backups only

The church keeps backup copies, which the app doesn't use, of WordProject's audio
Bibles in languages people have asked for
([#241](https://github.com/New-York-Chinese-Seventh-day-Adventist/sda-church-app/issues/241)). They're in the church's Google Drive, not this repository. Before
the app uses one, give it a section like the two above.

Their rights were checked on September 30 and October 1, 2026, by reading every file's
tags and WordProject's page for each language. A recording is kept only if no file or
page names someone else as its owner:

| Language | Issue | What the files and pages say | Kept |
| --- | --- | --- | --- |
| Russian | [#346](https://github.com/New-York-Chinese-Seventh-day-Adventist/sda-church-app/issues/346) | Nearly every file's copyright tag says "free", with www.wordproject.org as its web address. Nothing names a rights holder. | Yes, all 1,189 chapters |
| Ukrainian | [#347](https://github.com/New-York-Chinese-Seventh-day-Adventist/sda-church-app/issues/347) | Every file credits www.blagovestnik.org, the studio that recorded it in 2005 and 2006. Its [Ukrainian audio Bible page](http://www.blagovestnik.org/ukraine/ukraine.htm) says: "Всі матеріали, підготовлені в студії, розповсюджуються без якихось обмежень і вільно доступні в інтернеті." ("All materials prepared in the studio are distributed without any restrictions and are freely available on the internet.") | Yes, all chapters; Joel has four chapters, as in Ukrainian Bibles |
| Bengali | [#348](https://github.com/New-York-Chinese-Seventh-day-Adventist/sda-church-app/issues/348) | Nothing names a rights holder. | Yes, 1,182 chapters; 7 are missing on WordProject too (1 Samuel 27–29, 1 Chronicles 18, 2 Chronicles 16–17, Jonah 1) |
| Japanese | [#161](https://github.com/New-York-Chinese-Seventh-day-Adventist/sda-church-app/issues/161) | Nothing names a rights holder. Which translation it reads hasn't been checked. | Yes, all 1,189 chapters |
| Arabic | [#349](https://github.com/New-York-Chinese-Seventh-day-Adventist/sda-church-app/issues/349) | The files mix sources, and two name rights holders: Joshua 6 is tagged as a Family Radio Bible study, "Copyright © 2004 Family Stations", and Colossians 4 is tagged "Arabic Bible Outreach Ministry". | No: needs another source or the owners' permission |
| English (KJV) | [#142](https://github.com/New-York-Chinese-Seventh-day-Adventist/sda-church-app/issues/142) | Every file sampled is tagged "© 2010 by Intellectual Reserve, Inc. All rights reserved." (Alexander Scourby's narration). | No: needs Intellectual Reserve's permission |

"Nothing names a rights holder" doesn't make a recording public domain. WordProject
says all its audio is copyrighted and that breaches "may result in prosecution by
respective owners". It means no owner has reserved rights beyond WordProject's terms,
which the church relies on, as for the Cantonese and Spanish recordings. If an owner
comes forward, follow their terms. WordProject has no Haitian Creole
([#345](https://github.com/New-York-Chinese-Seventh-day-Adventist/sda-church-app/issues/345)) or Tibetan ([#150](https://github.com/New-York-Chinese-Seventh-day-Adventist/sda-church-app/issues/150)) audio.

**HelloAO first.** A new language starts from what HelloAO has, and the church's
own copies are only a short-term fallback, if a launch is an emergency ([#241](https://github.com/New-York-Chinese-Seventh-day-Adventist/sda-church-app/issues/241)). On
2026-11-23 HelloAO's [chapter API](https://bible.helloao.org/docs/) served
WordProject's recordings for Russian, Japanese, Arabic and English (KJV) among these,
and for Korean and German, none with verse times ([#769](https://github.com/New-York-Chinese-Seventh-day-Adventist/sda-church-app/issues/769)). HelloAO hosting a recording
doesn't change its rights. The table above still applies, so the Arabic needs another
source or its owners' permission, the KJV needs Intellectual Reserve's, and
WordProject hasn't yet answered HelloAO about its recordings ([#769](https://github.com/New-York-Chinese-Seventh-day-Adventist/sda-church-app/issues/769)).

Dated copies of WordProject's pages for these languages and for Spanish are in
[rights-records/audio-sources-2026-10-01](rights-records/audio-sources-2026-10-01/README.md),
with [a summary of every file's tags](rights-records/audio-sources-2026-10-01/tag-summaries.md)
for each language.
Blagovestnik's pages include a personal email address, so their copies are in the
church's IT Admin shared drive instead. The statement above was retrieved from
http://www.blagovestnik.org/ukraine/ukraine.htm on October 1, 2026, when the page's
SHA-256 was `ee452da37125959f162b56ce55259091cdc61564a2653343440b15fdffc79413`.

### Bible audio downloaded to listen offline

On a phone, a member can download the audio of a book, a section such as the Gospels, a
Testament, or the whole Bible, for one narrator, to listen with no connection
([#556](https://github.com/New-York-Chinese-Seventh-day-Adventist/sda-church-app/issues/556)).
The files stay on the member's own phone, unchanged, until they delete them. The app
downloads only what it already streams, from where it streams it, and offers no way to
share or export a file. What each source allows:

| Recording | Source | Offline downloads |
| --- | --- | --- |
| Mandarin (Chinese Union Version) | Audio Power, from HelloAO's and the church's copies | Its owner approved the church app's use, download, and self-hosting of the recordings ([#134](https://github.com/New-York-Chinese-Seventh-day-Adventist/sda-church-app/issues/134#issuecomment-5274730608)), and HelloAO's terms allow downloads. HelloAO's copy comes first, then the church's, then the Internet Archive's and Audio Power's, which are the same files. |
| Cantonese (Chinese Union Version) | WordProject, from HelloAO's and the church's copies | Its book pages invite downloading a whole book (see [WordProject Cantonese audio](#wordproject-cantonese-audio)). HelloAO's copy comes first, then the church's, never WordProject's servers, and the files are kept exactly as hosted. |
| Mandarin and English, word by word | The church's own recording, from its copy | The church made it with computer voices from public-domain texts (see above), so it needs no one's permission ([#935](https://github.com/New-York-Chinese-Seventh-day-Adventist/sda-church-app/issues/935)). |
| Spanish (Reina-Valera 1909) | WordProject, from HelloAO's and the church's copies | As for Cantonese: HelloAO's copy comes first, then the church's ([#770](https://github.com/New-York-Chinese-Seventh-day-Adventist/sda-church-app/issues/770)). |
| English (BSB): Souer, Hays, and David | HelloAO | HelloAO's [terms](https://bible.helloao.org/docs/): "Cache, store and download without expiry", and "AO Lab adds no restrictions". Gilbert's recordings, on openbible.com, aren't offered. |
| Anything from Bible Brain later ([#241](https://github.com/New-York-Chinese-Seventh-day-Adventist/sda-church-app/issues/241)) | Faith Comes By Hearing | Only content from its `/download` endpoint may be offered offline (see [Bible Brain API license](#bible-brain-api-license-faith-comes-by-hearing-planned-not-in-use)). |

Downloading contacts no service the app doesn't already stream from, so the services the
privacy policy names don't change; its storage section says downloaded audio stays on
the phone until it's deleted. The English recordings are bigger, about 5.5 GB for
Souer's whole Bible: smaller copies would mean re-encoding them and hosting the church's
own, which only public-domain recordings allow. Check each narrator's status before
doing that. Where the files live, and how they're kept out of backups, is in
[What the app keeps on the phone](feature_designs/on_device_storage.md#bible-audio-downloaded-to-listen-offline).

### “Free to access” doesn't necessarily mean “public domain”

fetch(bible) provides an open CDN with no API key, usage fee, request quota, or
provider-imposed caching limit. That permission applies to access to the
fetch(bible) service; it does **not** erase or replace the license of each work
distributed through the service. fetch(bible explicitly states that consumers
must follow the terms of each individual Bible resource. See its
[official access and licensing explanation](https://fetch.bible/access/#no-limits-from-us).
Some of those works are in the public domain, such as the Reina-Valera 1909 text
above. Others carry their own licenses or claims: the critical editions below are CC BY
4.0, and the publisher of the 1988 CUV that fetch(bible) labels public domain claims
copyright (see [Chinese Union Version text](#chinese-union-version-text-1919)).

The app ships these open critical editions in `assets/bible/original`, built by
`scripts/build-bundled-bibles.mjs`:

| Testament | fetch(bible) ID | Edition | License and source |
| --- | --- | --- | --- |
| Old Testament | `hbo_sr` | Solid Rock Hebrew Bible | [CC BY 4.0; Stephen L. Brown, editor](https://github.com/jjmccollum/solid-rock-hb#license-and-citation) |
| New Testament | `grc_sr` | Statistical Restoration Greek New Testament | [CC BY 4.0; Alan Bunning / Center for New Testament Restoration](https://github.com/Center-for-New-Testament-Restoration/SR#license) |

[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) is an open and free
license. It permits copying, redistribution, adaptation, and commercial use
without a fee or separate permission. It is **not condition-free** and it is
not the same as a public-domain dedication. Users of the material must:

1. give appropriate credit to the creator and designated attribution parties;
2. link to the CC BY 4.0 license;
3. indicate whether the material was changed; and
4. avoid imposing legal or technological restrictions that prevent recipients
   from exercising the rights granted by the license.

Because the app ships copies, the church distributes these works and must meet those
conditions. The verse-detail popup shows each verse with its edition, linked to the
edition's source, its editor, and the license, linked to CC BY 4.0. The bundled files
are fetch(bible)'s books with their text and notes unchanged; only its book-name field
is left out. For display, `BibleService.fetchOriginalLanguageVerse` omits the separate note
objects in fetch(bible's plain-text payload and collapses source layout
whitespace; the returned biblical character strings and textual sigla are
otherwise displayed as provided. This formatting disclosure, the attribution,
the edition source links above, and the CC BY 4.0 link must be retained. Any
future replacement of either edition requires a fresh review of that resource's
individual license; fetch(bible's free service access alone is not sufficient
evidence that a replacement work may be redistributed.

The licenses for the bundled Greek and Hebrew fonts are separate from the
licenses for the biblical text. Font sources and exact terms are documented in
[assets/fonts/README.md](../assets/fonts/README.md).

---

## Library Sources and Licensing

The Library is a curated catalog, not a web search. It links to each book's source;
the app doesn't bundle book text. Where a book has a listed Spanish or Chinese edition, Spanish
or Chinese readers see and open that edition instead; each has its own row below. The only document the church hosts is the Sabbath
Encouragement PDF, served with the web app. The content policy, catalog, and
research queue are in [Christian Library](feature_designs/christian_library.md). A
work may be copied into the app only when the exact edition, including any
translation, is public domain where the app is distributed, a stable source records
its rights status, and the required attribution can be kept. When in doubt, the work
is linked, not copied.

| Source | What the app uses | Rights basis |
| --- | --- | --- |
| **Ellen G. White writings** (EGW Writings, `egwwritings.org`) | Links that open each book directly in the app language's official edition, English or Spanish (Chinese readers open her books in the Chinese Union Mission's reader, in the next row), and small cover thumbnails from `a.egwwritings.org`. *The Story of Jesus* opens in English, or for Spanish readers as the official Spanish edition, *Cristo Nuestro Salvador* (`text.egwwritings.org/read/1747.3`), whose chapters match it one for one | The Ellen G. White Estate holds the rights to its editions, translations, website, and app content. The app only links to the official reader and never copies the text. Using the thumbnails to identify books that lead to their official editions is a fair-use assessment, not an express license. |
| **Chinese Union Mission** (`read.sdabible.org`, `api.sdabible.org`, `cms.sdabible.site`) | For Chinese readers only: links that open Ellen G. White's Chinese editions, one for both scripts, and 14 other Chinese books the church's leaders chose (#554) in the online reader of the Mission's SDA Bible app, in the app's script (English and Spanish readers open seven of those in their free originals instead; see the Amazing Facts and Christian Classics Ethereal Library rows); the Explore tab's link to that app (its App Store page on iPhone and iPad, the online reader elsewhere); and cover thumbnails for those books, from `read.sdabible.org` and, for hers, from the Mission's public catalog. | The app only links to the Mission's reader and never copies its text or covers into the app; the Mission's editions keep their own rights. The thumbnails get the same limited navigational use as the EGW covers: they identify books that lead to the Mission's own copies. Image URLs are checked against the Mission's hosts. A courtesy request to the Mission about these links and covers is tracked in #563. |
| **Amazing Facts** (`amazingfacts.org`) | For English and Spanish readers, six of the Chinese Union Mission books above in the original English and in Amazing Facts' Spanish: Joe Crews, *The Last Night on Earth* and *Remember Lot's Wife*; W. S. Jesske, *Deathwatch in Siberia*; Dennis Crews, *Baptized Paganism*, all from its Free Book Library (`amazingfacts.org/study/free-books/…`, `amazingfacts.org/es/estudiar/biblioteca-de-libros-gratuitos/…`); and two *Inside Report* articles by Doug Batchelor, *The Bible and Evolution* and *Am I a Pharisee … or a Publican?* (`amazingfacts.org/news-events/inside-report/…`, `amazingfacts.org/es/noticias-y-eventos/informe-interno/…`). The second's page credits only Amazing Facts; it's in his own voice, and its Chinese cover credits him | Amazing Facts publishes them free to read on its own website, in both languages, and they keep their rights. The app only links to its pages and never copies the text. Checked 2026-11-10 (#703). |
| **Adventist pioneer books on EGW Writings** | A link to Uriah Smith, *Daniel and the Revelation*, 1897 edition (`text.egwwritings.org/read/12861.1`) | Published in 1897, so public domain in the U.S. The app only links to it. Later revisions, such as the 1944 *The Prophecies of Daniel and the Revelation*, are still copyrighted and must not be substituted. |
| **Adventist Pioneer Library translation on EGW Writings** | For Spanish readers, J. N. Andrews, *Historia del Sábado* (`text.egwwritings.org/read/14404.2`), in place of the English *History of the Sabbath* | A 2020 Spanish translation of the 1873 edition by Rolando Itin, © Adventist Pioneer Library, published on EGW Writings; its credits page names the 1873 original. The translation is copyrighted, so the app only links to it. |
| **Project Gutenberg** (`gutenberg.org`) | Links to seven works: Joseph Bates, *The Seventh Day Sabbath, a Perpetual Sign* (1847); J. N. Andrews, *History of the Sabbath and First Day of the Week* (1873); Uriah Smith, *The State of the Dead and the Destiny of the Wicked* (1873); John Bunyan, *The Pilgrim's Progress* (1678); Andrew Murray, *Humility* (1895); John Foxe, *Fox's Book of Martyrs* (an abridged 19th-century American edition); Jesse Lyman Hurlbut, *Hurlbut's Life of Christ for Young and Old* (1915, ebook 40460) | Each record is explicitly marked public domain in the U.S. |
| **Chapel Library** (`chapellibrary.org`) | For Spanish readers, *El progreso del peregrino para todos (condensado)*, Chapel Library's abridged Spanish edition of John Bunyan's *The Pilgrim's Progress*, as its own free PDF (`chapellibrary.org/pdf/books/ppfes.pdf`) | © 2015 Chapel Library. Its notice grants express permission to reproduce it by any means, as long as no more than a nominal cost is charged and the notice and the rest of its page are kept. The app only links to Chapel Library's own copy, which carries the notice. The PDF calls itself "cuidadosamente abreviada" (carefully abridged), so its title says *condensado*. Checked 2026-09-30. |
| **Internet Archive** (`archive.org`) | Links to five scans: Richard Sibbes, *The Bruised Reed* (1630), in the 1838 London edition by Pickering, which also contains *A Fountain Sealed* and *A Description of Christ* (`archive.org/details/bwb_C0-AVW-616`); Andrew Murray, *Abide in Christ* (1882), in the 1895 Revell edition (Chicago, New York, Toronto), microfilmed from the National Library of Canada's copy (`archive.org/details/cihm_11323`); Jesse Lyman Hurlbut, *Story of the Bible Told for Young and Old* (1904), in the 1905 Philadelphia edition by H. W. B. Conrad, a Library of Congress copyright-deposit copy (`archive.org/details/mothersstoryofbi00hurl`); Mrs. Howard Taylor, *Pastor Hsi: One of China's Christians*, the 1903 first edition (London, Morgan & Scott and the China Inland Mission), from Cornell (`archive.org/details/cu31924023085875`); and Dr. and Mrs. Howard Taylor, *Hudson Taylor in Early Years: The Growth of a Soul*, the 1911 London edition by Morgan & Scott, from Princeton (`archive.org/details/hudsontaylorinea00unse_0`) | Sibbes and Murray checked 2026-09-27, the other three 2026-10-01, under [Internet Archive sources](#internet-archive-sources). The scanned title pages read 1838, 1895, 1905 (with the 1904 copyright), 1903, and 1911. The only later material is the 1838 editor's preface and the publishers' own lists of books from the same years. All five scans are openly downloadable rather than lend-only. The Library of Congress states it is unaware of any copyright restrictions on the Hurlbut copy, and Cornell states there are no known U.S. restrictions on its *Pastor Hsi*. Don't substitute these records: `abideinchristtho0000murr` (a 2013 reprint catalogued as 1880), Hurlbut's 1932 and later revisions (lend-only and still copyrighted), the later abridged *Pastor Hsi* editions, and `hudsontaylorin00tayl` (a 1912 New York printing catalogued as 1911 London). |
| **Christian Classics Ethereal Library** (`ccel.org`) | For English and Spanish readers, *The Kneeling Christian* by "An Unknown Christian" (`www.ccel.org/ccel/unknown/kneeling.html`), one of the Chinese Union Mission books above, in English | Its first printing is undated, and no library record of it was found (searched 2026-11-10). The only date in its text is August 1921, when it quotes Thomas Edison, and its author began publishing in 1921; it was his second book, written "sometime between the 1920s and the early 1930s" ([Wikipedia](https://en.wikipedia.org/wiki/The_Kneeling_Christian)). So it's almost certainly from the 1920s, and works published before 1931 are [public domain in the U.S.](https://guides.library.cornell.edu/copyright/publicdomain) as of 2026, but that isn't confirmed. The maintainer chose to link it anyway (#703): the app only links to CCEL's copy and never copies the text, and CCEL's record names no edition. A dated record of a printing before 1931 would confirm it; if the first printing turns out to be 1931 or later, take the link out. |
| **HathiTrust** (`babel.hathitrust.org`) | For Chinese readers (Traditional and Simplified), 天路歷程 in place of the English *The Pilgrim's Progress*: the 1869 Mandarin (官話) edition of William C. Burns's translation of Part 1, Shanghai, American Presbyterian Mission Press (美華書館), printed in traditional characters, from the University of California's copy (`babel.hathitrust.org/cgi/pt?id=uc1.b3399258`) | Checked 2026-10-01. The scanned title page reads 同治八年 / 耶穌降世一千八百六十九年 (1869), so both the original and the translation are public domain in the U.S. HathiTrust's record (catalog 006287510) shows the volume as public domain (`pd`) and in full view, and the [external dependency monitor](operations/external-dependency-monitor.md) rechecks that daily. The app only links to HathiTrust's page viewer. Burns's 1853 classical (文理) version and later Chinese translations, such as the 1936 聖遊記, were not used. |
| **The church's own copy** (`app.nyccsda.org/library/`) | *Sabbath Encouragement* (安息日勉言), the Chinese PDF the Brooklyn bulletin also uses, and an English PDF of the same readings, from `public/library/` | A compilation of Bible verses and Ellen G. White quotations, edited and shared freely by churches in China, who treat it as free of copyright. That comes secondhand, through the pastor ([#248](https://github.com/New-York-Chinese-Seventh-day-Adventist/sda-church-app/issues/248#issuecomment-5852167793)); see [Sabbath Encouragement](operations/sabbath-encouragement-copyright.md). |

Each source falls back to the app's own original, text-free cover art if its
thumbnail can't load. That art was generated for this app without using the official
covers as input or reference.

The covers of the other library books are the app's own designs too: typographic
covers in the style of old cloth bindings, drawn from scratch by
[`scripts/generate-library-covers.py`](../scripts/generate-library-covers.py) with fonts
under the SIL Open Font License. None reproduces a publisher's cover. The Spanish
editions, and the Chinese edition of *The Pilgrim's Progress*, get their own versions
of the same covers.

### Internet Archive sources

The Internet Archive holds both public-domain scans, which anyone can download, and
in-copyright books, which it only lends. An old book's text can also be public domain
while a later edition of it isn't, because an introduction, notes, modernized wording,
or a translation carries its own copyright. So each Internet Archive item is checked
on its own before the library links to it:

1. **Read the scan's title page, not just the catalog record.** Catalog dates can be
   wrong: an *Abide in Christ* record dated 1880 is really a 2013 large-print reprint.
   The scanned edition itself must be from before 1928, the catalog's cutoff, and the
   entry records it as `editionYear`.
2. **Look for later additions.** Skip the scan if it adds an introduction, notes,
   illustrations, or a translation from after the cutoff.
3. **Check that it's openly downloadable.** Skip items that are access-restricted or
   in a lending collection (`inlibrary`, `printdisabled`, `lendinglibrary`); those are
   under copyright.
4. **Record what was checked** in the table above: the edition, publisher, identifier,
   and date.

The [external dependency monitor](operations/external-dependency-monitor.md) rechecks
every linked scan daily and fails if one becomes restricted, lend-only, or dated after
the cutoff.

### Before copying any book into the app

Linking is the current design. Copying text into an in-app reader, or storing it for
offline reading, needs more care:

- **Project Gutenberg texts.** The underlying works are public domain in the U.S., but
  Project Gutenberg's files carry its trademark and license. Either keep the Project
  Gutenberg license header and follow its terms, or remove every reference to Project
  Gutenberg and treat the result as a plain public-domain text. Decide which before
  building the reader. Tracked in
  [#166](https://github.com/New-York-Chinese-Seventh-day-Adventist/sda-church-app/issues/166)
  and [#238](https://github.com/New-York-Chinese-Seventh-day-Adventist/sda-church-app/issues/238).
- **Ellen G. White texts.** Although many original English works are old, the White
  Estate's editions and every translation are its own. Don't copy or cache EGW text,
  including the Chinese and Spanish editions, without the Estate's permission. Keep
  linking to the official reader.
- **Modern books.** Works such as C. S. Lewis's and other 20th-century authors' are
  likely still under copyright and need permission or an official link. Candidates
  are tracked in
  [#171](https://github.com/New-York-Chinese-Seventh-day-Adventist/sda-church-app/issues/171)
  (C. S. Lewis) and
  [#149](https://github.com/New-York-Chinese-Seventh-day-Adventist/sda-church-app/issues/149)
  (marriage preparation resources).
- **Chinese Adventist authors.** Only pre-1928 editions with a verified record are
  candidates for copying; later works need the publisher's or estate's permission.
  See the research queue in [Christian Library](feature_designs/christian_library.md).

---

## Sabbath School Lessons

The Sabbath School screen opens this week's lessons from Adventech, which publishes the
Sabbath School app and its lesson catalog (`sabbath-school.adventech.io`). The adult
lesson opens in Adventech's web reader. For each children's age group, the app looks up
this week's lesson PDF in Adventech's public catalog, and opens the age group's Alive in
Jesus website when it finds none
([design](feature_designs/sabbath_school_lessons.md)). The weekly bulletin, in the app
and on paper, names the adult lesson the class discusses, by its number and title from
the same public catalog, with a link to the reader (#558); no lesson text is copied.
The screen also opens the week's mission video (#508): Adventist Mission's page of
weekly videos, or, for Chinese readers, CHTV's Mandarin version on YouTube.

| Source | What the app uses | Rights basis |
| --- | --- | --- |
| **Adventech** (`sabbath-school.adventech.io`; PDFs from `sabbath-school-pdf.adventech.io` and `sabbath-school-resources-media.adventech.io`) | A link to the adult lesson reader. For children, the public catalog, to find this week's lesson, and the official lesson PDF. On a phone, the person's own phone downloads the PDF, keeps it in the app's cache for that week, and opens it in the phone's own PDF viewer, so opening it again is instant ([#529](https://github.com/New-York-Chinese-Seventh-day-Adventist/sda-church-app/issues/529)). A lesson downloads only when the person taps it. | The lessons are © General Conference of Seventh-day Adventists®, all rights reserved. [Adventech's lesson repository](https://github.com/Adventech/sabbath-school-lessons#copyright) says that no part of the adult guide may be "edited, altered, modified, adapted, translated, re-produced, or published" without the General Conference's prior written authorization. We found no separate public statement for the children's lessons, so they're treated the same way. The app doesn't alter, translate, or republish any lesson. The phone downloads the official, unmodified file from Adventech's own hosts, as a browser would, and keeps it only in its cache. This is an engineering assessment, not an express license. |
| **Adventist Mission** (`adventistmission.org`) | A link to its Mission Spotlight page, where this quarter's weekly mission videos play: the Spanish edition for Spanish readers, the English one otherwise, and Chinese readers whose phone hasn't found CHTV's version. | Linking only. The videos play on Adventist Mission's own page; the app doesn't copy, download, or re-host them. |
| **CHTV 希望電視台** (Chinese Hope TV, on `youtube.com`) | For Chinese readers, the week's Mission Spotlight in Mandarin, which CHTV posts to its YouTube channel as 聖工剪影. The phone reads the channel's public feed to find the video, and keeps the newest one's ID, date, and story title so it can offer that one until the next is found. | Linking only. The video opens in the YouTube app or browser, under YouTube's terms and CHTV's rights; the app shows only the date and story title, and doesn't copy, download, or embed the video. |

Rules for this feature:

- Download only from the two official PDF hosts, over HTTPS. `officialPdf()` in
  `features/sabbath-school/ChildrenLessons.ts` enforces this.
- Keep the file exactly as downloaded: no compression, re-encoding, cropping, or text
  extraction.
- Store it only in the cache directory, which isn't backed up and which the system may
  clear, and delete it once its lesson's week is over
  (`features/sabbath-school/LessonDownloads.ts`).
- Don't add a way to share or export the file from the app, and never host a copy on
  church storage. Opening it in the phone's own PDF viewer is fine; that viewer's own
  save or share options are the person's choice, as in a browser.
- Smaller or re-encoded copies hosted by the church are ruled out. Ask Adventech for
  lighter files instead (#529).

---

## English Hymnal Integration and Link Safety

The English hymnal stores searchable metadata but does not host, proxy, cache, or embed
musical scores. A selected hymn opens externally on Hymns for Worship with the public
`#hymn-score` fragment, which places the user directly at the sheet music while retaining
the source page, attribution, copyright information, and site context.

Some source pages reproduce notices such as "used by permission." Those notices do not,
without the underlying grant, prove that the website received the permission, that it may
sublicense the work, or that this app may reproduce or embed it. The project therefore
does not claim to have independently verified publisher approval and does not treat public
image URLs as a redistribution license.

The as-built architecture, source-site findings, legal distinctions, rejected raw-image
and embedding approaches, maintenance rules, and reviewed sources are documented in
[English Hymnal Integration: As-Built Design and Link-Safety Record](feature_designs/hymnal_integration_design.md).

### Piano accompaniments on YouTube

The **Piano only** button on an English or 505 hymn opens that hymn's piano accompaniment,
with the words on screen, for a church without a pianist
([#424](https://github.com/New-York-Chinese-Seventh-day-Adventist/sda-church-app/issues/424)).
The hymn's **With singing** button searches YouTube instead. The accompaniments come from
two public YouTube playlists:

- **SDA Hymnal (1985):** a
  [playlist of SDA Hymnal instrumentals](https://www.youtube.com/playlist?list=PL0MMS0VGOsOs15gO1xV2HAq_VgUSLXeVX),
  published by the SDA Hymnal YouTube channel, which links to
  [sdahymnal.net](https://sdahymnal.net/).
- **Chinese Hymnal (505):** a
  [playlist of the 505 hymnal's piano accompaniments](https://www.youtube.com/playlist?list=PLHVD8S8qdEPG--5KUGCfXs9nfIwIw-QiC),
  with the words in Chinese and English. The videos are one channel's uploads, and their
  descriptions credit the Auckland Chinese Seventh-day Adventist Church in New Zealand
  (紐西蘭奧克蘭華人教會).

The same limits apply as for the [506 recordings](#506-hymn-recordings-on-youtube):

1. the repository stores only the playlist ID and one video ID per hymn number; it does
   not copy, download, or embed the videos;
2. a video maps to a hymn only when its number and title match the hymnal, or a person
   has compared a differing title with the hymn;
3. the video opens in the YouTube app or browser, under YouTube's terms and the
   uploader's rights; and
4. the External Dependency Monitor checks three mapped videos each day. A video that is
   no longer public, or whose title has a different hymn number, is a warning, and the
   check fails when two of the three are.

The mappings are
[`features/hymnal/EnglishHymnalPianoYouTube.json`](../features/hymnal/EnglishHymnalPianoYouTube.json)
and [`features/hymnal/Chinese505PianoYouTube.json`](../features/hymnal/Chinese505PianoYouTube.json),
regenerated through the YouTube Data API with
[`scripts/map-english-hymnal-piano-youtube.mjs`](../scripts/map-english-hymnal-piano-youtube.mjs)
and [`scripts/map-chinese-505-piano-youtube.mjs`](../scripts/map-chinese-505-piano-youtube.mjs).

---

## Chinese Hymnal Source and Link-Safety Rationale

The Chinese 505, 506, and 707 hymnal directories link to sheet-music pages on
[zgaxr.com](https://www.zgaxr.com/). The site describes itself as a Chinese
Seventh-day Adventist website, and its [contact page](https://www.zgaxr.com/footer/16.html)
lists an address in Pingyang County, Zhejiang Province. It should not be described as a
Zhejiang municipal-government website: neither its location nor its regulatory filings
establish government ownership or endorsement.

The site footer displays the following registrations:

- ICP filing `浙ICP备12047548号`;
- internet religious-information filing `浙民宗备（2022）0000033号`; and
- public-security filing `浙公网安备33032602100278号`.

These identifiers are positive accountability signals because they associate the public
site with China's internet and religious-information regulatory processes. The
[Internet Religious Information Services Measures](https://www.miit.gov.cn/gyhxxhb/jgsj/cyzcyfgs/bmgz/xxtxl/art/2022/art_36c84b53178948ffba50dffaa7503cb1.html)
require a qualifying provider to apply through a provincial-level religious-affairs
authority, maintain information-review and security-management measures, and display its
license number. The filings are not, however, a technical security audit, copyright
clearance, privacy certification, or guarantee that the domain and its content can never
change.

Linking to the source is considered a reasonable, limited risk for this app because:

1. the repository stores only hymn numbers, titles, and zgaxr page IDs; it does not copy
   or serve zgaxr's sheet music;
2. destination URLs use a fixed `https://m.zgaxr.com` origin and locally checked-in page
   IDs rather than user-supplied URLs;
3. a hymn opens through the operating system's external-link handler, so zgaxr scripts
   and pages are not embedded in or executed as part of the app; and
4. the app does not create a zgaxr account, submit credentials, import zgaxr cookies, or
   receive and store data that zgaxr may collect from a visitor.

This is a defense-in-depth rationale, not a claim that any third-party website is
unconditionally safe. After leaving the app, the user is subject to zgaxr's own content,
privacy practices, and any future site changes. Maintainers should inspect generated
hymnal-data diffs, keep every destination on the exact HTTPS host above, periodically
verify the registration notices and representative hymn pages, and disable the links if
the domain changes ownership, begins redirecting unexpectedly, or no longer serves the
expected hymnal content.

The checked-in mappings and their regeneration scripts are:

- [`features/hymnal/Chinese505Hymnal.ts`](../features/hymnal/Chinese505Hymnal.ts) and
  [`scripts/scrape-chinese-505-hymnal.mjs`](../scripts/scrape-chinese-505-hymnal.mjs);
- [`features/hymnal/Chinese506Hymnal.ts`](../features/hymnal/Chinese506Hymnal.ts) and
  [`scripts/scrape-chinese-506-hymnal.mjs`](../scripts/scrape-chinese-506-hymnal.mjs); and
- [`features/hymnal/Chinese707Hymnal.ts`](../features/hymnal/Chinese707Hymnal.ts) and
  [`scripts/scrape-chinese-707-hymnals.mjs`](../scripts/scrape-chinese-707-hymnals.mjs).

### 506 hymn recordings on YouTube

The 506 hymnal's **With singing** button opens that hymn's recording from a
[public YouTube playlist of the 506 hymnal](https://www.youtube.com/playlist?list=PLZpA9AftZl_JIt-MCXSfP364-qR3ddrd3),
which the church recommended. It is published by CHTV 希望電視台 (Chinese Hope TV), the
Chinese-language Hope Channel of the Seventh-day Adventist Church's Northern Asia-Pacific
Division, and the recordings carry
its watermark. Hymns without a recording yet, and the 505 and 707
hymnals' sung buttons, search YouTube instead. The same limits apply as for zgaxr:

1. the repository stores only the playlist ID and one video ID per hymn number; it does
   not copy, download, or embed the recordings;
2. a video maps to a hymn only when its number and title match the hymnal, or a person
   has compared a differing title with the hymn;
3. the video opens in the YouTube app or browser, under YouTube's terms and the
   uploader's rights; and
4. the External Dependency Monitor checks three mapped videos each day. A video that is
   no longer public, or whose title has a different hymn number, is a warning, and the
   check fails when two of the three are.

The mapping is [`features/hymnal/Chinese506YouTube.json`](../features/hymnal/Chinese506YouTube.json),
regenerated with [`scripts/map-chinese-506-youtube.mjs`](../scripts/map-chinese-506-youtube.mjs)
through the YouTube Data API.

---

## Hymnal Cover Images

The hymnal page shows a picture of each of its six hymnals' covers with the book's
title, so members can tell the books apart: the 1985 *Seventh-day Adventist Hymnal*,
the Chinese 505 and 506 hymnals, and the three 707 editions of 頌讚詩歌 (*Hymns of
Praise*). They're bundled in the app (`assets/images/hymnals/`, chosen in
`features/hymnal/Hymnals.ts`).

| Source | What the app uses | Rights basis |
| --- | --- | --- |
| The hymnals' publishers | One cover image per hymnal, shown only on the hymnal page to identify the book | The covers belong to their publishers, and the repository records no license for them. They're used only to identify the books the hymn lists come from, as the Library's cover thumbnails identify its books. This is a fair-use assessment, not an express license. The September 2026 store review called this use low risk ([store policy audit, item 3](operations/store-policy-audit.md#3-content-image-audio-and-trademark-rights--release-blocker)). |

Rules for these images:

- Keep them out of the store listings: the screenshots leave out the hymnal covers
  ([Store listings](operations/store-listing.md#screenshots)).
- If a publisher objects, replace its cover with a text tile or the app's own art.

---

## Branding & Trademarks

The source code in this repository is licensed under an open-source license, but this
software license does not grant any rights or permissions to use the proprietary branding,
registered trademarks, or official logos contained within the project.

**Unauthorized use of the Seventh-day Adventist® (SDA) Church symbol and related branding
is strictly prohibited.**

Please refer to the [Full Branding Policy](LEGAL_BRANDING.md) for detailed usage
permissions and restrictions.

The app bundles unmodified official YouTube and Spotify icon assets only inside
clickable controls that open the corresponding fixed external URLs. Those assets are
not covered by this repository's software license; their provider brand rules remain
applicable. The Zoom destination currently uses a generic video icon because the
available Zoom terms grant logo rights in narrower partner and SDK contexts. Asset
sources and the implementation restrictions are recorded in
[`assets/images/brand/README.md`](../assets/images/brand/README.md).

---

## Privacy Policy

The privacy policy is kept in one place, the website:
[`public/privacy-policy.html`](../public/privacy-policy.html), served at
<https://app.nyccsda.org/privacy-policy.html>. Both store listings link to it, and the
app's **You → Privacy Policy** row opens it in the in-app browser (#403). It's English
only, so one authoritative text can't be mistranslated into a different promise. Change
the wording there, and a website deploy publishes it with no new app build.

In short, the app has no accounts, advertising, or analytics, and collects no data from
the people who use it. It keeps settings, saved verses, and cached content on the device. The bulletin
shows shortened names from the church's restricted schedule sheet. Like any website, the
services the app loads content from, and the sites it links to, can see ordinary
connection details such as an IP address. The policy names those services. Update it
whenever the app starts using a new one.

---

## Legal Disclaimer

The legal disclaimer is kept in one place, the website:
[`public/legal.html`](../public/legal.html), served at
<https://app.nyccsda.org/legal.html>. The app's **You → Legal Disclaimer** row opens it
in the in-app browser, as **Privacy Policy** does (#412). It's English only, for the
same reason as the privacy policy. Change the wording there, and a website deploy
publishes it with no new app build.

It covers the app's links to external resources, such as the hymn sites, EGW
Writings, and Adventech's Sabbath School lessons, and the copyright caution that goes
with them; the children's lessons a phone keeps for their week; the Bible audio a phone
keeps, unchanged, once downloaded to listen offline; how to change the text size
in EGW Writings' reader; what the app shows from other sources, such as cover
thumbnails, and where each Library book is hosted; and the external platforms the app
links to, such as YouTube and Spotify.

### Open-source software notices

The app includes the following open-source software, whose licenses require these
notices. Unlike the disclaimer, they stay in the app, under **You → Open-Source
Licenses** (`app/(tabs)/you/licenses.tsx`), which shows the same text from
[`constants/OpenSourceNotices.ts`](../constants/OpenSourceNotices.ts). SunCalc's BSD
license asks that binary copies reproduce its notice in materials provided with them,
and a web page the app links to is a weaker fit for that than the app itself. The MIT
License of HelloAO's verse of the day list asks the same of "all copies or substantial
portions", and the app ships the whole list.

**[SunCalc](https://github.com/mourner/suncalc)**, which calculates the Sabbath sunset
times and the sunrise/sunset theme:

> Copyright (c) 2026, Volodymyr Agafonkin
> All rights reserved.
>
> Redistribution and use in source and binary forms, with or without modification, are permitted provided that the following conditions are met:
>
> 1. Redistributions of source code must retain the above copyright notice, this list of conditions and the following disclaimer.
>
> 2. Redistributions in binary form must reproduce the above copyright notice, this list of conditions and the following disclaimer in the documentation and/or other materials provided with the distribution.
>
> THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS" AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT HOLDER OR CONTRIBUTORS BE LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.

**[HelloAO's verse of the day list](https://github.com/HelloAOLab/bible-api)** (AO Lab's Free Use Bible API),
which the app ships to choose Today's Verse (`assets/verse-of-the-day`, #858):

> MIT License
>
> Copyright (c) 2022 AO Lab
>
> Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:
>
> The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.
>
> THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
