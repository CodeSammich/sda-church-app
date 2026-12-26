# Store listings

The text to copy into App Store Connect and Google Play Console, in English, Traditional
Chinese, Simplified Chinese, and Spanish: the app's four languages. Every sentence
describes what the app does today. When
a feature changes, update this page too, and check [What not to claim](#what-not-to-claim)
before adding anything. Each field below fits its store's limit.

## Contents

- [Fields and limits](#fields-and-limits)
- [English](#english)
- [Traditional Chinese](#traditional-chinese)
- [Simplified Chinese](#simplified-chinese)
- [Spanish](#spanish)
- [Categories, URLs, and contact](#categories-urls-and-contact)
- [Reviewer notes](#reviewer-notes)
- [Declarations](#declarations)
- [Screenshots](#screenshots)
- [What not to claim](#what-not-to-claim)

## Fields and limits

| Field | App Store Connect | Google Play Console | Limit |
| --- | --- | --- | --- |
| Name | App Information → Name | Main store listing → App name | 30 |
| Subtitle | App Information → Subtitle | (none) | 30 |
| Short description | (none) | Main store listing → Short description | 80 |
| Promotional text | Version page → Promotional Text | (none) | 170 |
| Keywords | Version page → Keywords | (none) | 100 |
| Description | Version page → Description | Main store listing → Full description | 4,000 |
| What's new | Version page → What's New | Set automatically from the release PR's title for testers; the public text replaces it when promoting | 4,000 / 500 |
| Product page header | Version page → Header and Search Results → Header, or Asset Library | (none) | 3840 × 1646 PNG |

In App Store Connect, add each language under **App Information → Localizable
Information**. In Play Console, use **Main store listing → Manage translations**.
English (United States) is the primary language in both.

App Store Connect copies the English name into a new language as a placeholder; replace
it with that language's name. If saving a language reports that "the app name you entered
is already being used", reload the page before trying another name. Once a language
saves, the page doesn't refresh, so the next **Save** tries to create the language again
and trips over the app's own name. After a reload the name is usually already there.

## English

App Store: English (U.S.). Google Play: English (United States), `en-US`.

**Name** (both stores, up to 30 characters)

```text
New York Chinese SDA Church
```

**Subtitle** (App Store, up to 30). "Official" tells members which app is their church's,
since App Store search lists other Chinese SDA church apps next to it.

```text
Official church app
```

**Short description** (Google Play, up to 80)

```text
Multilingual Bible with pinyin and audio, our weekly bulletin, and church life.
```

**Promotional text** (App Store, up to 170; can change without a new version)

```text
Your church, all week: read and listen to the Bible side by side in several languages, check the bulletin, watch the livestream, and join Bible classes.
```

**Keywords** (App Store, up to 100, commas without spaces). Apple also searches the name
and subtitle, so their words aren't repeated here. It combines separate keywords too, so
`audio` and `bible` match "audio bible". `nyc` is for people who search "NYC Chinese SDA".
Keywords change only with a new version, so edit them before submitting it.

```text
bible,adventist,pinyin,hymnal,hymns,sabbath,bulletin,cuv,audio,nyc,mandarin,queens,brooklyn,sermon
```

**Description** (both stores, up to 4,000). Kept general on purpose (1.4.1), as are the short
descriptions and promotional text: they name no translations, hymnals, or app languages and
give no counts, so adding one changes nothing here, and the App Store only lets a
description change with a new version. Each version's What's New says what's new: the
version being released has its text, for both stores and every listing language, in
[whats-new.md](../store-assets/whats-new.md).

```text
The official app of the New York Chinese Seventh-day Adventist Church: the Bible, the weekly bulletin, and church life in Queens and Brooklyn, in Chinese, English, and more.

BIBLE
• Read in several translations, one alone or two side by side.
• Pinyin over Chinese text, for learners and for reading aloud.
• Search the whole Bible, even offline, and jump to any reference.
• Listen in Mandarin, Cantonese, and other languages, with background playback and a sleep timer.
• Save and share verses, with notes and the original Hebrew or Greek.

CHURCH LIFE
• Each week's bulletin: order of worship, Sabbath School, hymns, and readings.
• The livestream, past sermons, and Bible classes.
• Sabbath School lessons, including children's lessons by age.
• Worship times, locations, ministries, and ways to give.
• For visitors: what Adventists believe and how to join.

HYMNS AND READING
• Browse and search English and Chinese hymnals.
• A library of Christian classics and Adventist writings.

FOR EVERYONE
• Large text, light and dark themes, and screen reader support.
• No account, no ads, and no tracking.

Hymn lyrics and sheet music, library books, lessons, and videos open on their publishers' websites.
```

## Traditional Chinese

App Store: Chinese (Traditional). Google Play: Chinese (Traditional), `zh-TW`, and Chinese (Hong Kong), `zh-HK`.

**Name** (both stores, up to 30 characters)

```text
紐約華人基督復臨安息日會
```

**Subtitle** (App Store, up to 30)

```text
教會官方應用程式
```

**Short description** (Google Play, up to 80)

```text
多語言聖經，附拼音與有聲朗讀，並提供每週週報與教會生活資訊。
```

**Promotional text** (App Store, up to 170; can change without a new version)

```text
教會生活，天天同行：中英對照閱讀和聆聽聖經，查看本週週報、觀看直播、參加查經班。
```

**Keywords** (App Store, up to 100, commas without spaces)

```text
聖經,和合本,拼音,粵語,廣東話,復臨,安息日,教會,詩歌,讚美詩,週報,有聲聖經,華人,紐約,皇后區,布魯克林
```

**Description** (both stores, up to 4,000)

```text
紐約華人基督復臨安息日會的官方應用程式：聖經、每週週報，以及皇后區與布魯克林的教會生活，提供中文、英文等多種語言。

聖經
• 多種譯本，可單獨閱讀，也可兩種對照。
• 中文經文上方可顯示拼音，方便學習與朗讀。
• 搜尋整本聖經，離線也能用，並可直接前往任何經文出處。
• 國語、粵語及其他語言的有聲聖經，支援背景播放與睡眠定時器。
• 收藏與分享經文，並可查看註解與希伯來文或希臘文原文。

教會生活
• 每週週報：崇拜程序、安息日學、詩歌與讀經。
• 直播、講道重播與查經班。
• 安息日學課程，以及依年齡分級的兒童課程。
• 聚會時間、地點、事工介紹與奉獻方式。
• 給訪客：認識基督復臨安息日會的信仰，以及如何加入教會。

詩歌與閱讀
• 瀏覽與搜尋英文與中文詩歌本。
• 收錄基督教經典與復臨教會著作的圖書館。

人人適用
• 可放大字體、淺色與深色主題，並支援螢幕閱讀器。
• 無需帳號、無廣告、不追蹤。

詩歌歌詞與樂譜、圖書館書籍、課程與影片，皆於其出版者網站開啟。
```

## Simplified Chinese

App Store: Chinese (Simplified). Google Play: Chinese (Simplified), `zh-CN`. Generated from the Traditional Chinese text with `opencc-js` (Taiwan to Mainland phrasing), then edited.

**Name** (both stores, up to 30 characters)

```text
纽约华人基督复临安息日会
```

**Subtitle** (App Store, up to 30)

```text
教会官方应用程序
```

**Short description** (Google Play, up to 80)

```text
多语言圣经，附拼音与有声朗读，并提供每周周报与教会生活信息。
```

**Promotional text** (App Store, up to 170; can change without a new version)

```text
教会生活，天天同行：中英对照阅读和聆听圣经，查看本周周报、观看直播、参加查经班。
```

**Keywords** (App Store, up to 100, commas without spaces)

```text
圣经,和合本,拼音,粤语,广东话,复临,安息日,教会,诗歌,赞美诗,周报,有声圣经,华人,纽约,皇后区,布鲁克林
```

**Description** (both stores, up to 4,000)

```text
纽约华人基督复临安息日会的官方应用程序：圣经、每周周报，以及皇后区与布鲁克林的教会生活，提供中文、英文等多种语言。

圣经
• 多种译本，可单独阅读，也可两种对照。
• 中文经文上方可显示拼音，方便学习与朗读。
• 搜索整本圣经，离线也能用，并可直接前往任何经文出处。
• 普通话、粤语及其他语言的有声圣经，支持背景播放与睡眠定时器。
• 收藏与分享经文，并可查看注解与希伯来文或希腊文原文。

教会生活
• 每周周报：崇拜程序、安息日学、诗歌与读经。
• 直播、讲道重播与查经班。
• 安息日学课程，以及按年龄分级的儿童课程。
• 聚会时间、地点、事工介绍与奉献方式。
• 给访客：认识基督复临安息日会的信仰，以及如何加入教会。

诗歌与阅读
• 浏览与搜索英文与中文诗歌本。
• 收录基督教经典与复临教会著作的图书馆。

人人适用
• 可放大字体、浅色与深色主题，并支持屏幕阅读器。
• 无需账号、无广告、不追踪。

诗歌歌词与乐谱、图书馆书籍、课程与视频，均在出版方网站打开。
```

## Spanish

App Store: Spanish (Mexico), the Spanish that the U.S. App Store shows; Spanish (Spain),
used only by Spain's App Store, can take the same text. Google Play: Spanish
(United States), `es-US`, and Spanish (Latin America), `es-419`. The app's Spanish name,
*Iglesia Adventista del Séptimo Día China de Nueva York*, is too long for the 30-character
name field, so the listing uses a shorter form. The keywords leave out words already in
the name, which the App Store searches anyway.

**Name** (both stores, up to 30 characters)

```text
Iglesia Adventista China NY
```

**Subtitle** (App Store, up to 30)

```text
App oficial de la iglesia
```

**Short description** (Google Play, up to 80)

```text
Biblia multilingüe con pinyin y audio, el boletín semanal y la vida de iglesia.
```

**Promotional text** (App Store, up to 170; can change without a new version)

```text
Tu iglesia, toda la semana: lee y escucha la Biblia lado a lado en varios idiomas, consulta el boletín, mira la transmisión y únete a las clases bíblicas.
```

**Keywords** (App Store, up to 100, commas without spaces)

```text
biblia,himnario,himnos,sábado,escuela sabática,boletín,audio,reina valera,pinyin,mandarín,sermón
```

**Description** (both stores, up to 4,000)

```text
La aplicación oficial de la Iglesia Adventista del Séptimo Día China de Nueva York: la Biblia, el boletín semanal y la vida de la iglesia en Queens y Brooklyn, en varios idiomas, entre ellos el español.

LA BIBLIA
• Lee en varias traducciones, una sola o dos lado a lado.
• Pinyin sobre el texto chino, para quienes aprenden el idioma y para leer en voz alta.
• Busca en toda la Biblia, incluso sin conexión, y ve directo a cualquier cita.
• Escucha la Biblia en mandarín, cantonés y otros idiomas, con reproducción en segundo plano y temporizador de apagado.
• Guarda y comparte versículos, con notas y el texto original en hebreo o griego.

VIDA DE IGLESIA
• El boletín de cada semana: orden del culto, Escuela Sabática, himnos y lecturas.
• La transmisión en vivo, sermones anteriores y clases bíblicas.
• Lecciones de Escuela Sabática, incluidas lecciones infantiles por edad.
• Horarios de culto, ubicaciones, ministerios y formas de dar.
• Para visitantes: lo que creen los adventistas del séptimo día y cómo unirse a la iglesia.

HIMNOS Y LECTURA
• Explora y busca en himnarios en inglés y en chino.
• Una biblioteca de clásicos cristianos y escritos adventistas.

PARA TODOS
• Texto ampliable, temas claro y oscuro, y compatibilidad con lectores de pantalla.
• Sin cuenta, sin anuncios y sin rastreo.

Las letras y partituras de los himnos, los libros de la biblioteca, las lecciones y los videos se abren en los sitios web de sus editores.
```

## Categories, URLs, and contact

- **Category:** Google Play **Lifestyle**, with the tags Religious text, Lifestyle, and
  Books & reference. App Store primary **Lifestyle**, secondary **Reference**. Church
  apps usually list under Lifestyle, and the Religious text tag and Reference category
  cover the Bible. Why, and which tags to avoid, is in
  [Google Play Console answers](play-console-answers.md#category-and-tags).
- **Privacy policy URL:** `https://app.nyccsda.org/privacy-policy.html`
- **Support URL** (App Store, required): `https://app.nyccsda.org/support.html`, from
  `public/support.html`, which **Deploy Website and Tag** publishes on each merge into
  `main`.
- **Marketing URL** (App Store, optional): leave blank.
- **Contact email** (Google Play, shown publicly): `technology@nyccsda.org`, the same
  address as the privacy policy and the support page. Use a church role address, never
  a personal one.
- **Copyright** (App Store): `2026 New York Chinese Seventh-day Adventist Church`, the
  year and the church's legal name, exactly as in the developer account (see
  [App Store Connect answers](app-store-connect-answers.md)). Change the year each
  January, on the new version.

## Reviewer notes

Paste this into **App Review Information → Notes** (App Store) and **App content → App
access** (Google Play, choosing that all functionality is available without special
access):

```text
No sign-in is required, and every feature works without an account.

This is the official app of the New York Chinese Seventh-day Adventist Church. It shows the church's weekly bulletin, which comes from the church's own server. The Bible text ships with the app, and Bible audio streams from public Bible services; members can also download it to listen offline (You tab, Offline Bible Audio). A download keeps going in the background. The app's notifications are only about what the member started or turned on, and are made on the device. One kind is about a download the member started: the app asks for them, with its own explanation first, when a long download starts, never at launch, and the download goes on either way. The other is a notice of the church's weekly announcements, at most once a week, when the church publishes them; it's off until the member turns it on, below the bulletin's announcements (Home → Weekly Bulletin) or under You → Announcement notifications. While it's on, the app checks the bulletin in the background every few hours, which is why it uses background processing on iOS and scheduled background work on Android.

Things worth trying: Bible audio (Bible tab, play button), which keeps playing in the background and on the lock screen; the app language under You → Language (English, Traditional Chinese, Simplified Chinese, Spanish); and dark mode under You → Theme.

The Tithe & Offering page describes ways to give. Its online giving button opens the church's AdventistGiving page in the in-app browser (Safari View Controller on iOS). Its donor-advised fund buttons open Fidelity Charitable's sign-in, for a grant to the church, and the websites of other donor-advised fund sponsors, the same way. The app itself collects no payment details, takes no payments, and giving unlocks nothing in the app.

Hymn lyrics and sheet music, library books, and the adult Sabbath School lesson open on their publishers' websites in the in-app browser. A children's Sabbath School lesson downloads its publisher's PDF and opens it in the phone's own viewer. YouTube, Spotify, Zoom, and Google Maps links open in their own apps.

The app plays Bible audio in the background, which is why it uses the audio background mode on iOS and a media playback service on Android.

The app collects no personal data, shows no ads, and uses no analytics. Its source code is public: https://github.com/New-York-Chinese-Seventh-day-Adventist/sda-church-app
```

Reviewers use the live app, so keep the bulletin and the other services it loads from
working while a version is in review.

## Declarations

Every privacy, ads, rating, and export answer, with why it's right and when to revisit
it, is in [App Store Connect answers](app-store-connect-answers.md) and
[Google Play Console answers](play-console-answers.md). In short: no data collected or
shared, no ads, no accounts (so no account deletion), 4+ on the App Store, and Everyone
with an audience of 13 and over on Google Play. Before submitting, close any release
blocker still open in the [store policy audit](store-policy-audit.md#status-september-29-2026).

## Screenshots

Copies of the uploaded screenshots, the feature graphic, and the App Store headers are in
[`docs/store-assets/`](../store-assets/README.md), which also explains removing the
transparency both stores reject. Replace them there whenever the stores get new ones.

From 1.7.1, each listing language has its own screenshots, in its own interface (#681):
English for the English listings; Traditional Chinese for the App Store's Chinese
(Traditional) and Play's `zh-TW` and `zh-HK`; and Simplified Chinese for the App Store's
Chinese (Simplified) and Play's `zh-CN`. Spanish's, for the App Store's Spanish (Mexico)
and Spanish (Spain) and Play's `es-US` and `es-419`, are **one-off** sets (#692): taken
once, by hand, in a [one-off run](native-builds.md#one-off-store-sets), not on every
release PR, so they stay as taken until someone runs one again. Every language added
later gets its sets the same way. Upload each set with that language selected, in App
Store Connect on the version page, and in Play Console under **Main store listing →
Manage translations**. A listing with no set of its own shows the default language's.

- **Google Play:** 2 to 8 phone screenshots. The long side can be at most twice the short
  side, so capture at 1080 × 1920: on an emulator, run `adb shell wm size 1080x1920`, and
  turn on Android's demo mode for a clean status bar. The current sets come from the
  **Android key screens** run's Google Play batch (`screens/google-play/<language>/`),
  which does both, Spanish's from a one-off run's. Play also needs a 1024 × 500 feature
  graphic, Spanish's with its line of features in Spanish, described in
  [Store listing assets](play-console-answers.md#store-listing-assets), and the
  512 × 512 icon (`public/icon-512x512.png`).
- **Google Play, tablets:** Play has its own slots for **7-inch tablet** and **10-inch
  tablet** screenshots, each 4 to 8 of them, at 9:16 upright or 16:9 turned, each side
  1,080 to 7,680 pixels; the app needs at least four at 1080 × 1920 or more to be
  recommended on tablets ([preview assets](https://support.google.com/googleplay/android-developer/answer/9866151)).
  The sets come from the **Android key screens** run's tablet batch
  (`screens/google-play-tablet/<language>/`, #695), at 1620 × 2880: the app's tablet
  layout at a 10-inch tablet's 800 dp width, upright, at 150% text, in English,
  Traditional Chinese, and Simplified Chinese, each ending with You (see
  [Android key screens](native-builds.md#android-key-screens)), and Spanish's from a
  one-off run's. Upload each language's
  set to both tablet slots, in the same listings as the phone sets. Play takes new
  screenshots without a release. **Chromebook** screenshots are optional: Play accepts the
  same 9:16 set there, though landscape suits a Chromebook's screen better, and without a
  set of its own a Chromebook shows the tablet or phone screenshots.
- **App Store:** iPhone screenshots only, at 1206 × 2622. App Store Connect's iPhone slot,
  **iPhone with Dynamic Island (medium display)**, takes only the 6.1- and 6.3-inch sizes
  (1179 × 2556 or 1206 × 2622) and rejects 1320 × 2868, which the 1.3.2 listing used.
  The current set comes from the key screens of the
  **iOS key screens** run on a release PR, whose App Store copies are scaled from the
  Simulator's 1320 × 2868 to 1206 × 2622, with a clean status bar (9:41, full battery and
  signal); see [Key screens](native-builds.md#key-screens). Screenshots from a real
  iPhone work too: a 6.1- or 6.3-inch iPhone takes them at the right size, and a larger
  one's need scaling to 1206 × 2622, which crops at most a pixel. The first three
  screenshots also show on the install sheet, so lead with the strongest.
- **App Store header:** one per language, in
  [`docs/store-assets/app-store/header/`](../store-assets/README.md). Upload each under
  **Header and Search Results → Header** with that language selected, or through the
  **Asset Library**, which submits it for review without a new version, so a rejected
  header holds up nothing else. Leave **Search
  Results** empty, so search results keep showing the screenshots. Apple's rules for
  both: no prices, website addresses, copyright symbols, or other mobile platforms or app
  stores (guideline 2.3.10: no Android or Google Play), and
  any text translated into each listing's language. See Apple's
  [asset best practices](https://developer.apple.com/app-store/asset-best-practices/).
- **App Store, iPad:** the app runs on iPad as an iPad app (`supportsTablet: true` in
  `app.json`, #324), so App Store Connect asks for at least one screenshot for **iPad
  13-inch display**, at 2064 × 2752 in portrait or 2752 × 2064 in landscape, and scales
  them for smaller iPads. The sets come from the same run's iPad shots, in
  `screens/app-store-ipad/<language>/` (see
  [iPad key screens](native-builds.md#ipad-key-screens)). Upload them with the first
  version whose build supports iPad. Apple doesn't let an update remove a device family
  once a version with it is released, so check that release on an iPad through
  TestFlight before releasing it on the App Store.
- **App Store, iPhone Duo:** required from April 2027 for a build made with the iOS 27.1
  SDK or later (#432). The sets come from the same run, in
  `screens/app-store-duo/<language>/` (see
  [iPhone Duo key screens](native-builds.md#iphone-duo-key-screens)). With them, the
  product page also
  [shows a badge](https://developer.apple.com/help/app-store-connect/reference/app-information/screenshot-specifications/)
  saying the app is made for iPhone Duo.
- **Leave out:** the bulletin, which shows members' names; Meet Our Team, which has staff
  photos; the hymnal covers, which belong to other publishers; and personal phone numbers
  or email addresses. The verse of the day changes each day, from HelloAO's curated list and, on the
  Sabbath, the church's own picks (`services/VerseOfTheDay.ts`), so capture it on a day
  when it reads well out of context.

## What not to claim

- **Audio that ships with the app:** all four translations' text, and the verse popup's
  Hebrew and Greek, ship with the app and open with no connection, but audio streams. On
  iOS and Android, a member can download it to listen offline (#556), so "download Bible
  audio to listen offline" is fine; "audio included" or "works offline out of the box"
  isn't. The web streams only.
- **Languages beyond Spanish:** the descriptions' "other languages" means Spanish for now.
- **Hymn lyrics, sheet music, books, or lessons in the app:** they open on their
  publishers' websites.
- **Notifications:** only about what the member started or turned on: a Bible audio download's own (#610),
  and the week's church announcements on Friday morning, once a week at most (#709). Not
  reminders, news, or anything pushed from a server.
- **Widgets:** on Android only, the verse of the day (#235); the iPhone's comes later (#614).
- **A location-based Sabbath time:** the countdown is for New York.
- **A kids app:** don't use "for kids" or "for children" in the name, subtitle,
  screenshots, or description; see the audit's item 4.
