# UI/UX Design: The Four-Tab App Structure

This is a shared Expo/React Native app with native iOS and Android builds plus a web/PWA
testing preview. Core components must work across all three targets; platform-specific
behavior should be explicit rather than assuming the browser is the primary runtime.

## Design Language: Warm Sanctuary & Uplifting Simplicity

To uphold **Tenet 5 (Simplicity)** and **Tenet 7 (Focused)**, the application uses a warm,
low-glare foundation with a restrained ocean-blue interaction accent. Muted category
colors help users distinguish Home and Explore cards without overwhelming the content.

When implementing this color scheme, it is important to map back to a variable-lookup with
`customLightTheme` or `customDarkTheme` in `constants/Themes.ts` instead of hard-coding
hex-values to ensure consistency and maintainability. If any hex values in this spec does
not exist in that custom theme file, it must be populated.

There are a few system-defaults that manage how OS-level UI is colored, notably with
hardcoded hex colors in `app.json` and `manifest.json` that manage the edge of the
screen's top and bottom bar colors. Please ensure these colors match the view color
(usually background) of the app.

### Primary Color Accent

Deep Ocean Blue `#0369A1` is the light-mode interaction color. Dark mode uses a restrained
gold `#D2B258` over a near-black canvas, giving controls and reader annotations a premium,
evening-oriented identity while warm-white remains reserved for long-form reading text.
This direction adapts the black-and-gold principle from Coca-Cola Zero Sugar Zero Caffeine's
[premium evening redesign](https://www.cocacolaep.com/news-and-stories/zeroing-in-on-the-relaunch-of-coca-cola-zero-sugar-zero-caffeine/),
without reproducing Coca-Cola trademarks or product graphics.

<!-- prettier-ignore -->
| Element | Light Mode Hex | Dark Mode Hex | Rationale |
| :---| :---| :---| :---|
| **Primary Interaction Color Accent** | #0369A1 | #D2B258 | **Luminance over Hue.** Light mode uses a deep accessible ocean blue; dark mode uses the sampled main gold for premium, low-glare focus. |
| **Tertiary Decorative / Narrative Icons** | #0369A1 | #D2B258 | **Unified Metallic Identity.** Reader annotations and functional icons share the main gold. |

Dark mode uses a tonal range sampled from Coca-Cola's official product render instead of
pretending metallic ink can be represented by one flat digital color. Opaque icons use the
main or muted tone; prominent affordances may use the full gradient. Home's category
cards remain an intentional exception: their established chromatic backgrounds and icons
provide destination wayfinding and must not be flattened into gold.

| Metallic role | Hex |
| :--- | :--- |
| Shadow | `#74612F` |
| Muted | `#947D3F` |
| Midtone | `#B89C4D` |
| Main | `#D2B258` |
| Highlight | `#EBCD78` |

### Core Surface Palette

These colors provide Material Design 3 elevation and boundary logic. Light mode uses a
warm canvas and warm surfaces; dark mode uses a restrained charcoal hierarchy. The theme
tokens below are the source of truth for application components.

The system is built on the philosophy of **Perceptual Balance** (see
[APCA Contrast Standards](https://www.accessibilitychecker.org/blog/apca-advanced-perceptual-contrast-algorithm/))
and a **Hierarchy of Light** (see
[Material Design Elevation](https://m3.material.io/styles/elevation/overview)). In this
model, we move away from simple mathematical inversion. Instead, depth is communicated
through relative lightness: surfaces "closer" to the user are always brighter than the
background beneath them, mimicking physical objects in a 3D space. We reserve extreme
contrast (#FFFFFF and #0F0F0F) exclusively for **Active Focus** states (like bottom bar
icons and primary buttons) to create a "spotlight" effect that guides the user’s eye
without the need for loud brand colors.

The palette transitions to dark mode with off-white text and softened icons, keeping the
interface consistent and spiritually focused while minimizing retinal distractions.

<!-- prettier-ignore -->
| Element | Light Mode Hex | Dark Mode Hex | Rationale |
| :---| :---| :---| :---|
| **Background**    | #F2E6DF  | #080808 | **The Canvas.** A warm low-glare light canvas and render-matched near-black evening canvas. |
| **Surface (Cards/Containers)**  | #FAF4EF  | #14130F | **The Object.** Warm cards lift clearly from their respective canvases. |
| **Floating Surface**  | #FFFFFF  | #00405C | **What floats over a page.** The tab bar, the Bible's card and the header's buttons stand clearly apart from the canvas, so older eyes with presbyopia can tell they're on top and pressable (#589). |
| **Sheet Surface**     | #FFFFFF  | #080808 | **Bottom sheets, at any height.** The floating surface's colour, except in the dark theme's high contrast. A whole sheet of night blue was too much blue, with nothing darker behind its cards, so it's the page's near-black. The chosen card is night blue (#00405C, `sheetControl`), and the others are plain. |
| **Surface Variant**    | #F1F3F4  | #211F18 | **Secondary UI.** Search bars, unselected controls, and subtle grouped UI. |
| **On Surface**   | #1A1A1A  | #F3EDE1 | **The Ink.** Warm-white dark-mode text mitigates **Irradiation Illusion** ([NIH/PMC3939872](https://pmc.ncbi.nlm.nih.gov/articles/PMC3939872/)) and stays visually dominant over gold annotations. |
| **On Surface Variant**   | #606060  | #BDB5A2 | **Muted Intent.** Warm neutral content recedes without becoming illegible. |
| **Text/Icon on Primary**  | #FFFFFF  | #181202 | **The Stencil.** High-contrast content shown inside primary controls. |
| **Selection Container**  | #E3F2FD  | #302714 | **The State.** A quiet gold-brown selected state avoids large luminous blocks. |
| **Boundary (Outline)**   | #CAC4D0  | #947D3F | **The Frame.** A visible muted-gold boundary for controls and focus regions. |
| **Boundary (Subtle)**   | #E0E0E0  | #3B3423 | **The Divider.** Used for subtle organization within grouped cards. |
| **Functional Icons (e.g. Bottom Bar)** | #0369A1  | #D2B258 | **Active Focus.** The selected tab is primary blue, or main gold in the dark theme, on the Selection Container; inactive navigation uses `#606060`, or `#947D3F` in the dark theme. |

### Grid Menu Card Tokens

Grid menu cards use category-specific backgrounds and icons from `cardBgColors` and
`iconColors`. Their shared chrome must use `colors.gridMenuCard` rather than literals in
the component.

<!-- prettier-ignore -->
| Token | Light Mode | Dark Mode | Purpose |
| :---| :---| :---| :---|
| **Card Border** | #E0E0E0 | #3B3423 | Subtle boundary around each category card. |
| **Decorative Icon** | rgba(40, 40, 40, 0.18) | #D2B258 | Gold illustration on the near-black card surface. |
| **Arrow Background** | #FFFFFF | Metallic gradient | Glossy circular navigation affordance using the five-tone gold range. |
| **Arrow Border** | #374151 | #EBCD78 | Highlight boundary around the metallic affordance. |
| **Arrow Foreground** | #374151 | #181202 | Dark icon over the metallic fill. |

### Grid Menu Card Text Size

**Rule:** grid cards (Home) stay two a row at every text size. The
title, the icon and the card grow with the text size until the longest word of the
grid's titles no longer fits a half-width card, then stop there, together. Never stack
the cards one per row, never break a word, and never let the icon outgrow the title.

- `components/GridMenuCard.tsx` enforces it (`fitGridMenuCardTextScale`). It measures
  the grid's words on the device, at each size it tries until they fit. Never work one size's width
  out from another's: the iPhone's font is relatively wider at small sizes, so words that fit on
  paper broke. `test/grid-menu-card-text-scale.test.ts` and the Home key screens check it.
- **Each pair of cards is its own row** (`components/GridMenuCardGrid.tsx`), so no more than two can
  ever share one. Never put them in one wrapping row, and never size anything with a percentage
  `flexBasis`: React Native works it out once and keeps it, whatever the width or text size becomes.
  Until 2.1.1 that could turn Home into six thin columns that stayed until the app restarted (#1011).
  Use a percentage `width` or `minWidth` instead. `test/percentage-flex-basis.test.ts` checks the
  whole app for it.
- **The `home-card-sweep` key screen** (`components/HomeCardSweep.tsx`) lays the real cards out on the
  iPhone, iPad, Android phone and tablet, at every size the phone's text and the app's make together, in
  several window widths and all four languages. Each layout first goes through a bad state, such as no
  width yet, then is measured as the device drew it.
  New Member & Visitor had such a grid until 1.10.0. Its steps are full-width rows now,
  and its two path choices, I'm visiting and I'm new here, keep the rule: two a row at
  every size, label and icon capped together (`useWordFit`, in
  `components/NewcomerPathPicker.tsx`; see
  [New Member & Visitor](#new-member--visitor-two-short-paths)).
- Long Chinese titles mark their words with a zero-width space, as 本週 / 安息日學 /
  課程, so they break only between words and grow further before they stop (#797).
- Why: two cards a row is the church's choice for these pages (#387). Until 1.9.2 the
  title stopped at 1.25× while the icon and card grew on, so at 200% the icons were big
  and the titles small.
- The same rule is in [Home](#1-home-the-pulse) and in
  [Text size](accessibility/README.md#text-size). Change all three together.

### External Service Links

Links to YouTube, Spotify, Zoom, and other external services use the provider's
unmodified official logo assets where the provider's current guidelines permit that
linking or attribution use. The assets are rendered as untinted, contain-fit images
inside the existing controls; service names remain plain descriptive text. Provider
logos are not used in the app icon or as the app's own branding. If a future release
adds a provider logo or embedded content, record the applicable permission and
brand-guideline review before adding it.

Websites open in the in-app browser, which slides up over the app and closes back to
it: Safari View Controller on iOS, a Custom Tab on Android, and a new tab on the web.
On Android the Custom Tab opens inside the app's own task, on top of the app, so each
link opens a new tab with its own page. In a task of its own, a page someone left
without closing it stayed open, and the next link showed that page again instead of
its own ([#705](https://github.com/New-York-Chinese-Seventh-day-Adventist/sda-church-app/issues/705)).
Links that belong to another app open that app instead: phone numbers, email addresses,
YouTube, Spotify, Zoom, Google Maps, and the App Store and Google Play. A phone without
that app opens them in its own browser. Every link goes through `openURL` (websites) or
`openInItsApp` (other apps) in `constants/ExternalLinks.ts`; `test/link-opening.test.ts`
checks where each one opens, and that no screen opens a link itself.

**Offline, a button that opens a video says so first (#805).** YouTube would only show its
own error after taking the member out of the app. So Home's **Watch Livestream** and the
hymnal pages' **With singing** and **Piano only** ask the phone at each tap
(`openVideoIfOnline` in `services/OfflineVideoNotice.ts`, which uses `isPhoneOffline` from
`hooks/usePhoneOffline.ts`). If it's offline, they show a centred notice with an X, titled
"No connection": "Videos need the internet. Connect, then tap again." Nothing opens, nothing
is remembered, and nothing checks in the background, so the next tap online opens the video.
If the phone can't say within a second, the video opens as it always has (a double tap
while waiting opens it once; on the web, where a new tab must open during the tap, the
answer is `navigator.onLine`, read at once, and only an explicit `false` counts): a wrong "offline" would block a
working button. The buttons look the same either way; the bulletin's hymn sheet, which has
room for it, also dims its choices. Other YouTube links (Sermon Archive, the Sabbath School
mission video) are not covered yet. `test/offline-video-buttons.test.ts` checks it.

Large files, such as lesson PDFs of more than a few megabytes, don't open straight in
the in-app browser. There, a phone can show a blank page until the whole file has arrived,
which can take a minute on a slow connection. On iOS and Android, the app downloads
them itself instead:

- a sheet appears as soon as the person taps, and shows the download's progress
  ("Downloading · 5.1 of 14.2 MB"), with an X that stops it (#867);
- the file is kept in the cache directory while it's current, so it opens at once the
  next time, even offline. Nothing downloads without a tap, so people who don't use
  a feature never download its files;
- it opens in the phone's own viewer, through `expo-file-system`'s `File.preview()`:
  Quick Look on iPhone, and the app that opens PDFs on Android. That opens the
  downloaded copy, not a link, so it's outside `constants/ExternalLinks.ts`.

If the phone has no viewer, or the download fails, the file's address opens in the
in-app browser as before; if it fails because the phone is offline, the sheet says
there's no connection instead. The web keeps opening files in a new tab. Anything new that
opens a big file should work the same way. The children's Sabbath School lessons came
first ([#529](https://github.com/New-York-Chinese-Seventh-day-Adventist/sda-church-app/issues/529));
see [Opening a lesson on a phone](feature_designs/sabbath_school_lessons.md#opening-a-lesson-on-a-phone).
The download itself and what its progress says are shared: `services/FileDownloads.ts`
and `constants/DownloadCopy.ts`. Use them, rather than copy the lessons' code. Bible audio
shares the progress text; on a phone, its download is the phone's own
(`modules/bible-audio-downloads`, #611), so it goes on while the phone is locked.

Bible audio downloaded to listen offline
([#556](https://github.com/New-York-Chinese-Seventh-day-Adventist/sda-church-app/issues/556))
is the second use, for later rather than to open now. It's downloaded and deleted on one
page, **Offline Bible Audio** in the You tab, which **Listen offline** in the Bible's audio
settings opens. The page is a tree of the whole Bible, its Testaments, their sections,
closed until tapped, and their books, for one narrator; opened from the Bible, it shows
the book being read, and a section that holds some of its books, not all, opens, so they
show (#806). Each row says what it holds: its size, how far along its download is, part
of it, such as "1 of 66 books downloaded · 774.4 MB not yet downloaded" (未下載, not 尚餘,
which read as the phone's free space), or all of it. A size never breaks across lines.
Narrators are named language first, as "English – Souer
(BSB)" or "Mandarin (Chinese Union Version)", and listed in one order, as the translation
picker lists their translations (`constants/BibleAudioNarrators.ts`); the Bible's audio
settings name the English ones the same way. A row's download
progress shows at once, with an X that stops it; while it waits for Wi-Fi, only the X
shows, and to use mobile data instead, the member stops it and downloads again, which
asks. It goes on when the page closes, and
with the phone locked or the app in the background, since the whole Bible takes a while:
the phone itself downloads it (#611), on Wi-Fi only unless the member chose mobile data.
Meanwhile a notification can show it, with Stop, as **Notifications** below says: the
app's own on Android 14 and later, and the system's download notification on Android 13
and lower; on the iPhone, a word when it's done. Deleting goes by the same rows: a trash can with the
word Delete under it, not beside it, so it's no wider than the icons beside it on a small
phone (#806). The app's popup asks first, naming what it deletes and its size. It stays in the documents directory until the
member deletes it, rather than in the cache, and the size of each choice shows before it
starts. Over mobile data,
the app's popup asks first: Use mobile data, Wait for Wi-Fi, or Cancel; and a download
over 1 GB, such as the English Bible, asks first even on Wi-Fi. See
[Bible audio downloaded to listen offline](feature_designs/on_device_storage.md#bible-audio-downloaded-to-listen-offline).

When streamed Bible audio keeps stopping to load
([#595](https://github.com/New-York-Chinese-Seventh-day-Adventist/sda-church-app/issues/595)),
the audio settings button at the left of the audio bar points the listener to Listen
offline:
- **When:** after 3 stalls in one listening session, or one longer than 5 seconds. The
  usual loading at a chapter's start, or after a skip or a drag, doesn't count toward the 3.
- **How:** the button's border pulses three times in the theme's main color, then a dot
  stays until the popup opens. With Reduce Motion (iOS) or Remove animations (Android)
  on, only the dot shows. A pulse due while the screen is off waits until the app is back.
- **In the popup:** it scrolls to Listen offline, which says "Playback often stops to
  load. Download to listen without waiting." above the row that opens Offline Bible
  Audio. Screen readers hear the same line as the button's hint, not as an announcement.
- **Not nagging:** at most once each time the app starts, never again once Bible audio has
  been on the phone, and not for 7 days after the listener closes the popup without
  downloading.

`services/BibleAudioDownloadTip.ts` decides when.

When the phone has no connection and the chapter isn't downloaded, the audio bar says
so while the listener waits
([#801](https://github.com/New-York-Chinese-Seventh-day-Adventist/sda-church-app/issues/801)),
in one short line: "No connection · not downloaded" (沒有網路 · 未下載, worded as
Offline Bible Audio words it). The player keeps trying meanwhile, and plays by itself
once the connection is back.
- **Where:** in place of the progress bar until audio plays, on one line, with the
  audio bar growing to fit it if it ever wraps. It's text, not a button: a small phone's
  audio bar has no room for another.
- **Its link:** "not downloaded" is a link, underlined in the theme's main color, with a
  44-point target in a row as tall, clear of the buttons above. Screen readers hear "Not
  downloaded. Open Offline Bible Audio". It opens a popup, titled "No connection" with
  the X in its title row, that says the chapter isn't saved on the phone and that next
  time it's online it can download chapters in Offline Bible Audio, with one button,
  Open Offline Bible Audio, which opens that page at the book being read, as Listen
  offline does. The popup and the page both work offline, though a download can only
  start with a connection.
- **The one-time tip:** the first time the connection drops while Bible audio plays a
  chapter that isn't downloaded, with the app open, the same popup shows by itself, once
  ever, and only for someone who has never had Bible audio on the phone. Starting to
  listen while already offline isn't a drop. Nothing else announces it: no sound, no
  notification, and nothing while the app is in the background.
  `services/BibleAudioOfflineTip.ts` decides when.
- **When it goes:** as soon as audio plays, the connection comes back, or the listener
  pauses, since nothing plays by itself after a pause. A drop the player rides out on
  what it has already loaded shows no line. While the line shows, the play button shows
  pause, since the player is still on, and a tap stops it. Screen readers on Android
  announce the line as it appears. The web doesn't show it.
  `services/BibleAudioOfflineLine.ts` decides when.

### Key Principles & Exceptions:

1.  **Brand Neutrality:** External service destinations use official provider assets
    only for truthful identification of the linked destination. Their placement must
    not suggest sponsorship, endorsement, or co-branding by the service provider.
2.  **Visual Hierarchy (The 90/10 Rule):** Most of the interface uses warm neutrals or
    charcoal surfaces. Restrained category colors and the primary accent identify actions
    and destinations without competing with content.
3.  **Iconography:** Icons across all pillars utilize consistent stroke weights and
    monochrome styling. This provides a "premium" feel and ensures accessibility across
    both light and dark modes.
4.  **Only what does something looks pressable:** a small card with an icon and a
    label reads as a button, so content that opens nothing, such as About
    Denomination's three pillars, sits on the page as an icon over its label, with no
    card or border (`components/PillarList.tsx`, #819).

#### Elevation & Modern

To maintain a modern, native feel and satisfy **Tenet 5 (Simplicity)**, the app focuses on
simple, blended colors.

- **Edge-to-Edge Immersive UI:** The app must blend seamlessly into the device's physical
  boundaries, extending the UI to the very edge of the screen at both the top (status bar)
  and bottom (home indicator/navigation bar).
  - **Immersive Canvas:** Eliminate "letterboxing" or hard-coded safe area gutters. The
    background content or navigation bars should bleed into the system safe areas (using
    `viewport-fit=cover` for the web/PWA preview).
  - **Hardware-Software Synergy:** Like the YouTube app, this design choice removes the
    visual separation between the app and the device hardware, reinforcing the "Digital
    Sanctuary" metaphor by making the interface feel like an integrated environment rather
    than a window inside a frame.
  - **Status bar icons:** The theme's: dark in the light theme, light in the dark. Over
    a dark picture that sits under the status bar (the launch splash, and the Library's
    and the hymnal page's carousels), they're light: show `LightStatusBar`
    (`components/LightStatusBar.tsx`) while the page is focused. Don't use React
    Native's `StatusBar` alone, or give a screen its own `statusBarStyle`. On iOS the
    screens set the status bar (`UIViewControllerBasedStatusBarAppearance`, which apps
    built with the iOS 27 SDK must use), and the root Stack gives every screen the style
    (#733).
- **Header Opacity:** The top header is completely opaque (using the base background
  color) to provide a solid anchor for the "Digital Sanctuary."
- **One floating tab bar on every system (#589).** iPhone, iPad, Android and the web
  share one design (`components/CapsuleTabBar.tsx`), as iOS 26 floats its tab bar: the
  four tabs in a rounded capsule above the bottom edge, 16 points from a phone's sides
  and at most 520 points wide. It's white in the light theme and the brand's night blue
  (#00405C) in the dark (`floatingSurface`), with a hairline and a soft shadow, so it
  stands clearly apart from the page, since text scrolls under it. The strong contrast
  is for older members with presbyopia: a surface only a shade off the page (the first
  design, #FAF4EF and #14130F) blended into it for them, and only white and blue made
  the bars and buttons feel on top of the page and pressable. Don't soften it. The selected tab is
  primary blue on light blue, or gold on a deeper night blue (`floatingSelected`); the
  others take the muted ink. Its icons and labels follow the app's text size,
  which the systems' own bars wouldn't. On iOS it sits partly within the home
  indicator's inset, as iOS's own bar does; on Android, wholly above the gesture bar or
  the three buttons (`getCapsuleBottomGap`).
  - **Pressing a tab slides the selected tab's pill to it** in a quarter of a second, on
    the native driver, before the tab's page has drawn (#704). With Reduce Motion (iOS)
    or Remove animations (Android) on, it moves at once. On Home's own pages no tab is
    selected and there's no pill; the next tab pressed gets it without a slide. There's
    no Android ripple: it ignored the pill's round ends and flashed a square behind the
    tab.
  - **Pages run to the bottom edge** and scroll under it, and under the Bible's card,
    fading out in a soft halo of the page's own colour (`FloatingHalo`): about
    three-quarters opaque at a bar's edge, half 6 points out, and gone about 25 points
    out (#681).
    - The halo hugs each bar on every screen, phones included, so covers, cards and
      text show beside and below the bars as they scroll, and the bars float over the
      page. On a phone the Bible's verses are no wider than its card, so little shows
      beside it there.
    - On the Bible, the card draws the halo around the capsule too, under the card.
    - (Before #681, the page faded out above the bars and was solid below that, edge
      to edge.) Every tab page
    ends with `TabBarSpacer`, so its last lines can scroll clear of it.
  - **The Bible's audio and chapter controls float in a card of their own** above the
    capsule, as iOS puts a player above its tab bar: the same floating surface, as wide as
    the capsule on a phone and up to 640 points on a tablet, with its pills and round
    buttons looking like the selected tab: light blue with blue words and icons, or a
    deeper night blue with gold (`getDockControlColor`, `getDockControlContentColor`),
    edged in the theme's outline, or in a brighter gold on the dark theme's blue so their
    edges stand out at least 3:1 (`getDockControlBorderColor`). While the sleep timer is
    on, its button fills in like the play button: blue with a white icon, or gold with a
    dark one. When the tab bar hides while reading, the card slides down into its place.
    - **In a narrow card**, such as an iPad's 320-point Slide Over window at its 150%
      text, everything still fits inside the card (#681). The audio row's five buttons
      narrow the gaps between them, then shrink together, but never below 44 points
      (`getAudioControlRowLayout`). The book, chapter and verse pills give up room in
      order: "Verse" becomes "Vs.", then the pills drop their arrows, and only then
      does the book's name become its published abbreviation, such as "Ps" or 詩, with
      the arrows back if they fit beside it (`getDockPillLabels`,
      `getBookPillAbbreviation`). Each pill stays at least 44 points wide, a tap
      target. The book is always named, never cut to "…" alone.
    - **Book names when the Bible is in another language (#723):** the book pill is a
      control, so it names the book in the app's language alone, as the Verse pill
      does: Psalms in an English app reading the CUV. One name keeps it inside the card.
      The book, chapter and verse lists, and what shows a verse's words (search results,
      saved verses, a verse's popup), name it in the translation's language with the
      app's in parentheses: 詩篇 (Psalms) and 第 3 節 (Verse 3) in the lists, 詩篇 23:1
      (Psalms) in a reference. When both don't fit on a line, the name in parentheses
      moves whole to the next, never broken inside. A translation in the app's language shows
      one name, as before, and Traditional and Simplified Chinese count as one language.
      In two-translation reading, the main translation's language comes first
      (`services/BibleNames.ts`).
    - **The Bible's book list (#807, #866):** each group of books, such as Law or
      Gospels, is a lightly shaded, rounded box. A darker panel as tall as the group
      holds its title, so the title clearly belongs to all its books. A title on its own
      beside the list looked as if it belonged to one book (`components/BibleBookList.tsx`).
      - **Title direction, set for each app language** (`getBookGroupTitleDirection` in
        `constants/BibleSections.ts`): vertical, with upright characters, in Chinese, and
        normal text in English, Spanish and any other language that isn't naturally
        written vertically. Latin letters are never sideways or stacked. A reader of each
        new language should approve its titles. The styles use start and end, not left
        and right, so the list can flip for a right-to-left language.
      - **Colors:** titles and panels are neutral. Of the books and titles, only the
        selected book uses the primary color. Its check mark is just after its name, and
        may use the empty space at the row's end, so fewer names leave it on a line of its
        own. Testament headings use the color too, on their own lines above the boxes:
        centered, 18 points at 100%, and smaller only where one of their words wouldn't fit
        whole. They divide the list, so they line up with neither the books nor the
        titles. The chapter and verse lists' rows stay at the start, as Material asks
        ([Lists](https://m3.material.io/components/lists/guidelines)): the main text in
        the same place in every row. On the light theme's white sheet, the box is `surface` and the panel is `background`.
        Elsewhere, either one may be too close to the sheet's own color, or near black or
        brown on the dark theme's blue. There, `onSurface` is mixed into the sheet's
        color: 5% for the box and 13% for the panel. The light web popup keeps the
        `surface` box and uses the 13% panel. Text is at least 4.5:1 on all of them. The
        shades are only decoration, so the gaps, rounded corners and full-height panels
        also have to show the groups (`getBookListColors`).
      - **Groups of one book:** Acts and Revelation have a box but no title, which
        would repeat the book's name.
      - **Long groups:** the title moves with the scroll to stay in the middle of the
        part of its panel that shows, and never leaves the panel. Only a transform moves
        it, so no row does.
      - **Large text or long names:** if a title's word doesn't fit on one line, a
        vertical title is taller than its group (with each book on one line), or a word
        in a book's name doesn't fit beside the panel, every title goes across the top of
        its box, in a band of the panel's color. A Chinese name counts as one word. The
        text is measured as drawn, and nothing measured depends on where the titles are,
        so they can't move back and forth. A phone measures it before it draws the list,
        and again if the size changes; a browser, just after.
        - **Where a word still doesn't fit** with the titles across the top, as at an
          iPhone's largest text, the padding narrows first, from 16 points to no less
          than 6. With the box's 10-point margin, that leaves a book's name as much room
          as it would have with no box.
        - **Then all the titles shrink together**, just enough to keep every title word
          on one line, but never below 13 points at 100%: the size the headings were
          before the boxes. Each half-point size from 17 to 13 is measured, since a phone
          needn't enlarge them all alike. They grow back when there's room. Only titles
          across the top shrink: titles beside the books go across the top instead, and
          a book's name never shrinks, so a name too wide for the whole row still breaks,
          as it did before the boxes (`getRowPadding`, `getAcrossTitleSize`).
      - **Screen readers** read each title once, whole, as a heading before its books.
        Beside its books, a thin, unseen heading above the first one says it, and the
        title itself is hidden from them.
  - **The header's buttons match the bars:** the back button, the page title, the search
    bar, and the Bible's translation, saved-verse, help and search buttons float on the
    same surface, with the same hairline and shadow (`getFloatingSurfaceStyle`), so a
    page's top matches its bottom. Their icons are grey, like the tab bar's other tabs;
    blue, or gold in the dark theme, marks what opens a list or shows a state: the back
    button, the translation button's names and arrow, like the Bible card's pills, and
    the saved-verse button once a verse is saved. A page's title stays on one line,
    drawn a little smaller where it must be, down to 80%, and past that wraps only
    between its words, in Chinese too: at 150%, 中文讚美詩 — 505 版 beside the
    search button left 版 alone on a line (#797). The translation button has no 文A icon
    (from 1.7.0): each translation's language badge, EN or 繁, about the icon's size and
    in the pills' colors, says which language it is, and leaves room for the names.
  - **Contrast (#669):** high contrast, the white and night blue above, is the default.
    Members who'd rather have softer colors choose **Standard**, for light mode and for
    dark mode each, since a member may switch, or the System or Sunrise/Sunset theme
    switches for them: the bars, the card and the header's buttons a shade off the page,
    the light theme's own warm surface (`#FAF4EF`) or a warm brown in the dark
    (`#211F18`), with the selected tab, the card's pills and the header's EN and 繁
    badges on the light blue or a deeper gold-brown (`#3B3423`,
    `STANDARD_FLOATING_COLORS`). Every text and icon on them still reads at least 4.5:1.
    - Asked at first-launch setup's last two steps ("Which is easier to read in light
      mode?", then dark mode), and once after the update that brought it, with only
      those two questions (`constants/WhatsNew.ts`, keyed by version). From 2.0.0, a
      page of what members can do (`components/WhatsNewFeatures.tsx`) follows, and those
      already asked the questions see only that page. A later release can change the
      page, or leave the version alone so nobody sees it again. The church's own
      announcements (#562) are separate: they're in the bulletin, with an optional
      Friday notice from 2.0.0 (#709). Changed any time under You → Contrast.
    - The question after an update is setup's own full screen and contrast steps
      (`components/SetupScreen.tsx`, `ContrastStep`), not a popup, so the popups' 65%
      height limit doesn't apply (#708). In a popup, the buttons' row pushed Standard
      below the fold on a phone. It goes on as setup does: a tap on a picture only
      chooses it, Next goes to the next page, and Done, on the last, finishes. Every page but
      the first has Back, and a single page has no step dots.
      When a tap on a picture went on, a tap on high contrast, chosen already, seemed to
      do nothing. It asks questions, so it has no X and can't be dismissed.
    - Each shows a picture of the tab bar in each look, high contrast first, one above
      the other, since many older members wouldn't know the word. Where both pictures
      wouldn't fit above the buttons that way, at a large text size or on a short
      screen, they sit side by side, so both show without a scroll (#708); the words
      under them may still scroll.
    - A designer's advice settled the default: contrast is usually the default, and the
      members it bothers, mostly younger, change it.
  - No Liquid Glass and no Material bar: the app's design has neither anywhere else.
- **First-launch setup (#523, #681)** fills the screen in the page's colour, one question
  a step: the language, the text size, the theme, then the contrast for light and for
  dark mode. Each step's title is large, its choices scroll in a column at most 560
  points wide, and Back and Next stay at the bottom, below five progress dots outlined
  in blue (gold in the dark theme), the current one filled and wider.
  - A tap on a choice only chooses it, and the language, size or theme changes at once.
    Next, then Get Started, is the only way on, so it works the same whether the member
    keeps the choice each step starts with, such as English or high contrast, or picks
    another (#708). Finishing setup saves every choice, the contrasts included.
  - The contrast question after an update uses the same full screen, steps and buttons
    (`components/SetupScreen.tsx`, `components/SetupAction.tsx`), ending on Done
    instead of Get Started (#708).
  - Members choose by pictures, not words alone, as with the contrast pictures:
    - each language is a card with a picture of the tab bar in that language;
    - each theme is a card with a picture of a page and its tab bar in it, light and dark
      side by side for System and Sunrise/Sunset;
    - the text size step shows John 3:16 at the chosen size, above the four sizes. Sizes
      between them are under You → Text size, which the step says.
  - The language and theme cards sit one a row, so their pictures have room.
  - The You tab's Language and Theme sheets show the same cards
    (`components/SettingChoices.tsx`), as its Contrast sheet shows the contrast
    pictures: Theme's with each choice's description under its name, and Language's
    with each language named only in its own language, as setup does (#867), since a
    second line in English filled half of each card. Each stays a sheet, not a page of
    its own: one choice doesn't need a page.
- **Absolute Positioning & Offset:** Global navigation elements are positioned absolute.
  To prevent initial overlap, screens must apply a `paddingTop` equal to the total header
  height from `useGlobalHeaderHeight()`: the status bar plus 64px at 100% text size.
  The header grows with the app's text size and with the phone's text size up to 1.35×
  (`hooks/useGlobalHeaderHeight.ts`).
- **Boundary Definition:** What floats over a page (the capsule, the Bible's card, the
  header's buttons) takes only a hairline in the theme's subtle outline token and one soft
  shadow (`getFloatingSurfaceStyle`). Do not add strong dividers or decorative glass
  effects.
- **Popups are bottom sheets** ([#867](https://github.com/New-York-Chinese-Seventh-day-Adventist/sda-church-app/issues/867)),
  following Apple's and Google's guidance. Both platforms use a sheet for
  supplementary content such as settings, pickers and details, and a centred dialog
  only for short alerts and questions
  ([Apple: Sheets](https://developer.apple.com/design/human-interface-guidelines/sheets);
  [Material: Bottom sheets](https://m3.material.io/components/bottom-sheets/overview)).
  A sheet comes up from the bottom, where a thumb reaches, and is the platform's own:
  iOS's sheet and Android's Material bottom sheet, which VoiceOver and TalkBack know.
  - **Which popups are sheets:** every popup that shows settings, a list to pick from or
    details: the Bible's Reader languages, book, chapter and verse lists, a verse's
    details, with its hymns, Audio settings and the sleep timer; You's Text size,
    Language, Theme, Contrast and Share the App; Offline Bible Audio's narrators; Give's
    Other Sponsors; what a hymn in the bulletin opens (#757); and a children's lesson's
    download, which shows a task's progress,
    and Android's guidance is not to block the app with a progress dialog
    ([Android: Dialogs](https://developer.android.com/develop/ui/views/components/dialogs)).
  - **Centred dialogs stay** for questions and alerts: `showAppAlert`'s (Use mobile
    data?, deleting a download, Not enough space, and the like), the Bible's "No
    connection" (#801), the web's install prompt and interrupted-audio note. **Full
    screens stay** where chosen: saved verses, so more of them show at once (#750),
    first-launch setup, and the contrast question after an update (#708).
  - **How tall a sheet opens** (`height` on `AppSheet`, `components/SheetDetents.ts`):
    - **Fit to content** for a short sheet: it's the height of what's in it, up to
      about half the screen. Material's sheets fit their content by default
      (`behavior_fitToContents` is true), and a sheet resting lower "should have enough
      height to indicate there is extra content"
      ([Material Components: Bottom sheet](https://github.com/material-components/material-components-android/blob/master/docs/components/BottomSheet.md)).
    - **Half height (the medium detent)** only when the top part is useful by itself
      and the rest is more of the same. Apple's example is the share sheet, with "the
      most relevant items within the medium detent… To view more items, people can
      scroll or expand the sheet"
      ([Apple: Sheets](https://developer.apple.com/design/human-interface-guidelines/sheets)).
      The sheet expands to its content's height, or full height.
    - **Full height (the large detent)** when the content is more useful whole: a
      choice made by comparing every option, a form, anything you'd otherwise scroll to
      understand. Apple: "you might not want to support the medium detent if a sheet's
      content is more useful when it displays at full height" (Sheets).
    - **The current choice shows when a sheet opens, always.** A list that scrolls
      scrolls to it (`useRevealWhenSelected`, `RevealIfSelected`, and `PopupFlatList`'s
      `selectedIndex` in `components/PopupScrollView.tsx`).
    - **Scrolling a half-height sheet expands it first**, then scrolls its content:
      each platform's default. Apple: "A resizable sheet expands when people scroll its
      contents or drag the grabber" (Sheets); Material's nested scrolling
      (`behavior_draggableOnNestedScroll`, true by default) does the same.
    - The height is a share of the screen, so it doesn't grow with the text size; the
      content scrolls instead.
    - Each sheet's height, and why:
      - Language, Theme, Contrast: full height. A choice made by comparing the
        pictures; the current one shows.
      - Reader languages: full height. Comparing translations, with its switches at
        the foot.
      - Text size: its whole content's height, up to full, held while it's open, so the
        preview and buttons don't move as the text grows.
      - Share the App: its whole height, so the whole code shows to scan.
      - Offline Bible Audio's narrators: their whole height, to compare what's on the
        phone.
      - Give's Other Sponsors: its whole height, so the church's EIN at its foot, which
        a grant needs, shows.
      - A bulletin hymn's choices: their whole height, since it's a choice between them.
        At half height, 200% text would hide the piano. Where they're taller than the screen,
        they scroll.
      - The Bible's book, chapter and verse lists: half height, the current one in the
        middle; the rest is more of the same.
      - A verse's details: fit, or half height when long; the verse first, with Save
        and Share in its title row, its notes and original language below, and its
        hymns at the foot (#870).
      - Audio settings: fit, or half height when long; the narrators first, Listen
        offline and the source below.
      - Sleep timer, a children's lesson's download: fit; they're short.
  - **Closing and resizing:** an X in the title row, a tap on the dimmed page above,
    a swipe down, and Android's Back. A grabber at the top also expands the sheet on a
    tap, so dragging is never needed; on Android, a double tap on it closes the sheet,
    as Material's does. Scrolling up a half-height sheet expands it first.
  - **Where the X goes:** where each platform puts a sheet's close button. On the
    iPhone and iPad, the leading (left) edge, with the title centred. Apple's Sheets,
    updated 2026-03-24: "for sheets with a single view, the Cancel button belongs on the
    leading edge of the top toolbar." On Android, the trailing (right) edge. Material's
    bottom sheet has no close button: its parts are a container, an optional drag handle
    and the scrim, and it closes by a tap outside, a swipe or Back
    ([Material Components: Bottom sheet](https://github.com/material-components/material-components-android/blob/master/docs/components/BottomSheet.md)).
    So the app keeps an X for older members where Material's modal side sheet, its sheet
    with a title row, puts its close icon button: at the title row's trailing end,
    opposite an optional back button
    ([Side sheet](https://github.com/material-components/material-components-android/blob/master/docs/components/SideSheet.md)).
    The web's popups keep theirs at the end too (`PopupHeader`).
  - **Buttons in the title row** ([#870](https://github.com/New-York-Chinese-Seventh-day-Adventist/sda-church-app/issues/870)):
    a sheet whose content is what the member came for may put its actions beside its
    title as round icon buttons, so they take no row of their own: the verse sheet's
    Save and Share (`headerActions` on `AppSheet`, `SheetTitleButton`).
    - **At most two.** A long title, such as the Spanish "Luke 2:14 (Lucas)", already
      wraps beside them, so a third action gets a section of its own in the sheet.
    - **The X apart:** on Android and the web the title starts at the leading edge, as
      in a Material sheet's header, and the X sits 16 dp beyond the last action's
      48-dp target, twice the 8 dp Google's guidance asks between targets
      ([Android Accessibility Help: Touch target size](https://support.google.com/accessibility/android/answer/7101858)),
      so a slip off Share doesn't close the sheet. On iOS the X is at the other end.
    - **Each at least 48 points across,** the X's size, and no larger past it, so the
      row never wraps. The main action is filled, blue or gold, and the other the Bible
      card's pills' light blue or deeper night blue with a blue or gold icon.
    - **No visible label, so** every one has a screen-reader label, and on Android a
      long press shows it as a tooltip below the button until 1.5 seconds after the
      finger lifts, as Android's own tooltips do
      ([`ViewConfiguration`](https://android.googlesource.com/platform/frameworks/base/+/refs/heads/main/core/java/android/view/ViewConfiguration.java),
      `LONG_PRESS_TOOLTIP_HIDE_TIMEOUT`); on iOS VoiceOver reads it, as for
      Apple's bar buttons. The web shows the tooltip too. It's drawn in the sheet, not
      in a Portal, which would be under Android's native sheet.
    - **A toggle shows its state** in its icon, filled or outline, as each platform's
      bookmark does, and screen readers hear it as selected.
    - **The title stays readable beside them:** on one line, drawn smaller down to
      80%, as a page's title is (#797); past that it wraps between its words, smaller
      only where a word wouldn't fit whole (`fitPopupTitleScale`).
  - **Look:** the platform's own corners, and `sheetSurface`: white, or the warm
    off-white in standard contrast, in the light theme; the page's
    near-black (#080808), or warm near-black (#211F18) in standard contrast, in the dark. It's the floating
    bars' colour everywhere but the dark theme's high contrast, where a whole sheet
    of their night blue was too much blue. There, night blue is for the chosen card
    (`sheetControl`). In every theme, the other cards are plain (`surface`). So a sheet stands out from the dimmed page as the tab bar does from the page,
    with no outline of its own. The grabber and the dim follow the app's theme, not
    only the phone's, as the keyboard and the system's pickers do: the app tells the
    system its light or dark (`Appearance.setColorScheme`), or leaves it to the phone
    under System.
  - **iPad and tablets:** the iPad shows Apple's centred form sheet, which the system
    sizes, as Apple's guidance prefers for iPadOS; the detents and grabber apply only
    at a narrow width, such as Slide Over. An Android tablet shows a bottom sheet at
    most 640 dp wide, Material's default.
  - **The web has no native sheets**, so its popups stay centred, with the shared
    corners and canvas (`getPopupSurfaceStyle`), and at most 65% of the screen tall
    (`POPUP_MAX_HEIGHT_FRACTION`).
  - **With animations off** (Android's Remove animations, iOS's Reduce Motion), a sheet
    appears in place at once. react-native-screens' Android sheet stayed below the
    screen then, with only its dim showing, so the app patches it before each Android
    build (`scripts/patch-react-native-screens.cjs`).
  - **Sheets never make Android's main thread wait for JavaScript.** When JavaScript
    was waiting for the main thread too, as it does each time it reads the Bible audio
    player, the app froze (#888). The same script patches the one event in
    react-native-screens' sheet that did.
  - **A sheet's content has its width from the start.** Android's sheet tells React
    Native its size only once it's on screen, and JavaScript takes that in when it's
    free, so `AppSheet` lays its content out at the width it should have: its window's,
    less what's down its sides, up to Material's 640 dp. The sheet's real size replaces
    it when it comes.
  - **A sheet's content has the height its sheet is at.** Its size goes in the update
    that opens it, since the phone sets where it rests only then, and it stays at the
    height the member chose when its window changes size, as the phone's sheet does.
  - **A sheet opens again at least a second after it closed** (`SHEET_REOPEN_GAP_MS`),
    once its last native sheet has gone, on Android and iOS alike (#905). The Bible's
    menus take turns in one sheet, and Chapter opened within about a second of another
    menu could stay where that menu rested, with the page's bars below it. A tap in
    that second isn't lost: the sheet opens when it ends.
  - **One component:** `AppSheet` (`components/AppSheet.tsx`) draws every sheet, with
    react-native-screens' `FormSheet`. It's from that package's experimental API
    (`react-native-screens/experimental`), its only native sheet that isn't a route:
    the stable one, Expo Router's `presentation: 'formSheet'`, would make every popup a
    route, and draws no grabber on Android. Only `AppSheet` imports it
    (`test/app-sheet.test.ts`), so moving to the stable API later changes one file.
  - Show one sheet at a time, and close a sheet before showing an alert: a centred
    dialog draws in the app's own window, under a native sheet.
  - **Something native after a sheet**, such as Quick Look or the in-app browser, opens
    only once the sheet has finished closing. iOS presents a screen only over one that's
    staying. The children's lesson's Quick Look failed while its sheet still slid
    away, so the lesson opened in the browser instead (#867). `AppSheet`'s `onClosed`
    says when a sheet has gone, and `useAfterSheetCloses` (`hooks/useAfterSheetCloses.ts`)
    waits for it. If the sheet never says so, it goes on after 3.5 seconds anyway. It
    can't be much sooner: a sheet closed while still opening opens all the way first.
- **Dialogs:** Every popup is the app's own, never the system's alert (`Alert.alert`),
  which on Android looks unlike the rest of the app. A dialog is centred, with the shared
  corners and canvas (`getPopupSurfaceStyle`), and at most 65% of the screen tall at any
  text size, scrolling beyond that. One that only says something has an X in its title
  row and no Close button. One that asks a question has its answers as buttons, stacked so
  large text fits, the main one first and Cancel last, and no X; a tap outside it answers
  Cancel. Code shows a notice or question with `showAppAlert`
  (`components/AppAlert.tsx`), and `test/app-alert.test.ts` fails on a system alert.
- **Tappable rows** ([#757](https://github.com/New-York-Chinese-Seventh-day-Adventist/sda-church-app/issues/757)):
  A line of a page that opens something is a row to tap, not a line with a big button
  under it. The bulletin's hymns, Bible verses and lesson came first; other pages can use
  it later. Code draws it with `TappableRow` (`components/TappableRow.tsx`).
  - **Look:** an icon in a circle (`primaryContainer`) that says what kind of thing it
    opens, such as a note for a hymn, then the words, then a ›. The icon and the › are
    blue, or gold in the dark theme (`primary`). The words are the page's own colour, no
    heavier than normal: blue or gold words would look like section headings, which are
    that colour. All its colours are in one place, `getTappableRowColors`.
  - **Only a row that opens something gets them.** A person, an empty slot or a withheld
    name is plain text, with no icon and no ›. The icon and the › show that a row can be
    tapped by their shapes, not by colour alone, and each is at least 3:1 in both themes
    and both contrasts (`test/tappable-row.test.ts`).
  - **The whole row is the tap target,** at least 48 points tall. While it's pressed, it
    fades on the circle's colour.
  - **Size:** the icon, its circle and the › grow with the words and line up with the
    middle of their first line. They follow the words as drawn, measured out of sight,
    since Android 14 and later don't enlarge all text alike. Words wrap between them and
    never break: where the icons would leave them less than 60% of the row, as at 200% on
    a 320-point phone, or a word too little room, as with "1 Tesalonicenses" at 200%, the
    words go under the icons and take the whole width. The hidden box they're measured
    in has no height of its own: on a phone, though not in a browser, that would make
    them measure 0 tall. Rows in one list can share that layout (`IconTextRow`'s
    `alongside`), as the hymn sheet's choices do.
  - **Screen readers** hear one button, or a link where it opens outside the app or on a
    web page, with a label that says what it is, such as "Hymn 12, Joyful, Joyful, We
    Adore Thee", and any note under the words, such as "No Chinese version".
  - **One destination in the app opens at once; several open a sheet.** A Bible reference
    opens the reader, and a number its hymnal has no hymn for opens the hymnal. Any other
    hymn opens a sheet (`components/BulletinHymnSheet.tsx`) titled with its number and
    name, with only the choices it has: **Hymnal**, **Piano only** and **With singing**.
    Each choice says where it goes, and Hymnal that the words or sheet music are on a web
    page, in Simplified for a Chinese hymn (#795). A song no hymnal has opens the sheet
    too, with only **Search YouTube**, so nothing opens YouTube without saying so first.
    The lesson opens its web page in the in-app browser at once.
  - **Offline (#805):** the sheet's YouTube choices are dimmed, say "Needs the internet",
    show a no-Wi-Fi icon in place of the ›, and open nothing. A line above them says
    there's no connection, and screen readers hear it when it appears. Only the icon and
    the name are dimmed: the reason, which has to be read, keeps its full colour. The
    sheet follows the connection while it's open (`hooks/usePhoneOffline.ts`) and asks
    the phone again at the tap. If the phone says it's online, the link opens as usual,
    and one that can't open shows the app's usual message. Hymnal always works.
  - **A saved copy, offline (#805):** when the page shows a copy it read from the phone's
    storage and the phone is known to be offline, one line under "Updated" says "Offline:
    showing the saved copy." It repeats no time, and never appears beside the "Couldn't
    update" notice, which says it already. It follows the connection
    (`hooks/usePhoneOffline.ts`) without downloading anything, and shows nothing while the
    phone can't say.
- **Switches:** A setting that's on or off, such as the Bible's Dual-language reading and
  pinyin, is one row: its name, a line about it, and a switch. A tap anywhere on the row
  turns it on or off, since older members tap the words, not the small switch (#798). A
  screen reader hears one switch, with its name, the line as its hint, and whether it's
  on. Code draws it with `SwitchRow` (`components/SwitchRow.tsx`); Offline Bible Audio's
  Download notifications row, below, was already one control, with the same switch
  (`MenuCardSwitchVisual`). `test/switch-row.test.ts` fails on a switch drawn alone.
- **Notifications:** The app's notifications are few, quiet, and only ones the member asked
  for (Tenet 7). There are two kinds: a Bible audio download the member started (#610), and
  the notice of a week's announcements on Friday morning (#709).
  - **Bible audio downloads: what they say, by phone.** None is needed for a download to go
    on in the background; they only show it.
    - **Android 14 and later:** while chapters download, the download's
      progress ("Mandarin (Chinese Union Version): 312 of 1,189 chapters"), with Stop; then
      "Downloaded", or that it waits for Wi-Fi or a connection. Android requires a
      notification while the app's own download job runs, so with the member's notifications
      off it's the quiet kind: minimized, with no status bar icon, and gone when the job ends.
      Without the permission, Android shows the job only in its Task Manager.
    - **iPhone:** a word when a download finishes, or couldn't, while the app is out of
      sight. iOS shows no progress for a background download.
    - **Android 13 and lower:** nothing of the app's. The system's own download notification
      shows the chapters, as Android requires for them to download while the phone is locked.
  - **Downloads: asked at need, never at launch.** The first time a download of a section of
    several books or more starts, the app's own popup asks first, since the phone's question
    can't say why: what the notifications are for, that the download keeps going either way,
    and that the page's switch turns them on or off. Only **Allow** brings the phone's
    question. After **Not now**, the app asks once more at most, at the next Testament or
    whole Bible, and then never. Turning the switch on asks the phone at once, or opens the
    app's settings where the phone won't ask again.
  - **Downloads: one switch.** **Download notifications**, on Offline Bible Audio, below the
    narrator, with the downloads it's about: a row with just its name and its switch. It
    shows on only when the member wants them and the phone allows them.
  - **Announcements: what it says, and when.** "Announcements · Queens", with the week's
    announcements for the member's location (the bulletin tab they last chose), in the app's
    language, each on its own line. A tap opens the bulletin. It comes on **Friday at 9 am**,
    with what the sheet's Announcements cell said when the phone last checked: nobody presses
    anything to send it, an empty cell sends nothing, and an edit before Friday morning
    changes what goes out. A phone that only hears of it later on Friday posts it then, but
    never after sunset or 8 pm, so none comes during the Sabbath, and nothing more comes if
    the cell changes after. At most one a Sabbath. Android may deliver its alarm
    [up to an hour late, or later under battery saver](https://developer.android.com/develop/background-work/services/alarms/schedule).
    It makes no sound and doesn't vibrate. The phone checks the bulletin when the app opens
    and every few hours in the background; some iPhones, which decide when an app may check,
    only once the app is next opened. See
    [Notifications](feature_designs/announcements.md#notifications-709).
  - **Announcements: off until turned on, never asked at launch.** Phones can't have them on
    from the start: iOS and Android 13 and later ask first. So the bulletin's
    **Announcements** box always has a switch for them on a phone (#933), on or off, with
    no popup during the service: **Notify me**, with "Friday 9 am only" under it, below
    the week's announcements, or, in a week with none, the line "Don't miss future
    announcements, once every Friday 9 am" beside it. Before the bulletin has loaded, or
    when it couldn't, the box comes below the page's message in that second form.
    Turning it on brings the phone's question; where the phone won't ask again, or the
    member turned the Android channel off, it opens the phone's notification settings for
    the app instead, and a line under the switch says so. Its words keep the reader's size
    until the widest no longer fits beside the switch, then shrink just enough to stay
    whole (`useWordFit`), and the whole row is the switch, so it stays easy to press. The
    web has no switch.
  - **Announcements: one setting, two switches.** **Announcement notifications**, in the
    You tab's settings, with "On Friday mornings, when there are any", is the same setting
    as the bulletin's switch, so the two always agree. It shows on only
    when the member wants them and the phone allows them. On Android it's also its own
    channel, **Announcements**, which the member can turn off in Android's settings, and the
    switch then shows off; turning the switch on there opens that channel's settings. iOS's
    Settings give this app one set of notification switches
    ([Apple](https://support.apple.com/guide/iphone/change-notification-settings-iph7c3d96bab/ios)),
    with none for each kind, so the app's switch is that.
  - **Never:** badges, reminders to come back, sounds, marketing, or anything sent from a
    server. They're made on the phone, so nothing about them leaves it, and Data safety and
    App Privacy don't change.
  - **Why the permission isn't dropped after each one:** iOS can't take back leave once
    given, and on Android asking each time would nag, and Android stops showing its
    question after two refusals
    ([Android](https://developer.android.com/training/permissions/requesting#handle-denial)).
    So the app limits what it does instead:
    `test/notification-guard.test.ts` fails if anything but `modules/bible-audio-downloads`
    and `modules/announcement-notifications` posts a notification, or anything but those
    modules and their services asks for the permission.
  - **Anything new,** such as event reminders (#49), needs its own decision, and an update
    to this policy, first.
  - **Not one of these: the media controls** the phone shows while Bible audio plays, on
    the lock screen and in the notification shade. They name the chapter as the recording
    reads it, as a shared verse does (#723), such as 約翰福音 第 3 章 for the Chinese Union
    Version or John 3 for the BSB, and under it the narrator in the app's language, as
    Offline Bible Audio names it, such as 粵語（和合本）, never the host a chapter streams
    from (#804). When the next chapter starts, the same controls change their words and
    their progress bar starts again. The app doesn't publish them again mid-playback:
    that makes a new media session, and Android's shade drops its player when the old
    one goes. On Android, paused controls can't be swiped away until the app is closed
    from the recent apps screen. Android doesn't let anyone dismiss a media notification while
    its playback service runs in the foreground
    ([Android 14 behavior changes](https://developer.android.com/about/versions/14/behavior-changes-all#non-dismissable-notifications)),
    and expo-audio 58 keeps that service in the foreground while paused, where Media3's
    own service lets it go 10 minutes after a pause
    ([`DEFAULT_FOREGROUND_SERVICE_TIMEOUT_MS`](https://developer.android.com/reference/androidx/media3/session/MediaSessionService#DEFAULT_FOREGROUND_SERVICE_TIMEOUT_MS())).
- **Future-Proofing:** It shifts your design from "Standard App" to a custom "Digital
  Sanctuary."

#### Opening the app

The phone's own launch screen is plain brand blue (`#00405C`, from `expo-splash-screen` in
`app.json`). The app's first screen takes over in the same blue, and the church symbol is
drawn as if with a pen, from the bottom up, at half the screen's width, in under a
second (`components/LaunchSplash.tsx`, `components/LaunchDrawing.ts`, #538). It runs on
the UI thread with Reanimated and `react-native-svg` while the app loads underneath, and
the blue fades once both are done. A tap skips the drawing. It plays only when the app
starts, not when it comes back from the background. With Reduce Motion (iOS) or Remove
animations (Android) on, the finished symbol shows still. The key-screen builds and the
web skip it.

The drawing can only start once the app's code has loaded, and by then the app is
nearly ready, so most of the drawing's length is added to the time the app takes to
open. On November 1, 2026, the church chose to keep the drawing but keep it short.
Keep it under a second if you change it. The brand rules it follows are in
[LEGAL_BRANDING.md](LEGAL_BRANDING.md#the-launch-animation).

#### Wide screens: iPad, tablets, and foldables

The app is one layout that follows the window's width, not a separate tablet design
(#324). Older members read on iPads for the bigger text and screen, so a wide screen
shows the phone's pages larger and roomier, not more on each page:

- **Text starts at 150% on a tablet**, not a phone's 125% (`getDefaultTextScale` in
  `constants/AppPreferences.ts`). A tablet is held farther away, so at 125% its pages
  read small, and Text size's Reset returns to 150% there. A device counts as a tablet
  when its screen's shorter side is at least 600 points, Android's own line, which every
  iPad passes and no phone does; the web stays at 125%, since its wide windows are mostly
  computers. First-launch setup saves the size, so a foldable keeps the size it was set
  up with.
- **A centered content column.** A page's content grows to at most 720 points wide at
  the default 125% text (`CONTENT_MAX_WIDTH` in `constants/Layout.ts`) and stays
  centered, so lines of Bible text stay a comfortable length and a page's cards and
  buttons stay near each other. Larger text widens it in proportion, 864 points at a
  tablet's 150% and 1152 at 200%, so a line holds about as many words: members who chose an iPad for
  bigger text get the screen's width, not a narrow column of short lines. The size it
  follows is the app's text size times the device's (`useContentColumnScale`), since
  members enlarge text in either place. Phones are narrower than the column, so their
  layout never changes. Put a new page's content in the column with
  `contentColumnStyle(columnScale)`, and size anything that depends on the width from
  `getContentWidth(width, columnScale)`, not the window's width. On a tablet the Bible's
  text also gets 24-point margins, since a phone's 4 points would leave it against the
  screen's edge once the column fills the screen.
- **Full-width edges.** Banner images and the header still span the screen, so the app
  reaches the edges as it does on a phone (see Edge-to-Edge above). Their text and buttons line up with the column (`contentColumnWithin`). Rows
  that scroll sideways, such as the library's shelves, span the screen too, starting in
  line with the column.
- **Tablet sizes in the tab bar.** In a window at least 600 points wide the tabs get
  slightly larger icons and labels (`TABLET_TAB_BAR_MIN_WIDTH`). The system's own iPad
  tab bar would sit at the top, over the header, so the app draws its own at the bottom.
- **A third column of book covers** in a library shelf's grid once the column is 600
  points wide (`getLibraryGridColumns`), so covers stay a sensible size. Other grids,
  such as Home's cards, keep two columns, which the column keeps a phone-like shape,
  at every text size ([Grid Menu Card Text Size](#grid-menu-card-text-size)).
- **Sheets the system's size:** the iPad's centred form sheet, and an Android tablet's
  bottom sheet at most 640 dp wide (#867). **Dialogs at most 560 points wide**
  (`POPUP_MAX_WIDTH` in `styles/PopupStyles.ts`), centered as on a phone
  (`usePopupWidthStyle`, or `getPopupWidthStyle` for a dialog with side margins). Give a
  dialog that number, never a percentage width with a `maxWidth`: on iOS, Paper splits
  the two between its views, and an iPad popup filled 90% of the screen with its content
  in part of it.
- **Tab labels under their icons**, as on a phone. React Navigation's default puts each
  label beside its icon on a wide screen, far from it on a tablet.
- **Every way up on a large screen, portrait on phones.** The iPad turns to any
  orientation and can share the screen with another app or be resized, as iPadOS 26
  expects of every iPad app (Apple's
  [TN3192](https://developer.apple.com/documentation/technotes/tn3192-migrating-your-app-from-the-deprecated-uirequiresfullscreen-key)).
  Android tablets and unfolded foldables turn freely (#426). Phones stay in portrait on
  both platforms. In a narrow window beside another app, the layout is a phone's.

The release PR's screenshot run takes the iPad's pages in both orientations
([iPad key screens](operations/native-builds.md#ipad-key-screens)).

## Navigation Layout

### 1. Home (The "Pulse")

**Purpose:** Immediate relevance: today's verse, the Sabbath countdown, and the church's
main destinations for the week.

**UI:** A scrolling dashboard (`app/(tabs)/index.tsx`): the **Today's Verse** hero with
**Read Verse** and **Share Verse**, a Sabbath countdown card for New York, NY, and a grid
of cards for **Watch Livestream**, **Weekly Bulletin**, **Tithe & Offering**, **Hymnal**,
**This Week's Lesson** (Sabbath School lessons for adults and children), and **New Member
& Visitor**. Giving, the hymnals, and the staff list (**Meet Our Team**, under New Member &
Visitor) live here.

**Today's Verse (#858):** the same verse for every reader on a day, new at 6 AM. Most
days it's the one HelloAO's [Verse of the Day Convention](https://bible.helloao.org/docs/reference/datasets/verse-of-the-day-convention.html)
picks from AO Lab's curated list, so it matches other apps that follow the Convention;
on Christian holidays such as Christmas, that's one of the holiday's verses. The church
doesn't keep three of HelloAO's 14 holidays, All Hallows' Eve, All Saints' Day and Ash
Wednesday (`HOLIDAYS_NOT_KEPT`), so those days get an ordinary day's verse instead. On
the Sabbath it's one of the church's own picks (`SABBATH_VERSES`), since HelloAO's list
has none on the Sabbath, unless that Saturday is Christmas or another holiday the church
keeps. Each pick was checked against Bible Hub's texts of all four Bibles and reads well
on its own. Some are passages of two or three
verses, run together on Home and numbered in the widget. The list ships with the app,
and the text comes from the app's own Bibles, so it needs no network; a Bible that lacks
the day's verse shows the app's older list's verse for the day.
`npm run update:verse-of-the-day` refreshes the list when the daily dependency monitor
reports a change.

**Cards at large text sizes:** the cards stay two a row at every text size. Their
title, icon and card grow with the text size and stop together where the longest word
of their titles fills a half-width card. They never stack one per row, and no word
breaks. This is a design rule: see
[Grid Menu Card Text Size](#grid-menu-card-text-size), enforced in
`components/GridMenuCard.tsx`.

**Android home screen widget (#235):** **Today's Verse** can also sit on an Android
phone's home screen, laid out like YouVersion's Verse of the Day widget: the heading, the
reference, a light/dark button and a share button, and the verse with its number in the
phone's serif font, in the app's language. It leaves out the translation's name, which
YouVersion shows at the bottom, so the verse has the rest of the widget; the shared text
still names it. A verse longer than the widget's size stops at the end of the last whole
line that fits, as YouVersion's does. The colors are the app's: the primary blue on the
warm canvas, or gold on near-black, following the phone's light or dark mode. Android 12 and later switch it with the phone;
older versions at its next hourly redraw. A member whose phone is dark but whose wallpaper
is light, or the reverse, can tap the light/dark button. Each tap flips the widget's
colors. When the new look matches the phone's mode, the widget goes back to following the
phone. Each widget keeps its own choice. Tapping it opens the verse in the Bible reader,
as **Read Verse** does, and the share button shares it as **Share Verse** does. Once a
day, when Home loads the verse, it hands the widget the next week's verses, and the widget
shows the day's, so the verse changes within an hour of 6 AM without the app being opened.
After a week without the app, it keeps the last verse. iPhones don't have the widget. The
code is in `features/verse-of-the-day/`, `services/VerseOfTheDayWidgetData.ts`,
`modules/verse-widget/`, and `plugins/withAndroidVerseWidget.js`.

**Hymnal** opens the hymnal page (`features/hymnal/HymnalScreen.tsx`). A carousel of the
six hymnals, in the style of the Library's featured books, puts the app language's hymnals
first; swiping to one, tapping its dot, or tapping the little arrows on the banner's sides
(#447) shows its search and hymns below, in one list. Each hymnal keeps its own search. A
search also looks through the other five hymnals: their matches follow under
**In other hymnals**, grouped under each hymnal's name, the hymnal a cross-reference
table pairs with this one first (1985 ↔ 505). Each group is in
number order and shows its first 10 matches, with **Show all** for the rest. A number
leads each group with its hymn of that number, so "hymn 100" shows 1985's and 505's 100
with their titles, whichever hymnal is showing. Tapping a result shows that hymn in its hymnal. The page says nothing
matches only when no hymnal has a match. A hymn with a number in another hymnal shows it as a
chip, such as "Chinese 505 · 16" on a 1985 hymn or "English · 82" on a 505 hymn; tapping it
shows the hymn there. The chips
come from the cross-reference tables (see [Hymnal
integration](feature_designs/hymnal_integration_design.md#54-cross-references-between-hymnals)).
An English hymn's scripture reference is a chip there too, and opens the passage in the
Bible. A 505 hymn shows its 1985 equivalent's, in the app's language (詩篇 103:2-5), and
opens it in the Chinese Bible. Below each hymn, **With singing** opens its recording on YouTube or a search for it.
Most English and 505 hymns also have **Piano only**: the hymn's piano accompaniment, for a
church without a pianist.
Each hymnal's older route, such as `/home/english-hymnal?hymnNum=12` from a bulletin hymn,
opens the same page with that hymnal picked and just that hymn showing, marked, above
**Show all hymns**. The old English–Chinese hymn lookup's route opens the hymnal page.

**Tithe & Offering** (`app/(tabs)/home/give.tsx`) describes the ways to give, and its
buttons open giving sites in the in-app browser; the app takes no payment. **Give
Online** opens the church's AdventistGiving page. The **Donor-Advised Fund** card's
**Fidelity Charitable** button, for the sponsor the church prefers, opens Fidelity
Charitable's own grant link: its sign-in, then a grant with the church already chosen
by its EIN. The church needs no account or sign-up for it. **Other Sponsors** opens a
popup listing the other sponsors the card names, each opening its home page, as they
have no such link, with the church's legal name and EIN (#646). The card and the popup
name DAFgiving360 with its old name, Schwab Charitable. The sponsors are one list,
`DAF_SPONSORS` in `constants/ExternalLinks.ts`.

#### New Member & Visitor: two short paths

**New Member & Visitor** (`app/(tabs)/home/discover.tsx`, #823) walks a newcomer through
the church one step at a time. Before 1.10.0 it was a grid of six cards in no order a
reader could follow, and a guest's first questions (what to expect, why Saturday, whom to
ask) had no answer anywhere (#815, #816, #817).

- **The page:** the church's photo with the page's title; a choice of two paths, **I'm visiting**, chosen to begin with so the page is
  never blank, and **I'm new here**; that path's steps; then **Contact the church**.
  - **I'm visiting:** Your first visit, The Sabbath and our name, Meet Our Team,
    Fellowship.
  - **I'm new here:** Fellowship, Holy Bible, About Denomination, Joining the Church,
    Locations & History.
  - The paths are `NEWCOMER_PATHS` in `services/NewcomerPath.ts`.
- **Steps on a line:** each step is a full-width card with its title, a line saying
  what's inside, and an arrow. Beside it, a numbered circle is joined to the next by a
  line. An opened step's circle fills with a check mark, and the line fills down to the
  next step. Under the path's title, a count in words: "2 of 4 visited", or "4 steps" while
  none is, so an untouched page looks calm, not empty.
- **Your first visit** (`app/(tabs)/home/first-visit.tsx`, #815) is the visitor's first
  step:
  - each place, when it meets and when the worship service starts, its language, its
    address in English, as maps and drivers need it, and **Get Directions**, which opens
    Google Maps. These were a separate section stacked on the old cards in #808, which
    the church found crowded;
  - the nearest subway, bus and train, from the MTA's schedules, and parking
    (`CHURCH_TRANSIT` in `constants/ChurchData.ts`);
  - **What to expect:** dress, arriving, language, Sabbath School, children, lunch and
    the offering. Lunch, where newcomers go to the front of the line, stands out in a
    panel of its own, since the church most wants guests to know it;
  - then Contact the church.

  The times come from `SABBATH_SCHEDULES` in `constants/ChurchData.ts`, which Sabbath
  Worship reads too, so a changed time changes in both. The page shows the start of the
  morning and the service, and links to the full schedule rather than listing every
  event.
- **The Sabbath and our name** (`app/(tabs)/home/sabbath-and-name.tsx`, #816) is the
  visitor's second step: a sentence each on the Sabbath, Friday sunset to Saturday
  sunset, and on what Seventh-day Adventist means, then About Denomination for more.
- **Contact the church** (`components/ContactChurchCard.tsx`) has **Call** and **Email**,
  the church's phone and email that Fellowships' buttons use. It follows every path and
  is never a numbered step, so no one feels they must phone to finish. Once all of a
  path's steps are opened, it opens with "You've seen it all. We'd be glad to meet you
  this Sabbath."
- **Progress stays on the phone:** one saved item, `newcomer-path`: the path last chosen
  and the steps opened, with no dates, counts or account, and nothing sent anywhere.
  Fellowship, on both paths, is one page, opened once for both. **Start again**, under
  Contact the church once a step is opened, forgets the steps.
- **Kind, not pushy:**
  - Nothing is locked: every step opens at any time, in any order, and none is ever
    disabled.
  - Nothing marks a reader as behind: no red, no percentage, no reminder, no streak, and
    no badge on Home's card.
  - The page isn't shown on its own, at first launch or after it. People often get the
    app at church, where they need none of it, and a tutorial forced on them would
    follow people who never meant to start.
- **Motion:** coming back to the page after opening a step, its check mark pops in, the
  line fills down, and the next circle gives one soft ring: about 0.9 seconds in all,
  once. A touch or a scroll ends it, and with Reduce Motion (iOS) or Remove animations
  (Android) on, the finished state shows at once. Motion never carries meaning on its
  own: the check mark and the count say the same.
- **Large text:** the steps are a vertical list, which wraps at any size, where steps
  side by side would run out of room at 200%.
  - A step's title keeps its size until the widest word of the path's titles, such as
    "Denomination", would break inside. Then all the path's titles shrink together, just
    enough to keep it whole, and their cards' other words with them. Your first visit's
    lines do the same for a word such as Spanish's "Estacionamiento:".
  - The size comes from `useWordFit` in `components/WidestWord.tsx`, which tries the
    word at smaller and smaller sizes, out of sight, and takes the largest that fits.
    It never works one size out from another. Android 14 and later
    [don't scale all text alike](https://developer.android.com/about/versions/14/features#non-linear-font-scaling):
    at their largest font they enlarge small text more than large. Until #897's fix,
    titles given 85% of their size were drawn at 96% of it, and "Denomination" broke.
  - A Chinese path or step name of over four characters marks its words with a
    zero-width space, as Home's long titles do. Otherwise the whole name counts as one
    word, and 安息日與我們的名字 kept its path's titles at 64% of their size at 200%.
  - The circle grows with the text, up to a sixth of the screen's width.
  - The two path choices stay two a row at every size, as the church wants for this
    page's cards. Their labels and icons grow with the text until the widest word of
    the two labels no longer fits a half-width choice, then stop there, together
    (`useWordFit`, in `components/NewcomerPathPicker.tsx`), as Home's cards do.
    Words wrap between them and never break, and the choices never stack.
- **Colours and screen readers:** the cards and choices are white in the light theme and
  night blue in the dark, as the floating bars are, with the check marks, line and chip
  in the theme's blue or gold. Each step is one button, read as "Step 3 of 4, Meet Our
  Team, not yet visited", with its line as the hint. The circles and the line are
  pictures, hidden from screen readers. The two paths are a radio group.
- **Platform guidance it follows:**
  - Apple's [Onboarding](https://developer.apple.com/design/human-interface-guidelines/onboarding)
    asks for a flow that's "fast, fun, and optional", and to "Teach through
    interactivity". So the page teaches as it's used and is never shown on its own.
  - Apple's [Motion](https://developer.apple.com/design/human-interface-guidelines/motion)
    asks to "Make motion optional", for "brevity and precision in feedback animations",
    and to "Let people cancel motion".
  - Apple's [Accessibility](https://developer.apple.com/design/human-interface-guidelines/accessibility)
    asks apps to respond to Reduce Motion "by reducing automatic and repetitive
    animations".
  - Material 3's [Lists](https://m3.material.io/components/lists/guidelines) are
    "vertical groups of text, icons, images, and other elements" whose text "can wrap",
    and in which "the entire list item performs one action, such as navigating to a new
    page", as each step does.
  - What the platforms don't give:
    - Material 3 has no stepper component; steppers were Material Design 1's
      ([Steppers](https://m1.material.io/components/steppers.html)), so the line of
      steps is the app's own design, not a platform control.
    - Apple's and Material's progress indicators show a system's work, such as loading
      ([Apple](https://developer.apple.com/design/human-interface-guidelines/progress-indicators),
      [Material 3](https://m3.material.io/components/progress-indicators/guidelines)),
      so the page has no progress bar.
    - Material 3's [segmented buttons](https://m3.material.io/components/segmented-buttons/guidelines)
      say "Don't allow segments to wrap onto a new line", which 200% text needs. So the
      two paths are a radio group of two large choices, as first-launch setup's are,
      not segmented buttons.
- **Checked by** `test/newcomer-path.test.ts`, and the `discover`, `discover-steps`,
  `first-visit` and `sabbath-and-name` key screens.
- **The wording** is new in 1.10.0, and the pastor reviews all of it before release
  (#825).

**Tenet Alignment:**

- **Tenet 5 (Simplicity):** A widget-based dashboard provides a "glanceable" interface
  where the most important information is surfaced immediately without digging through
  menus.
- **Tenet 7 (Focused):** The dashboard keeps to the church's worship life: the
  bulletin, the verse of the day, and links to lessons, hymns, and giving. **Watch
  Livestream** opens the church's YouTube streams page outside the app; there is no
  embedded player.

### 2. Bible (The Reader)

**Purpose:** Focused Scripture reading, saved verses, translation selection, and on-demand
Bible audio.

**UI:** Immersive reader with whole-Bible search and persistent audio controls. The
search box looks through every verse of the translations on screen, offline on a phone, and lists the
open chapter's matches first, then the whole Bible's by book with a count for each. A
reference typed in a short form, such as "Jn 3:16", "Sal 23", or 約3：16, is offered first,
to jump to (`hooks/useBibleSearch.ts`, `services/BibleSearch.ts`). The results are a
page of their own under the search box, over the chapter, the audio controls, and the
tab bar. They stay up with the keyboard put away. The keyboard's Search key opens a
reference, but for words it only puts the keyboard away, since the first match is only
a guess. The X closes them, and so does Android's Back, whose first press puts the
keyboard away if it's up.
While a chapter's audio plays, or is paused partway, a thin bar in the primary color
(blue in light mode, gold in dark) beside a verse's number marks the verse being read,
for each narrator with verse times (`services/BibleAudioTimings.ts`, #561). The reader
keeps that verse in the middle of the screen, scrolling as the narrator reaches each
verse. That scrolling leaves the tab bar and audio controls where they are, so they don't
move under a finger reaching for them. Scrolling by hand pauses following; five seconds after the last touch while the audio
plays, or when play is pressed, it scrolls back. Saved and selected verses keep their colors.
Tapping a verse opens its details (#870). **Save** and **Share** are round icon buttons
in its title row, a bookmark, filled once the verse is saved, and the share icon, so the
verse and its original language get the room three wide buttons took. When a hymn's verse
includes it, **Hymns on this verse** is a section at the foot, like its notes: each hymn's
number, title and an arrow on one row, the English hymns and the same hymns in the 505 a
row each, with the 505 first for CUV and CUVS and the English hymnal first otherwise
(`features/hymnal/HymnScripture.ts`, `components/VerseHymnsSection.tsx`). A verse shows
all its hymns up to 4; one with 5 or more, such as Luke 2:14 and Psalm 23's verses,
shows the first 3 and **Show all N hymns**, which opens the rest in place. Below the
fold, the sheet's ⌄ hint says there's more. The rows grow with the text size only as far
as every one stays on one line, measured on the device, as Home's cards do, and down to
80% of their 100% size where that's too big; a title too long even then is cut short in
its middle, so "When I Survey the Wondrous Cross (Rockingham Old)" keeps the tune that
tells it from "(Hamburg)". A tap opens the hymn on the hymnal page, whose way back
returns to the verse.

**Tenet Alignment:**

- **Tenet 3 (Sanctuary):** Reading and saved-verse history remain local to the device.
- **Tenet 6 (Devotional):** Text, audio, and translation controls share one focused reader.

### 3. Explore (The "Spiritual" Library)

**Purpose:** Deep personal growth through books, recorded sermons, and classes.

**UI:** A short list of cards (`app/(tabs)/explore/index.tsx`): **Library** (精選書庫, a
hand-picked library, in Chinese), **Sermon Archive** (YouTube), **Audio Archive** (Spotify),
**Sabbath Encouragement** (安息日勉言) in Chinese only, and **Zoom Class**. Sabbath
Encouragement opens this week's reading in the app (#936). It took the place of In-depth
Bible Study, a link to the Chinese Union Mission's SDA Bible app (#554), which was hard to
find one's way around from a link. The Library is the
bookshelf-style part: a carousel of featured books, turned by swiping, a dot, or the
little arrows on the banner's sides, then shelves that are each a row of covers, with a search
across all books (see [Christian Library](feature_designs/christian_library.md)). Hymnals
are on Home, not here.

**Tenet Alignment:**

- **Tenet 5 (Simplicity):** Immersive, text-heavy UI ensures that the content—not the
  chrome—is the focus for all age groups.
- **Tenet 6 (Devotional):** Reader-focused resources lower the friction for worship and
  daily devotion.

### 4. You (The Personal History "Utility" Drawer)

**Purpose:** Preferences and information about the app.

**UI:** A list of cards (`app/(tabs)/you/index.tsx`) in two groups. **Settings** has
**Language**, **Text size**, **Theme** (System, Sunrise/Sunset, Light, or Dark), and,
on a phone, **Offline Bible Audio**, where Bible audio is downloaded to listen offline,
and deleted, by book, section, Testament, or the whole Bible (#556).
**About & Support** starts with **Share the App** (#555): a popup with a QR code a
friend can scan with their phone's camera to reach the download page
(`https://app.nyccsda.org/download`, which sends them to their app store), the address,
and **Share Link** for the device's share sheet. The code sits on white, so it scans in
the dark theme too. Next is **Help & Feedback**, which opens a draft email to
`technology@nyccsda.org` in the device's email app, for help or a feature request
(#541). Its subject is always English, `[NYCCSDA App] Help or feature request`, with
the same prefix as the Bible translation request's, so the emails are easy to filter.
The body asks, in the reader's language and more simply than the issue templates,
whether it's a problem or an idea, what happened or what they'd like, and what they
were doing just before, and ends with the app version and system (the iOS version,
Android's API level, or "web app"). Then come the **Privacy Policy**, **Legal Disclaimer**, and
**Open-Source Licenses** (all English only), followed by the app version. **Privacy
Policy** and **Legal Disclaimer** open the website's copies in the in-app browser; the
app keeps no copy of its own (#403, #412). **Open-Source Licenses** is an app screen,
because those notices must ship with the app. On web, tapping the version checks for an update.
There is no giving, history, or staff contact here: **Tithe & Offering** and **Meet Our
Team** are on Home, and the app has no history feature.

**Tenet Alignment:**

- **Tenet 2 (Liability-Free):** Puts the privacy policy and legal terms in one place.
- **Tenet 5 (Simplicity):** Preferences are saved on the device, with no account or
  sign-in, so the app is personalized without collecting Personally Identifiable
  Information (PII).
