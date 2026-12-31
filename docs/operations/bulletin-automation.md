# Bulletin Automation Operations

This is the operator runbook for the church bulletin system: the master Google
Spreadsheet, the Apps Script code, the public mobile-app API, and the
printed Google Doc workflow. It records the behavior to preserve when
editing the workbook or changing a bulletin layout.

The source is in [`google-apps-script/`](../../google-apps-script/). Its
[README](../../google-apps-script/README.md) has the clasp setup and the test
and deploy commands; this document is the reference for everything else.

Where to start:

- **Church staff** who plan the schedule or print bulletins: [The three
  mandatory sheets](#the-three-mandatory-sheets) (what goes in each tab), [Header
  protection and validation automation](#header-protection-and-validation-automation)
  (red cells and popups), [Printed bulletin generation](#printed-bulletin-generation),
  and the [Troubleshooting matrix](#troubleshooting-matrix).
- **Developers**: the [System boundaries](#system-boundaries) and source map, the
  [sheet layouts](#the-three-mandatory-sheets), [Data precedence](#data-precedence-and-fallback-behavior) and
  privacy rules, [Deployment and verification](#deployment-and-verification), and
  the [Change checklist](#change-checklist).

Contents:

- [System boundaries](#system-boundaries)
- [The three mandatory sheets](#the-three-mandatory-sheets)
- [The `Leadership` tab](#the-leadership-tab)
- [The `Hymn Bank` tab](#the-hymn-bank-tab)
- [Header protection and validation automation](#header-protection-and-validation-automation)
- [Data precedence and fallback behavior](#data-precedence-and-fallback-behavior)
- [Privacy, auto-translation, and name behavior](#privacy-auto-translation-and-name-behavior)
- [Chinese script](#chinese-script)
- [Digital mobile bulletin behavior](#digital-mobile-bulletin-behavior)
- [Printed bulletin generation](#printed-bulletin-generation)
- [Printed edge cases and content rules](#printed-edge-cases-and-content-rules), including [Footer QR codes](#footer-qr-codes)
- [Deployment and verification](#deployment-and-verification)
- [Troubleshooting matrix](#troubleshooting-matrix)
- [Change checklist](#change-checklist)

## System boundaries

```text
Master spreadsheet
├── Sabbath Calendar       roster, service assignments, metadata
├── Weekly Data           reviewed final-owner bulletin content
├── Name Dictionary        private physical-print name resolution
├── Leadership             pastors and elders, for printed titles
└── Hymn Bank              hymns to copy into Weekly Data; kept up to date on open
        │
        ├── BulletinApi.gs ── public, privacy-filtered JSON ──> mobile app
        │
        └── Printed*.gs ── authorized full-name render ──> Google Doc
```

`BulletinApi.gs`, the printed renderers, the schedule-maintenance script, and the
generated `PinyinPro.gs` and `HymnalData.gs` are deployed together, to the staff
project once it's set up, with the sheet's own script holding only the menus
([The staff project](#the-staff-project-and-the-sheets-own-script-784)). The public web-app endpoint is read-only; users enter or correct
content in the spreadsheet, not through the mobile app.

### Why this architecture

Google Sheets, Docs, Drive, and Apps Script are already part of the
church's managed Google Workspace. Apps Script keeps Google authorization and
the date-specific join out of the app, while the mobile app receives only a
small allowlisted response. No spreadsheet ID, OAuth token, submitter email address,
or full response table is shipped in the app bundle.

Google Workspace for Nonprofits currently includes Apps Script at no additional
charge under the nonprofit offering; see Google's [nonprofit product
listing](https://www.google.com/nonprofits/offerings/workspace/) for the current
terms. This is still not a promise that every domain, storage, API, or quota
cost will always be zero. Review current [Apps Script
quotas](https://developers.google.com/apps-script/guides/services/quotas) and
the church's Workspace terms during annual maintenance.

### Source map

| Source | Responsibility |
| --- | --- |
| `google-apps-script/BulletinApi.gs` | Public API, expected sheet columns, data joins, privacy filtering, and metadata translations |
| `google-apps-script/BulletinScheduleMaintenance.gs` | Background `onOpen` maintenance, header protection, validation, hiding, and quarter expansion |
| `google-apps-script/ScheduleAssignmentChecks.gs` | Same-day roster conflict highlights and Name Dictionary unknown-name warnings |
| `google-apps-script/WeeklyDataVerseNotice.gs` | The message staff see when a passage they enter in Weekly Data will print small ([Long passage message](#long-passage-message)) |
| `google-apps-script/PrintedBulletin.gs` | Shared printed-bulletin code: Sheet menu and prompts, data preparation, Google Doc creation, page and table helpers, the Sabbath School and Tithe & Offering footers every layout shares, and the shared cover, Tithe & Offering, announcement, hymn, Bible, and QR helpers |
| `google-apps-script/PrintedCommunionBulletin.gs` | Communion service content both locations print: fixed Communion/Foot Washing readings, response hymn, and ceremony panels |
| `google-apps-script/PrintedQueensBulletin.gs` | Queens Regular and Queens Communion page layouts |
| `google-apps-script/PrintedBrooklynBulletin.gs` | Brooklyn cover, Zoom, Sabbath School, worship, and Communion layouts, and placing the Sabbath Encouragement spread |
| `google-apps-script/PrintedBulletinAutomaticDrafts.gs` | The [weekly automatic draft](#weekly-automatic-draft): the time triggers, the schedule and skip settings, and the draft and its Word copy (#855) |
| `google-apps-script/PrintedHymnLookup.gs` | Fills in a printed hymn's missing language, number and title, from `HymnalData.gs` |
| `google-apps-script/SabbathEncouragement.gs` | 52-page Brooklyn encouragement rotation containing Ellen White quotations plus Bible/editorial/other source material, machine translation, direct Bible replacement, and the bilingual printed spread |
| `google-apps-script/appsscript.json` | Apps Script runtime and web-app manifest |
| `google-apps-script/PinyinPro.gs` | Generated on each push or deploy from the pinned `pinyin-pro` npm dependency; ignored by Git, never edited by hand |
| `google-apps-script/HymnalData.gs` | Generated on each push or deploy by `scripts/build-hymnal-apps-script.cjs` from `features/hymnal/` (#619): the 1985 and 505 titles, Chinese in Traditional, their number maps, and the `Hymn Bank` tab's rows; ignored by Git, never edited by hand |
| `services/BulletinService.ts` | App response types, date selection, local cache, refresh cooldown, and empty-location behavior |
| `app/(tabs)/home/bulletin.tsx` | Digital bulletin sections, labels, privacy-safe names, and translations |
| `test/apps-script-physical-bulletin.test.ts` | Physical layout, sheet columns, privacy, lookup, QR, and maintenance regression tests |
| `test/apps-script-bulletin-merge.test.ts` | Intake mapping and precedence regression tests |
| `test/apps-script-schedule-assignment-checks.test.ts` | Roster conflict highlighting and unknown-name warning tests |
| `test/apps-script-bulletin-resilience.test.ts` | Renamed and moved tabs and columns found by their tags, bulletins without their schedule, and changeovers kept for older apps |
| `test/apps-script-printed-type.test.ts` | The printed bulletin's type rules (#603) and the font Script Properties (#624, #887) |
| `test/apps-script-word-copy.test.ts` | The Word copy for printing on a Mac (#627) |
| `test/apps-script-automatic-drafts.test.ts` | The weekly automatic draft's trigger, schedule, skip, no-duplicate, retry and time-limit rules, its log lines, and that no script sends mail (#855) |
| `test/apps-script-hymnal-data.test.ts` | The generated `HymnalData.gs` and the printed hymn lookup (#619) |
| `test/apps-script-announcements.test.ts`, `test/apps-script-dialog-announcements.test.ts` | `Weekly Data`'s announcements, and the **Create Word Doc…** dialog's (#562) |
| `tools/printed-bulletin-preview/`, `test/printed-bulletin-preview.test.ts` | The [printed bulletin preview](#printed-bulletin-preview): a fake Google Docs, made-up weeks, and the page images and fit checks of the **Printed Bulletin Preview** workflow (#844) |
| `test/apps-script-live-check.test.ts` | The deploy's check for code edited outside git (`scripts/apps-script-live-check.cjs`) |
| `test/bulletin-changeovers.test.ts` | The monitor's cleanup issues for retired changeovers (`scripts/bulletin-changeovers.cjs`) |
| `test/integration/bulletin-api.mjs` | Opt-in read-only production API contract check |

## The three mandatory sheets

The scripts read these three tabs, and `Leadership`. Row 1 holds the headers.
In `Sabbath Calendar` and `Weekly Data`, each column is found by its header,
wherever it is, and still found after it's renamed (see [Columns are read by
name](#columns-are-read-by-name)). Keep those header names as documented,
though capitalization and extra spaces don't matter. The `Name Dictionary` is
read by position: English names in column A, Chinese in column B. All four
tabs can be renamed.

### 1. `Name Dictionary`

Row 1 must be:

```text
English Name | Chinese Name
```

Data begins on row 2.

- `English Name` is the canonical English name used for physical printing.
- `Chinese Name` is the traditional-Chinese display name. The dictionary normally
  stores Chinese names surname-first. A name prints exactly as typed, in either
  script. A character the bulletin's Chinese font lacks, such as most
  Simplified-only characters (张, 陈), prints in the fallback font (see
  [Type](#type)); in Traditional it prints in the bulletin's font. The
  unknown-name dialog's **Add** warns once about Simplified-only characters
  (see [Name not in the Name Dictionary](#name-not-in-the-name-dictionary-popup)),
  but never converts a name.
- The private printed renderer derives surname-first and given-name-first pinyin
  aliases from `Chinese Name` with the generated `pinyin-pro` runtime. Pinyin is
  never stored as a third column, returned by the public API, or used to display
  Chinese names in the digital bulletin.
- If the sheet is missing, a name is printed exactly as supplied. If a lookup
  is incomplete or unmatched, the source value is preserved rather than guessed.

The pinyin implementation is generated from the pinned `pinyin-pro` dependency
when Apps Script is deployed. `PinyinPro.gs` is generated output: do not edit it
by hand, and do not add the generated file to a manual source patch. If pinyin
conversion fails, the source value remains unchanged and the renderer does not
guess.

### 2. `Sabbath Calendar`

This is the broadly shared schedule and roster sheet. Its columns, in their
current order:

```text
Date | Quarter | Special Remark | Tithe Purpose | Pastor Travel |
Queens Sermon | Translation | Chinese Teacher | English Teacher | Youth Teacher | Kids Teacher |
Chair/Pastoral Prayer | Special Music | Offering Prayer | Pianist | SS Chair |
SS Opening Prayer | SS Closing Prayer | Flower Offering |
Brooklyn Sermon | Chair/Pastoral Prayer | Offering Prayer | Technician | Encouragement | Sabbath School
```

Important structural columns:

- Column A, `Date`, is the canonical Sabbath date. Existing rows should use a
  real spreadsheet date or a consistently parseable displayed date.
- Column B, `Quarter`, is the schedule-maintenance quarter marker. The script
  owns the date and quarter structure; do not manually move these columns.
- The repeated `Chair/Pastoral Prayer` and `Offering Prayer` headers are
  intentional. A location's copy can be named outright, such as `Queens Offering
  Prayer` or `Brooklyn Chair/Pastoral Prayer`, and is then found wherever it is.
  Otherwise each location's copy is the one on its side of `Brooklyn Sermon`:
  Queens's before it, Brooklyn's after (`findScheduleColumn_`). Without a
  `Brooklyn Sermon` column, the first copy is Queens's and the second Brooklyn's.
- `Flower Offering` belongs to the Queens worship program and schedule data. It
  does not belong in the Queens Church at Study printed section.
- `Technician`, `Encouragement`, and `Sabbath School` are Brooklyn fields.
  Printed Brooklyn uses `Encouragement`, not the older `Testimonies` wording.
- An optional column for Brooklyn's chairman can be added, named `Brooklyn
  Chair` or `Brooklyn Chairman`. A plain `Chair` or `Chairman` column is read as
  Brooklyn's too, wherever it is, even on the Queens side
  (`populateOptionalBrooklynScheduleFields_` in `BulletinApi.gs`). Without one,
  or while it's blank, Brooklyn's chairman is its `Chair/Pastoral Prayer`.
- `Announcements` and `Sunset Time` remain recognized legacy/API response aliases
  in the source, but they aren't expected columns, so nothing reports them
  missing. Neither the app nor the printed bulletin uses them: announcements
  come from `Weekly Data`'s own `Announcement 1` column (#562), and the printed
  sunset time is calculated,
  not read from the sheet.
- The roster conflict highlights, the unknown-name checks, and the
  English-only guard find their columns by name too, wherever they are
  (`getSchedulePersonColumns_`, `getSabbathCalendarColumnNumbers_`). A column
  you add is left alone by all three unless it's also added to
  `BULLETIN_SHEET_COLUMNS`. Keep `Date` and `Quarter` in columns A and B,
  which the technology group's protection covers.

The header row is protected for the technology group
`technology@nyccsda.org`. Columns A:B are also protected for that group across
the schedule. Ordinary schedule cells remain governed by the spreadsheet's
normal sharing permissions.

### 3. `Weekly Data`

This is the reviewed, final-owner intake sheet, filled in week by week. Keep
one row per Sabbath and location. Its columns:

```text
Date | Location | Announcement 1 | Announcement 2 | Bible Verses |
English Sermon Title | Chinese Sermon Title |
Sabbath School Hymn 1 | Sabbath School Hymn 2 | Sabbath School Hymn 3 |
Hymn of Praise | Special Music Title | Hymn of Response
```

Any order works. This one puts the announcements first, then the speaker's
columns, then the hymns in the order they're sung.

Until #558 the weekly content was in a tab named `Sabbath Sermon Data`, with an
English and a Chinese column for each hymn of praise and response, and no
Sabbath School or special music columns. #558 replaced it with this tab.

Opening the spreadsheet adds the rows to fill in: a `Queens` and a `Brooklyn`
row, with the date, for every Sabbath from this coming one through the same
last quarter as the `Sabbath Calendar`, three or four quarters ahead (see
[Automatic quarter and visibility
maintenance](#automatic-quarter-and-visibility-maintenance)). The app shows the
first two. The rows reach that far so the coming Sabbaths always have rows,
across the new year too (#696).

Rows 2 and 3 are worked examples, one for each location, with `Example` in
`Date`. Nothing reads a row whose `Date` isn't a date, so they never reach a
bulletin, and the date rule below lets them stay. Keep them at the top for
whoever fills in the week.

The script keeps this tab in shape, so nobody has to guard it. Each time the
spreadsheet opens, a deleted or emptied `Weekly Data` is set up again with
these headers and the two example rows (`WEEKLY_DATA_EXAMPLE_ROWS`), and an
expected column that's gone is added back, empty, at the far right, with a
notice naming it. A missing `Announcement 2` is inserted immediately after the
first announcement column when that column exists (`ensureWeeklyDataTab_`).
Existing columns are not renamed or removed. A renamed tab or column isn't
gone: it's still read by its tag, so
nothing is added back for it. Only one renamed before its first tag, or
deleted, comes back empty: move any data across and delete the renamed column.
Row 1 is protected for the technology group, so only an open by one of its
accounts can add a column; anyone else's open carries on without it. That's how
a tab from before #562 gets `Announcement 1`; drag it next to `Location`. One added
by hand is found by its name wherever it is, so it isn't doubled
([details](../feature_designs/announcements.md#deploying)).

The previous headers `Announcements` and `Announcements 2` remain supported.
Deploy the compatible script before renaming the headers. If both old and new
names exist for a slot, the new name takes precedence even when its cell is blank;
move any needed data before removing the old column.

Rules:

- `Date` is a Saturday, shown as `YYYY-MM-DD`. Typing `2026-11-07` or
  `11/7/2026` both work, since Sheets turns either into a date. A data
  validation rule rejects anything else, and any date that isn't a Saturday,
  with a popup in English and Simplified Chinese. The same text shows as a hint
  on a selected date cell. The rule starts at row 2, below the header, and each
  open sets it again in case pasted cells replaced it.
- `Location` is `Queens` or `Brooklyn`, chosen from a dropdown. Anything else
  is rejected with a popup in English and Simplified Chinese, and each open sets
  the dropdown again.
- `English Sermon Title` and `Chinese Sermon Title` are separate on purpose:
  people write both, and neither is machine-translated from the other.
- `Announcement 1` holds the location's announcement for that Sabbath (#562):
  one, kept short, in any language, as written, except that blank lines are
  dropped. For a new line in the cell,
  press Ctrl+Enter, or ⌘+Enter on a Mac
  ([Edit & format a spreadsheet](https://support.google.com/docs/answer/46973?hl=en&co=GENIE.Platform%3DDesktop)).
  One for both locations goes in both rows. The app shows it at the top of the location's card, after the Special Remark;
  the bulletin prints it Chinese beside English, unnumbered. A selected cell
  shows this as help text, which **Create Word Doc…** puts on the column
  (`WEEKLY_DATA_ANNOUNCEMENTS_HELP_TEXT`).
- `Announcement 2` holds a second announcement, read the same way (#862). Two
  is the most, for brevity. Either can be empty; a sheet without the column
  has one. The app lists them in order, and the print numbers them. The same help
  text is on its cells.
- It's machine-translated into the app's languages
  ([how and why](../feature_designs/announcements.md#its-machine-translated-into-every-language)),
  and a line typed in Chinese prints as typed. Check names in the Google Doc
  before printing, since "Wong" can come out as 黃 or 王; the app keeps the
  machine's version. Anyone can read it in the app, so leave out private
  details, such as health news, addresses or phone numbers, as the help says.
- Typing it is also all it takes for phones (#709). Members who turned on
  **Announcement notifications** get the coming Sabbath's announcement for
  their location on **Friday at 9 am**, as the cell read when their phone last
  checked. Phones check every few hours, so type it, or change it, by Thursday
  evening. An empty cell sends nothing. An edit after Friday morning shows in
  the app's bulletin, but sends no second notice. Nothing comes after sunset
  on Friday. See
  [Notifications](../feature_designs/announcements.md#notifications-709).
- Chinese in the title, hymn, and announcement columns here prints exactly as
  typed. A character the bulletin's Chinese
  font lacks, such as most Simplified-only characters, prints in the fallback
  font (see [Type](#type)). The Chinese Bible reference isn't typed: it's built
  from the English one.
- `Hymn of Praise` and `Hymn of Response` each hold one hymn, typed in either
  language like the Sabbath School hymns below, such as `AH 1 Praise to the Lord`
  or `第452首 遵命有福`. The script files it as English or Chinese by how it's
  written (`getBulletinHymnLanguage_`), and the hymnal lookup fills in the other
  language where it can. A tab that still has the older `English …` and
  `Chinese …` columns for either hymn is read too, and a supplied side is never
  overwritten.
- A song typed in both languages in one of those two cells, `English (中文)` or
  `中文 (English)`, is split into its two sides (`splitBilingualHymnTitle_`), so
  it prints Chinese over English and the app shows the reader's language. Only
  when one part is all English and the other all Chinese, with no digit and no
  `TBD`, `待定` or `尚未確定`: `Holy, Holy, Holy (Nicaea)` or `第5首 讚美上主
  (Praise to the Lord)` is filed whole, as before. **Use parentheses only for the
  other language's title.** A note in them, such as `Amazing Grace (合唱)` or
  `奇異恩典 (Piano)`, would be read as the title: 合唱 prints where the Chinese
  title goes, which is easy to spot and fix in the cell. The app shows a Sabbath
  School cell, or a numbered hymn, as typed; the printed bulletin splits those too.
  See [Hymns with both titles in one cell](#hymns-with-both-titles-in-one-cell).
- Left blank, `Hymn of Praise` is the week's pick from a short list of 22
  well-known praise hymns that are in both the English and the Chinese hymnal,
  such as `AH 73 Holy, Holy, Holy` (#948, `WEEKLY_HYMN_OF_PRAISE_NUMBERS` and
  `getWeeklyHymnOfPraise_` in `BulletinApi.gs`). Nothing seasonal or for one
  occasion is on it. The pick follows the Sabbath's date, so the app, the printed
  bulletin and the Word doc show the same hymn on every rebuild, and it moves one
  step each week through the list in a fixed shuffled order, so each hymn comes
  back about every five months. To change the list, edit its numbers: a test
  fails if one has no Chinese twin. Left blank, `Hymn of Response` is
  `AH 348 The Church Has One Foundation` (`DEFAULT_SERVICE_HYMNS`).
  Either is read as if typed: the printed bulletin shows its Chinese title too
  (such as 第413首 教會基礎), and the app in Chinese shows its Chinese hymnal
  number. To choose the hymn, type it in the cell.
  - **To show TBD instead,** type `TBD`. The API sends it out blank, so the app
    shows its own "Not set yet" (尚未確定) in the reader's language, with no
    YouTube search, and the printed bulletin prints its bilingual TBD.
  - **A week with no row gets no default.**
  - **A location with nothing else filled in gets no default,** here or in the
    `Sabbath Calendar`, counted as the app counts it
    (`BULLETIN_LOCATION_CONTENT_FIELDS`). So an empty Brooklyn still shows the
    app's joint-service note.
- `Bible Verses` stores the reference used by Church at Study and the digital
  bulletin's Today's Verse. It may be a same-chapter range or supported
  semicolon-separated references, such as `John 3:16-18; Psalm 23`. The printed
  bulletin uses it too, and **Create Word Doc…** won't make the Doc while it's
  blank, `TBD`, or has a passage it can't read, such as a misspelled book, a
  chapter the book doesn't have, or a bare `18` after a comma (#622). Write
  `John 3:16; John 3:18` instead. Entering a long passage can show a message
  about its printed size (see [Long passage message](#long-passage-message)).
  - **The book may be in English or Chinese,** written in full or short, with
    or without a space before the chapter, and with a Chinese keyboard's
    full-width `：` and digits: `创50：19-20`, `創世記 50:19-20`, `Gen 50:19-20`
    and `1 Cor 13:4` all work. The printed bulletin reads the same names and
    short forms as the app's Bible reader (`PRINTED_BIBLE_BOOK_NAMES`, from the
    app's `BIBLE_BOOK_NAMES` and `BIBLE_BOOK_ABBREVIATIONS`; #751).
- `Sabbath School Hymn 1` to `3` each hold one opening hymn, typed in either
  language as a number, a title, or both, such as `第12首 讚美上帝大君王`,
  `AH 73 Holy, Holy, Holy`, or `還要等多久`. Chinese text or a bare number is
  read as a Chinese hymnal number. Leave unused cells blank. Several hymns typed
  in one cell, separated by semicolons (`;` or `；`), are read as one each, in
  order (`splitHymnCell_`); a semicolon inside parentheses or a line break
  doesn't split. One hymn per cell is still best. There's no closing-hymn
  column: the closing repeats every opening hymn, so both bulletins show them
  once, as the opening and closing hymns.
- The [`Hymn Bank` tab](#the-hymn-bank-tab) has every hymn written this way,
  ready to copy into any of the hymn cells.
- `Special Music Title` is the piece performed. Who performs it stays in the
  `Sabbath Calendar`'s `Special Music`, which is a Queens column, so Brooklyn's
  piece shows with `TBD` for its performer. A piece typed in both languages,
  `中文 (English)` or `English (中文)`, prints Chinese over English, split as
  the hymn cells are (#751); the app shows it as typed. The same rule applies:
  use parentheses only for the other language's title. Separate several pieces
  with semicolons (`;` or `；`): they print on
  [two lines at most](#several-special-music-pieces).
- The week's Sabbath School lesson needs no column. Both bulletins read its
  title from the Adventech lesson catalog: the adult lesson whose week (Sabbath
  to Friday) ends the day before that Sabbath, since the class discusses the
  week just studied.
- There are intentionally no speaker password, source, last-updated, or
  updated-by columns in this tab.
- Nonblank cells in this sheet feed both digital and printed bulletins. A blank
  cell permits the documented fallback behavior, except `Bible Verses`, which
  the printed bulletin needs (see `Bible Verses` above).

The printed-bulletin dialog links directly to this sheet. This is the only
normal bulletin-content intake workflow.

## The `Leadership` tab

This optional tab lists the church's pastors and elders, so the printed
bulletin can give them their titles without naming anyone in the schedule or
the code. Keeping it current is a maintainer's job; see
[Updating pastors and elders](admin-runbook.md#updating-pastors-and-elders).

```text
     | Pastors   | Elders
Head | Paul Wen  | Ruth Ho
     | Grace Lin | Mark Sun
```

- Row 1 holds the headers. `Pastors` and `Elders` are found by a header that
  holds only the title, in any column and either case, in English, Chinese, or
  both (`Pastors`, `Pastor(s)`, `Pastors 牧師`, and `牧師` all work; `Pastors
  list` doesn't).
- Enter one plain name per cell, in English or Chinese, spelled as in the
  `Name Dictionary`. A `Pastor`/`Elder` typed before the name, or `牧師`/`長老`
  before or after it, is dropped.
- A listed person prints as `Pastor …` / `…牧師` or `Elder …` / `…長老` on every
  printed person row except the roster grid, whichever language the schedule
  cell uses, as long as the person is in the `Name Dictionary`. Someone who
  isn't must be scheduled under the same spelling, and gets the title only on
  that language's line, with `—` on the other. A person on both lists prints
  as Pastor.
- The roster grid (`Meetings Schedule`) keeps plain names, since its cells are
  too narrow for titles. Enter plain names in the `Sabbath Calendar` too:
  titles come only from this tab.
- `Head` in a column other than `Pastors` and `Elders` (column A above) marks
  that row's pastor as the one who leads Communion; the topmost `Head` row
  counts. It is only read, never printed: the title stays `Pastor`. Without a
  `Head` row, or with its `Pastors` cell blank, the first name in `Pastors`
  leads Communion; with no pastors listed, those rows print `TBD`.
- Edits take effect on the next print, with no deploy. If the tab is missing,
  names print without titles.
- To add another title, add a column here and an entry in
  `PHYSICAL_NAME_TITLES` in `PrintedBulletin.gs`.

## The `Hymn Bank` tab

This tab lists every hymn in the church's two hymnals, to copy into
`Weekly Data`'s hymn cells instead of typing them (#606). No script reads it.
The end of each open keeps it the same as the app's hymnals (#619), so nobody
pastes or protects it.

```text
Chinese Hymnal 505 中文赞美诗 | SDA Hymnal 1985 英文诗歌本
第1首 在主寶座前              | AH 82 Before Jehovah’s Awful Throne
第163首 門外有一位客人        |
                              | AH 2 All Creatures of Our God and King
```

- Each cell holds one hymn, written the way `Weekly Data` takes it. Copy a
  cell and paste it into a hymn cell. The other language is filled in from it,
  as for any typed hymn.
- The 505 comes first, in number order, with the same hymn in the 1985 beside
  it wherever the hymnals' number map pairs them. The 1985 hymns with no 505
  pair follow, also in number order.
- To find a hymn by number or title, press Ctrl+F (⌘F on a Mac).
- Hymn titles are in Traditional Chinese, because they print (see [Chinese
  script](#chinese-script)); the headers are staff-facing, so they're
  Simplified. The app stores the 505's titles in Simplified, as printed on
  each hymn's score (`scripts/scrape-chinese-505-hymnal.mjs`). The script
  converts them with `opencc-js`, and its `TRADITIONAL_FIXES` corrects the
  characters the converter gets wrong, such as 祢, which it turns into 禰.

**How it stays current (#619).** Each Apps Script deploy writes
`HymnalData.gs` from `features/hymnal/`, with the tab's rows
(`scripts/build-hymnal-apps-script.cjs`, which builds them with
`scripts/export-hymn-bank.cjs`). At the end of each open, `ensureHymnBankTab_`
checks the tab, if the open has used less than 20 seconds
(`HYMN_BANK_OPEN_BUDGET_MS`); otherwise it logs that it skipped, and the next
open tries again. Usually that's one Script Property, `bulletin.hymnBank.fingerprint`: the
fingerprint of the rows it last checked or wrote. Only when that differs (after a
deploy that changed the hymnals), after an edit in the tab (`onEdit` clears the
fingerprint), or when the tab is missing does it read the tab in one call and
compare it with those rows:

- If every cell matches, it does nothing.
- If any cell differs (a stray edit, a sort, an extra column), it rewrites the
  tab as plain text, with the headers bold and frozen. So when the app's
  hymnal data changes, the tab follows at the first open after the deploy
  that has the time.
- If no tab is named `Hymn Bank`, it adds one at the end. A renamed tab is
  left as it is.

In 1.6.1 it ran in the middle of the upkeep, and the first open after that
deploy ran out of `onOpen`'s 30 seconds rewriting this tab, before it built the
menu (#639). Now the menu comes first and this check comes last, with its time
limit. Any editor's open can do it, so the tab must not be protected. The
protection added by hand in #606 should be removed: right-click the tab →
**Protect sheet** → delete the rule. While it's there, an editor it blocks just
leaves the tab as it was.

`node scripts/export-hymn-bank.cjs --output hymn-bank.tsv` still writes the
same rows to a file, for a look without opening the spreadsheet.
`test/hymn-bank.test.ts` checks that the app and the printed bulletin read
every cell as its own hymn, with the other cell in the row as its twin.

## Header protection and validation automation

The bound spreadsheet's simple `onOpen` maintenance path runs for each editor
who opens the workbook: a simple `onOpen` runs only for a user with permission
to edit, never for one who can only view or comment
([Google](https://developers.google.com/apps-script/guides/triggers#onopene)).
It is intentionally quiet and does not require an email allowlist. The visible
custom menu exposes only **Create Word Doc…**; maintenance and
setup operations stay hidden. `onOpen` builds the
menu before anything else, because a simple trigger stops at 30 seconds: an
open that runs out of time in the upkeep still has the menu. Each upkeep step
logs how long it took, such as `Upkeep: conflict scan took 8123 ms`, so
**Extensions → Apps Script → Executions** shows which step is slow (#642).

On open, the script:

1. removes the fixed-name rules the header rows had before #558;
2. normalizes the header protections and restricts their editors to
   `technology@nyccsda.org`;
3. protects `Sabbath Calendar!A:B` for the technology group;
4. sets the [English-only](#english-only-sabbath-calendar-input) data-validation
   rule on `Sabbath Calendar!A2:Y` again;
5. appends missing Saturdays so the next three quarters always have rows, plus
   the fourth quarter ahead when the current quarter is in its final 21 days,
   and then sets the English-only rule again to cover them;
6. puts back a deleted `Weekly Data` tab or its missing columns, adds its rows
   for every Sabbath through the same last quarter as step 5, and sets its
   `Date` and `Location` rules;
7. hides old schedule rows without deleting them;
8. repaints the conflict highlights described below across every schedule row;
9. tags the tabs and columns it finds by name, so a later rename doesn't lose
   them (see [Columns are read by name](#columns-are-read-by-name)); and
10. keeps the `Hymn Bank` tab the same as the app's hymnals, if this open has
   used less than 20 seconds (see [The `Hymn Bank` tab](#the-hymn-bank-tab));
11. shows one alert, in English and Simplified Chinese, listing any expected
   column or tab still missing from `Sabbath Calendar` or `Weekly Data`, and
   any tab or column renamed, or any name more than one column has, since the
   last notice.

### Columns are read by name

The API and the printed bulletin find every `Sabbath Calendar` and `Weekly
Data` column by its header, wherever it is. Each open also tags the four tabs,
and each of those columns, with
[developer metadata](https://developers.google.com/apps-script/reference/spreadsheet/developer-metadata),
which stays with a tab or column through a rename or a move and can't be seen
or edited in Sheets (`tagBulletinTabsAndColumns_`, #580). The rules, the
reasons for them, and every known edge case are in
[Bulletin spreadsheet tags](../feature_designs/bulletin_spreadsheet_tags.md).
For the people running the sheet:

- moving a column, or adding one the scripts don't use, changes nothing;
- renaming a tab or column the scripts use changes nothing either, once the
  spreadsheet has been opened since the deploy: the app, the printed bulletin,
  the roster checks, and the English-only guard keep reading it by its tag. The
  next open's alert names each rename once, such as `Sabbath Calendar:
  "Speaker" is read as Queens Sermon`. Nothing needs doing, though renaming it
  back is fine too;
- a tab or column made again under its old name takes over from the renamed
  one, and a copied tab doesn't take over from an original that still has its
  name;
- when two columns have the same expected name, the alert says which one is
  read, such as `Sabbath Calendar: 2 columns are named Date; column B is
  read`: the one with data, and then the original. A prayer column that
  appears on both sides counts on its own side, such as `2 Queens columns are
  named Offering Prayer`. Rename the extra column, or delete an empty one an
  open added;
- deleting a column the scripts use, or renaming it before the spreadsheet has
  been opened since this was deployed, blanks only that field, in the app and
  in print, and the rest of the bulletin still loads. On `Weekly Data`, the
  next open adds the column back (see [`Weekly Data`](#3-weekly-data)). On the
  `Sabbath Calendar`, the alert above names it each time the spreadsheet
  opens, until a column with that name is back, in any position. A repeated
  prayer column, listed as `Queens …` or `Brooklyn …`, goes back on its
  location's side of `Brooklyn Sermon`, named without the location. The alert
  also names a `Weekly Data` column when the person opening the sheet can't
  edit its protected header row, so the column couldn't be added back;
- a missing `Weekly Data` tab, or one without `Date` or `Location`, leaves every
  week's content blank until the next open puts it back. A deleted `Sabbath
  Calendar`, or one without `Date`, leaves every week without its schedule (see
  [Data precedence and fallback behavior](#data-precedence-and-fallback-behavior)).
  A `Sabbath Calendar` without `Date` or
  `Quarter` also stops the open-time upkeep from its quarter rows on (steps 4
  to 7 above) until the column is back. The tagging in step 8 still runs.

Since the header row and `Sabbath Calendar!A:B` are protected, an open by
someone outside the technology group may not be able to tag them; a later open
by the group does, and nothing else waits on it.

### English-only Sabbath Calendar input

Chinese characters in the `Sabbath Calendar` are handled by a narrowly scoped
`onEdit` guard, whether they are typed or pasted. It clears the cell and shows a
bilingual popup explaining that the mobile app redacts last names for anonymity
and that editors should use the `Name Dictionary` tab for approved English names.
The popup comes from the script, so it appears a second or two after the edit.

On each open, the script also sets a data-validation rule on `A2:Y`, the first
25 columns by position, and sets it again after automatic quarter rows are
added. The rule deliberately has no help text and allows invalid input:

- Sheets shows a rule's help text on *every* selected cell, not only on invalid
  input, so a long explanation there covered every cell a planner clicked.
- Allowing invalid input lets typed Chinese reach the `onEdit` guard and its
  popup, instead of Sheets' own rejection dialog.
- If the guard ever fails to run, a cell with Chinese still shows the rule's red
  warning corner.

The guard:

- it applies only to the `Sabbath Calendar`'s own columns, each found by its
  header wherever it is (`getSabbathCalendarColumnNumbers_`), and to data rows
  beginning at row 2. Only the backup rule above goes by position;
- it clears edited or pasted cells containing CJK Han characters;
- it does not alter other tabs or columns; and
- it does not delete rows or rewrite unrelated content.

Do not add a manually maintained finite range such as `A2:X53`. The script
reapplies the rule to the current data range and updates it after expansion.

### Automatic quarter and visibility maintenance

The schedule-maintenance behavior is intentionally non-destructive:

- the current quarter remains visible;
- the immediately preceding seven days remain visible at quarter boundaries;
- older dated rows are hidden, never deleted;
- the next three quarters always have rows, so planners have a year of
  Saturdays to plan in; missing Saturdays are appended in date order with blank
  assignment cells and the correct quarter value, which also catches up a sheet
  that has fallen behind;
- during the final 21 days of a quarter, the fourth quarter ahead is appended
  too, so each quarter adds exactly one new quarter, starting three weeks and
  three quarters later; and
- nothing is appended past that fourth quarter, even if later dates were
  entered by hand.

The operation is idempotent. It compares existing dates before appending, so
opening the sheet repeatedly does not create duplicates. If rows already exist
for a future quarter, the script does not delete or rewrite them.

The same run gives `Weekly Data` a `Queens` and a `Brooklyn` row, with the date
filled in, for every Sabbath from this coming one (today, on a Saturday)
through the `Sabbath Calendar`'s last quarter: the next three quarters, plus
the fourth during the current quarter's final 21 days. Both tabs use the same
`quartersAhead` and `populateLeadDays` in
`BULLETIN_SCHEDULE_MAINTENANCE_CONFIG`, so they reach the same date. On
2026-11-15, for example, that is November 21 to 2027-09-25; on 2026-12-20 it is
December 26 to 2027-12-25. The rows are added only when someone opens the
spreadsheet, and all of a run's rows go in one write. It adds a row only where
that date and location has none, however the date is written, so a row staff
added themselves is never repeated. New rows go at the bottom, and
nothing is removed, reordered, or hidden. Every run also sets the `Date` column's
`yyyy-mm-dd` format and its Saturday rule, described under
[`Weekly Data`](#3-weekly-data). A problem here is logged and doesn't stop the
`Sabbath Calendar` upkeep.

### Roster conflict highlights and unknown names

`ScheduleAssignmentChecks.gs` helps planners catch two roster mistakes in the
person columns: the expected columns from `Queens Sermon` through `Sabbath
School`, each found by its header wherever it is. Row 1, the date, quarter,
and service metadata columns, and any column you add are never checked or
changed.

#### Same person twice on one Sabbath (automatic red)

If a name appears in more than one roster cell of the same row, every cell holding
it turns pale red (`#ea9999`, the Sheets "light red 2" color). No click or
setup is needed.

- Queens and Brooklyn columns are compared together, so the main case caught is
  one person scheduled at both locations.
- The rule is deliberately simple: any repeat is red. Some repeats are fine
  (for example Offering Prayer and Special Music at one service), and the
  planner decides whether to leave those. The value is never changed.
- Each red cell has a note, shown by the small black triangle in its top-right
  corner. Hovering over the cell lists the person's other roles that Sabbath by
  column header, for example `Duplicate / 重复: English Teacher`. The repeated
  Chair/Pastoral Prayer and Offering Prayer headers are named by location.
- Cells with several names (`Mary Lin / John Chen`) are compared name by name.
  Placeholders such as `TBD` and `Choir` are ignored. Case and spacing
  differences do not hide a repeat, and a pinyin spelling derived from a Name
  Dictionary entry counts as the same person as its English name.

The whole sheet is rescanned after every Sabbath Calendar edit, every Name
Dictionary edit, and every `onOpen` maintenance run. That includes hidden past
rows, and the scan runs after new quarter rows are appended, so highlights
copied into new rows are cleared. Expect the color to appear a few seconds
after an edit.

The script only clears cells that are exactly `#ea9999`, and only replaces or
clears notes that start with `Duplicate / 重复:` (or the earlier `Duplicate /
重複:` and `Roster check / 名單檢查` wordings). Other cell colors and
planners' own notes are left alone; a cell with a planner's note still turns
red but keeps that note. Do not use `#ea9999` for manual highlighting in the roster columns.

#### Name not in the Name Dictionary (popup)

When an editor types or pastes a name the Name Dictionary does not know, a
popup lists it with close dictionary spellings: typos, swapped name order, or a
first name typed alone. The value is kept and the cell is not colored. Names
already in the sheet are not re-checked; only edited cells are.

There are two versions of the popup:

- **Plain alert (default).** The simple `onEdit` trigger shows a text alert
  with the suggestions. Editors fix the cell or add the name to the Name
  Dictionary tab themselves.
- **Interactive dialog.** Each unknown name gets its suggestions as buttons
  that fix the cell, plus English and optional Chinese name boxes with an
  **Add** button that appends them to the Name Dictionary.

If the Chinese name has a Simplified-only character, such as 张 or 聪, **Add**
first says so in English and Simplified Chinese, and becomes **Add anyway**
(#623). The editor can type the name in Traditional, or add it as typed: names
print exactly as they're stored. A name is never converted, because many
surnames, such as 余, 于, 范, 姜, 沈, 云 and 温, are also Traditional characters.
Only characters that are in neither Traditional nor Taiwan's or Hong Kong's
forms, from OpenCC's tables (`SIMPLIFIED_ONLY_CHINESE_CHARACTERS_`), count.

Google does not let simple triggers open HTML dialogs or create the
installable trigger that can. So the dialog turns itself on the first time an
account listed in `PHYSICAL_BULLETIN_ADMIN_EMAILS` uses **Printed Bulletin →
Create Word Doc…**, because that click runs with full authorization.
It installs an `onEdit` trigger for `onScheduleNameCheckEdit`, owned by that
admin, and sets the `SCHEDULE_NAME_CHECK_TRIGGER` script property. After that,
the plain alert stops, so an edit never shows two popups, and no other admin
installs a duplicate. Once the code is in the
[staff project](#the-staff-project-and-the-sheets-own-script-784), the sheet's own
script has no trigger, so the name check is always the plain alert.

`PHYSICAL_BULLETIN_ADMIN_EMAILS` is set by hand, in **Extensions → Apps Script →
Project Settings → Script properties**, to the bulletin admins' Google account
addresses, separated by commas, semicolons, or new lines
(`isPrintedBulletinAdmin_` in `PrintedBulletin.gs`). While it's empty, the
dialog never installs, and editors keep getting the plain alert.

After the name check, the same trigger shows the
[long passage message](#long-passage-message).

If the owning admin's account is removed, its trigger stops, and both stop. To recover,
delete the `SCHEDULE_NAME_CHECK_TRIGGER` script property. The next admin menu
click reinstalls the trigger, or you can run `installScheduleNameCheckTrigger`
from the Apps Script editor. The dialog's **Add** and suggestion buttons run
as the editor, so an editor who has never authorized the script sees an
authorization error there. The **Open Name Dictionary tab** button and editing
the tab by hand still work.

### Long passage message

Editing a `Weekly Data → Bible Verses` cell shows a short message in the corner
when the passage will print smaller than 10 points (#889). It gives each
language's size, in English and Simplified Chinese, such as:

```text
In the printed bulletin, Today's Verse will be about:
• Queens 2026-12-12: Chinese 10 points, English 7.5 points
Text under 8 points may be hard to read. You could use a shorter passage.
在印刷的周刊中，今日经文的字号大约为：
• Queens 2026-12-12：中文 10 磅，英文 7.5 磅
小于 8 磅的文字可能不易阅读，可以换一段较短的经文。
```

It also says when a passage may not fit even at 1 point. It shows nothing when
both languages print at 10. It never changes the cell or its notes, and staff
can ignore it: **Create Word Doc…** checks again when the bulletin is made.

- **"About":** it uses the same sizing as the printed bulletin
  (`pickPrintedBibleTextSizes_`), but not everything is known yet. It assumes
  the default English translation, Regular format, and for Queens, an ordinary
  week's Sabbath School rows. For Brooklyn it uses that week's Encouragement.
- **Which edits:** only `Bible Verses` cells, found by the header name, in rows
  with a date and a location of Queens or Brooklyn. Blank, `TBD` and unreadable
  references are left to the dialog's checks. A paste checks the first 4
  passages, says if there were more, and shows one message.
- **When something fails:** if a lookup fails, or the check takes more than 20
  seconds, or a row changes while its passage is being looked up, it shows no
  message for that. A failed translation of the Encouragement is no longer
  saved, so it can't print for hours after the service is back.

It runs at the end of the `onScheduleNameCheckEdit` trigger, after the name
check, and catches its own errors, so it can't affect that check. With the
[staff project](#the-staff-project-and-the-sheets-own-script-784), the staff
project's own edit trigger runs it instead (`noticeWeeklyDataVersesOnEdit`). A simple
`onEdit` trigger can't fetch Bible text. Without the
[installed trigger](#name-not-in-the-name-dictionary-popup), there's no
message, and the dialog still checks. It needs no new permission: the script
already uses every service it needs, and the trigger runs with the access its
admin gave when installing it. It adds no work to opening the spreadsheet. To
remove it, delete `WeeklyDataVerseNotice.gs` and its one call in
`ScheduleAssignmentChecks.gs`.

**After the deploy,** on the live sheet: note a future Sabbath's `Bible Verses`
cell, enter a long reference such as `John 13:1-17`, check the message, and put
the cell back as it was. If nothing shows, look for
`onScheduleNameCheckEdit` in **Extensions → Apps Script → Executions**.

**How long is too long?** There's no exact number of characters, since line
breaks, poetry and the rest of the page matter too. These are **results from
881 test passages, not guarantees**, and the code doesn't use them. Characters
include punctuation and spaces:

| Where | Every test passage stayed at 10 points at or under about |
| --- | --- |
| Queens Regular or Holy Communion, ordinary two-hymn week | 140 Chinese and 490 English characters |
| Queens Regular, four hymns | 110 Chinese and 350 English characters |
| Brooklyn | Chinese: about 240. English: it depends on that week's Encouragement, so check the message |

In Brooklyn, the shortest English passage to print smaller had anywhere from
104 to 1,043 characters, depending on the week. The Encouragement's own length
doesn't predict it well either, and these weeks used the preview's filler
English, so one number would mislead.

## Data precedence and fallback behavior

For a requested date, the API builds data in this order:

1. `Sabbath Calendar` supplies the canonical date, quarter, metadata, and roster.
2. Nonblank values from matching `Weekly Data` rows are applied by
   location. If duplicate rows exist, the lowest row in the sheet wins for each
   nonblank field (the code would order them by a `Last Updated` or `Timestamp`
   column, but the tab has neither); a blank later cell does not
   erase an older nonblank value.

The printed bulletin uses the same `Weekly Data → Bible Verses` value as the
app, with no print-only fallback (#622). The print dialog had a verse picker
until 1.6.1, which saved a print-only verse in a `PRINTED_BIBLE_VERSE_*` Script
Property; the next **Create Word Doc…** deletes any left.

Blank content remains blank in the API and renders in the app as "Not set yet",
or "Not assigned yet" for a person (#838), or as the bilingual printed
placeholder. There are two exceptions:
- a blank `Bible Verses`: the printed bulletin isn't made until it's filled in;
- a blank `Hymn of Praise` or `Hymn of Response`: it gets its default hymn when
  the location has anything else (see [`Weekly Data`](#3-weekly-data)).

A missing schedule is different: the `Sabbath Calendar` tab, its `Date` column,
or the Sabbath's row is gone, so there's no schedule record at all (#580).
Then:

- **App 1.6.0 and later** send their version with each request
  (`appVersion=1.6.0`), and get the bulletin with every schedule field blank,
  `Weekly Data`'s content, and `scheduleNotSet: true`. The app shows "This
  Sabbath's schedule isn't set yet" above the rest, which shows "Not assigned
  yet". It
  doesn't store that bulletin, so a copy it stored earlier, with a schedule,
  is shown instead, and the next look asks again.
- **Older apps, and the API checks** (`verify-bulletin-api` and the external
  dependency monitor), get the error as before: `Schedule sheet not found: …`,
  `Schedule sheet is missing a Date column`, or `No schedule found for …`. An
  older app keeps showing the last copy it stored, rather than a blank one it
  can't explain. `SCHEDULE_NOT_SET_APP_VERSION` in `BulletinApi.gs` sets the
  first version that gets the bulletin instead. This is a
  [changeover](../feature_designs/bulletin_spreadsheet_tags.md#changeovers):
  a cleanup issue opens once no older app has asked for 14 days.
- **The printed bulletin** is still made, with its roster as `TBD`, and the
  dialog says the Sabbath Calendar has no schedule for that Sabbath yet.

### Public response boundary

The response is shaped by the explicit `COLUMN_SCHEMA` and the reviewed intake
mapping. The app may receive schedule metadata, bilingual worship content,
redacted roster roles, `metadataTranslations`, and the Brooklyn-specific fields
`technician`, `encouragement`, and `sabbathSchool`. It does not receive arbitrary
columns, full names, pinyin, email addresses, or timestamps.

The production web app is configured to execute as the deploying account and be
accessible anonymously. This is required for an installed app that cannot stop
for an interactive Google login. The endpoint must therefore remain narrowly
allowlisted and privacy-filtered.

It also answers only for dates near today: from 14 days back to 120 days ahead
(`publicDaysBack` and `publicDaysAhead` in `BulletinApi.gs`), so nobody can read
the roster's history week by week. The app asks only for this Sabbath and the
next; the API checks ask for the coming Sabbath. Any other date gets
`Bulletins are available from … to …`. The printed bulletin doesn't go through the
web app, so it can still be made for any date.

The errors it returns are the ones written for callers: a bad date, a date
outside that window, and the missing-schedule errors above, which the app shows
under the bulletin. Any other failure, such as a Google service error, returns
`The bulletin is unavailable right now. Please try again later.`, and the details
go to the project's execution log (**Executions** in the Apps Script editor).

## Privacy, auto-translation, and name behavior

The public `/exec` endpoint is anonymous by design, so every returned value must
be treated as public.

- Person fields are reduced to a first name and last initial where possible.
- `Choir` is preserved as a role value.
- Email addresses, timestamps, pinyin aliases, and full last names
  are never returned.
- The digital bulletin always uses English/redacted names. It must never use a
  Chinese dictionary name or a pinyin alias.
- Physical generation runs with full names and may print a Chinese line followed
  by the canonical English line.
- English↔Chinese and pinyin lookups are only for physical printing. A matched
  pinyin alias resolves to the dictionary's canonical English/Chinese row; it
  does not create a new person or alter the digital API.

### Machine translation

The API machine-translates three schedule metadata fields (`Special Remark`,
`Tithe Purpose`, and `Pastor Travel`) from English into Traditional Chinese
(`zh-TW`), Simplified Chinese (`zh-CN`), and Spanish (`es`), returned in
`metadataTranslations` alongside the original English. These short notes are
unlabeled by design. For Tithe Purpose and Pastor Travel, the app shows the
original English on the next line when it differs from the translation; the
Special Remark, the first line of the Announcements banner, shows the translation only. This path must not be used
for Bible text, Bible references, names, hymns, or sermon titles. How it works
in detail is in
[Offline bulletin translation](../feature_designs/offline_bulletin_translation.md#current-behavior).

The `Weekly Data` announcements are machine-translated into the languages each
line wasn't typed in (`translateBulletinAnnouncements_`), names and all; how and
why is in
[Announcements](../feature_designs/announcements.md#its-machine-translated-into-every-language).

The printed Brooklyn bulletin's English Sabbath Encouragement is a labeled
machine translation from the Chinese original (no original English exists), with
recognized Bible quotations printed as BSB text. Read [What the printed bulletin
does today](sabbath-encouragement-copyright.md#what-the-printed-bulletin-does-today)
before changing that source or translation policy. Do not extend machine
translation to Scripture, names, or worship content.

## Chinese script

The printed bulletin and the text staff read in the spreadsheet use different
Chinese scripts on purpose (#565):

- **Printed bulletins are in Traditional Chinese.** That covers the church
  name, headings, Bible book names, the schedule, the Tithe & Offering notes, and the
  Sabbath Encouragement. The bulletin is formal, and most of the people who read
  it on paper are older members. Younger readers mostly use the app, which shows
  either script. What staff type (names, titles, announcements) prints as
  typed, in either script. An announcement typed in another language is
  machine-translated into Traditional.
- **Staff-facing text is in English and Simplified Chinese.** That covers the
  Create bulletin dialog, alerts, error messages, cell notes, and column help.
  The people who run the bulletin read Simplified. The text uses the terms in
  Google Sheets' Simplified Chinese interface (电子表格, 工作表, 单元格), so it
  names what staff see on screen.

Don't change one to match the other. A comment above the staff-facing strings in
each script points here. Anything that reads input accepts both forms, for
example `牧[師师]` and `長老|长老`.

## Digital mobile bulletin behavior

The native mobile app is the primary digital product. The PWA is a maintained
preview, not a release channel.

### Sections and location-specific rules

- Once the page scrolls past its picture, the floating title names the church
  and the Sabbath shown, such as `Queens · Nov 28` (`皇后區 · 11月28日`), so
  someone checking both churches and both weeks can tell which page they're on
  (#837).
- Queens has separate **Sabbath School** (安息日學) and **Worship Service** (崇拜聚會,
  as on its printed bulletin) sections, and so does Brooklyn (#757).
- A hymn, the Bible verses and the lesson are rows to tap, with an icon and a ›, in
  place of buttons (#757). A hymn opens a sheet with its choices, and the others open at
  once. A row with nothing to open is plain text. See **Tappable rows** in
  [UI/UX Design](../UI_UX.md).
- Queens `Flower Offering` appears under **Worship Service**, not under **Sabbath
  School**.
- Both Sabbath School sections show the hymns on one row, **Opening Hymns**
  (開會詩歌), each hymn its own row to tap, and under them **Closing Hymns**:
  "Same as the opening hymns" (同開會詩歌), as the printed bulletin says it;
  with one hymn, both in the singular (#841). Then the week's lesson, which opens on the
  Sabbath School website. If the lesson catalog
  can't be reached, the lesson row shows "Not set yet".
- Brooklyn's digital Sabbath School section otherwise contains only Prayer,
  Sabbath Encouragement, and Sabbath School. Unplanned welcome, song/Bible
  verse, closing prayer, and Five Minutes Break rows are omitted.
- The Special Music row shows the piece under its performer when the weekly
  sheet names one. Brooklyn, which has no performer column, shows the row only
  then, with "Not assigned yet" for the performer.
- A hymn links to whichever of the app's hymnals has it, and one that none has
  offers only **Search YouTube** (see
  [Bulletin hymn resolution](../feature_designs/bulletin_hymn_resolution.md)).
- Brooklyn uses the label `Sabbath Encouragement`, not `Sabbath Message`.
- After **Worship Service**, an **Announcements** section shows the location's
  `Weekly Data` announcement in the reader's language
  (`getBulletinAnnouncements`), with another language where a translation is
  missing (#562). They're in a banner at the top of the location's card, after the Special Remark, in place of the Special Remark banner (#709); with neither, there's no banner. Announcements don't
  count as a location's content, so alone they don't hide Brooklyn's
  joint-service note.
  Below them, once, the bulletin offers the Friday-morning notice (#709).
- The bulletin doesn't link to the master spreadsheet, which only church
  accounts can open (#553).
- Every blank field displays "Not set yet", or "Not assigned yet" for a
  person (尚未確定 and 尚未安排 in Chinese), in words rather than `TBD`, which
  staff may type in a cell too (#838). The exceptions are the Hymn of Praise and
  Hymn of Response, which the API fills with their defaults when the location
  has anything else.
- The first name the API withholds on the page ("Name withheld", 姓名保留) has
  a note under its row, once: "Some names are not shown in the app, for
  privacy." (為保護隱私，部分姓名不顯示。, in Simplified for a Simplified
  reader; #838). A populated field suppresses the cautious joint-service
  fallback note for Brooklyn, and the defaults alone never do.

### Caching and refresh

The app's side is in [`services/BulletinService.ts`](../../services/BulletinService.ts)
(`isBulletinCacheFresh`, `readCachedBulletin`, `cacheBulletin`) and
[`app/(tabs)/home/bulletin.tsx`](../../app/%28tabs%29/home/bulletin.tsx) (`loadWeek`,
`refreshWeek`, `REFRESH_COOLDOWN_MS`, `MIDNIGHT_RELOAD_SPREAD_MS`); the API's is
`cacheSeconds` in [`BulletinApi.gs`](../../google-apps-script/BulletinApi.gs).

- The API caches privacy-filtered responses for 120 seconds. A response for an
  app from 1.6.0, which may come without its schedule, is cached apart from one
  for older apps and the API checks.
- The app stores each successful bulletin response per Sabbath date on the
  device, with when it downloaded it and the app's version, except one without
  its schedule (`scheduleNotSet`), which never replaces a stored copy.
- A stored copy is out of date once it's more than 30 minutes old, counted from
  its download, automatic or by **Refresh**; once its Sabbath has begun, if it
  was downloaded before then; and when another app version saved it, so an app
  update shows what the new version reads
  ([#702](https://github.com/New-York-Chinese-Seventh-day-Adventist/sda-church-app/issues/702)).
- The app checks the stored copy's age when the bulletin opens, when the app
  comes back to the foreground (including unlocking the phone), and when
  switching between This Week and Next Week. It shows the stored copy at once.
  If that copy is out of date, it downloads a newer one in the background and
  swaps it in. The spinner shows only when the phone has no copy yet, or for a
  **Refresh**.
- Nothing checks on a timer while the page stays open, except at two midnights:
  when the Sabbath begins, and when the page moves on to the next week after
  the Sabbath. Then each phone with the page open asks again at a random moment
  in the next 5 minutes, so they don't all ask in the same second. Until then,
  it keeps showing the week before.
- Under the date, the page says when the copy it shows was downloaded:
  "Updated 3:16 PM", or "Updated Nov 26, 3:16 PM" for a copy from another day
  (最後更新：下午3:16; #836).
- A failed download keeps the stored copy, even an outdated one, and says so in
  one line, with when that copy is from: "Couldn't update. Showing the copy
  from 3:16 PM.", or "Couldn't update: no connection. …" when the phone has
  none (#836). Only with no copy to show does it show the error, with **Try
  Again**. It doesn't make the copy any newer, so the next check asks again.
- Next Week loads lazily when opened.
- **Refresh** downloads a new copy whatever the stored copy's age, then waits 2
  minutes before it can be tapped again. That matches the API's 120-second
  cache, so a refresh after the wait can always get a newer copy. Then the page
  says what it found, "Up to date. Changes are shown." or "Up to date. Nothing
  has changed.", and counts down the wait in words, "Refresh again in 1:45",
  also after the app is closed and opened again (#836). Staff checking an edit
  who see "Nothing has changed" right after editing are within the API's 120
  seconds: refresh again once the wait is over.
- What this means for the API's limits is under
  [Bulletin API](service-limits-and-costs.md#bulletin-api-apps-script) in Service
  limits and costs.

### Bible references

The app recognizes book names in every app language, their published short forms
(such as `Jn`, `Sal`, or 約), and same-chapter ranges. When it
can read an entry, it shows that reference in the app's language, and a tap on it
opens it. For several passages, it shows and opens only the first one; for a
range across chapters, it shows and opens only its first verse; and a bare book name
opens chapter 1. An
entry it can't read, such as an unknown book, a backwards range, or a chapter range
like `John 3-5`, is shown as entered, and a tap opens Genesis 1:1 rather than
guessing a location (`parseScriptureReference` in `services/BibleService.ts`,
`app/(tabs)/home/bulletin.tsx`).

## Printed bulletin generation

The **Printed Bulletin → Create Word Doc…** action is the only normal
manual workflow. It makes a Google Doc to check and edit, then the Word copy
that's printed (step 3), with no PDF: staff edit the Doc
most weeks (a long sermon title, a change of special music), so a PDF made with
it would soon be out of date, and Google Docs can download a PDF whenever one is
needed. It opens a staff dialog that:

1. defaults to the closest upcoming Saturday;
2. links the operator to the `Weekly Data` tab;
3. lets the operator select Queens or Brooklyn;
4. supports Queens Regular or Queens Holy Communion; Brooklyn Communion is
   intentionally disabled, with no note, since the missing choice shows it;
5. checks the Bible reading in `Weekly Data → Bible Verses`, the same one the
   app shows. It doesn't show the verse, since it's in the sheet. While the
   verse is blank or can't be read, a red note above **Preview** says why (and,
   for one it can't read, how to write it), and **Preview** stays off. To change
   it, close the dialog, edit `Weekly Data`, and open the dialog again;
6. fills in that Sabbath and location's `Weekly Data` announcement, as the app
   shows it, under **+ Add announcement**, with an English and a Chinese box
   (#562). The operator can change or remove it, or add another (two or more
   print numbered), for this print only: nothing is saved, and the app keeps
   showing `Weekly Data`'s. A side left
   blank, or one whose other side was changed, is machine-translated when the
   Doc is made; and
7. in step 3, below where **Preview ready** appears, makes the print version of
   the week's Doc. See [Printing the final version](#printing-the-final-version).

It's three numbered cards, a few words each, because people skim: **1. Fill in
Weekly Data**, with a link to the tab; **2. Preview & check**, which makes or
updates the Google Doc to check and edit; and **3. Convert and send .docx to
pastor**. Step 2 says the preview may run taller than the print, since Docs
gives a line with Chinese its font's height (up to 1.45 times the size for a
character in the fallback font), and that step 3's .docx fixes it, so nobody
shortens a bulletin that only runs long in the preview. Step 3 opens with the one tip that changes the printout, in a large
highlighted note: "Mac preferred: font looks better", over a smaller "Open in
Microsoft Word or free LibreOffice." **⬇ Download .docx** shows on the right,
under **Make .docx**.
There's no Cancel or Close button: Google's X closes the dialog, as in the
app's popups.

A long passage prints smaller to stay on its page, each language at its own
size (see [Long Bible text](#long-bible-text)). **Preview ready** then gives
both sizes, such as "Chinese 10 points, English 8.5 points". Under 8 points, it
adds that the text may be hard to read and a shorter passage is an option. That's
advice: it doesn't stop the bulletin or limit the size. The dialog asks first
only when a passage may not fit even at the smallest size, 1 point. That check
comes before the Doc is made, so for Queens it assumes an ordinary week's
Sabbath School rows. If the text can't be read, it doesn't ask.

The generator requires the operator to authorize Sheets, Docs, and Drive access.
The anonymous public API never invokes the print generator.

### Output names and Drive folders

The canonical names are:

```text
YYYY-MM-DD Bulletin - Regular Worship
YYYY-MM-DD Bulletin - Holy Communion
```

The Google Doc is stored in the location-specific output folder:

- Queens: the configured Queens folder;
- Brooklyn: the configured Brooklyn folder;
- legacy folder configuration is only a fallback.

If a saved Google Doc ID is valid, the generator updates it. A trashed, deleted,
or inaccessible saved Doc is treated as missing and a new Doc is created. This is
why finding an old Doc in Trash does not cause the next run to update that copy.
Before #558 the generator also made a PDF. If one was made for the same date and
location, making the Doc again moves that PDF to Drive Trash, so it can't be
mistaken for the edited Doc.

The Doc IDs are Script Properties by Sabbath. The project settings page can
manage only 50 properties by hand, so after each Doc is made the generator
deletes these, and the PDF IDs from before #558, for Sabbaths more than four
weeks past (#622). Until #562 the dialog saved each week's announcements there
too (`PRINTED_ANNOUNCEMENTS_<date>`); the next Doc deletes any left, whatever
their week. The [weekly automatic draft](#weekly-automatic-draft)'s record of
each week (`PHYSICAL_BULLETIN_AUTO_<date>`) goes after four weeks too. A reprint
of an older week makes a new Doc. The Docs and PDFs themselves stay in Drive,
and no other Script Property is touched.

### Page and fold order

All printed output is landscape US Letter with two vertical panels and an explicit
center fold gutter. Keep the panels and gutter wide enough for duplex printing;
never solve overflow by clipping the center of either panel.

Queens Regular is two physical pages:

1. left: Church at Study; right: Church at Worship, with
   [the footers](#the-sabbath-school-and-tithe--offering-footers) below them;
2. left: announcements/schedule; right: shared cover.

Queens Holy Communion is four physical pages in imposed order:

1. left: announcements/back; right: cover;
2. left: Church at Study, with the
   [Sabbath School footer](#the-sabbath-school-and-tithe--offering-footers)
   under its verses; right intentionally blank;
3. left intentionally blank; right: Church at Worship, with the Tithe & Offering
   footer below it;
4. left: Foot Washing; right: the complete Holy Communion service.

The Communion ceremony has fixed references and fixed order. The `Weekly Data`
study verse cannot replace the Foot Washing or Communion readings. Communion service
assignments use the `Leadership` tab's head pastor (or, without one, its first
pastor), with the title, except for Congregation. Brooklyn Communion is
rejected server-side and should remain disabled in any intake UI.

Brooklyn Regular is three physical pages:

1. left: fellowship/service locations; right: shared three-location cover plus
   Mandarin-only Zoom information;
2. left: Brooklyn Sabbath School; right: Brooklyn Sabbath Worship, with the
   same [footers](#the-sabbath-school-and-tithe--offering-footers) as Queens
   Regular;
3. bilingual Sabbath Encouragement spread.

The Brooklyn cover uses Brooklyn as the primary address while still highlighting
all three locations. The Zoom rows are two on top and one centered below, with
the topic before the day/time.

### The Sabbath School and Tithe & Offering footers

Queens Regular, Queens Holy Communion, and Brooklyn Regular share two footers
(#833): the **Sabbath School footer** under Sabbath School, and the **Tithe &
Offering footer** under worship.

```text
   Sabbath School footer                Tithe & Offering footer
                                    ───────────────────────────────────
         [app QR code]                  Tithes & Offerings | 什一奉獻…
           下載 APP                     現金奉獻：…  (Chinese notes)
      Download Mobile App               Cash offerings: …  (English)
```

- **Sabbath School footer (left half):** the Download Mobile App code on its
  own. The app isn't only a way to give, so its code sits apart from the Tithe &
  Offering notes. It also has room for a code that could later open the week's
  verse in the app (#768).
- **Tithe & Offering footer (right half):** the Tithes & Offerings heading and
  the cash-offering notes, under a rule over that half only. The bulletin prints
  no code for gifts by bank transfer or card: people make them in the app's
  **Tithe & Offering** page.

The rule is the first line of the right-half cell, so it never crosses the
fold. The notes are inset 6 points from each side, so a full line stays about
20 points from the sheet edge. A code turned on later (only Zelle is listed,
reserved for #384) gets its own 80-point column beside the notes, which narrows
them, so check the fit with a long week before deploying it.

Queens Holy Communion puts each footer on its own doc page, because the left
half of its worship doc page folds to the blank page 6. The Sabbath School
footer goes under Church at Study and its verses (page 2), and the Tithe &
Offering footer under Church at Worship (page 3), which face each other in the
folded booklet as they do in Queens Regular.

### Type

The pastor's rules for the printed bulletin (#603):

- English prints in Times New Roman and Chinese in one Song (Ming) style font,
  set run by run: a Doc holds one font per run, so `setPrintedFontFamilies_`
  gives the Latin font to everything and then the Chinese font to each run of
  Chinese characters and punctuation.
- No text is smaller than 10 points, except a [long Bible
  passage](#long-bible-text). Body and table text is 10 points with
  single line spacing (0.9 for the Tithe & Offering notes), panel titles 13, the
  announcement and Tithe & Offering headings 11, and the Sabbath Encouragement's headings
  12. Long announcements stay at 10 points; shorten them in the Doc.
- A panel title's Chinese line sits right above its English line, with single
  spacing between them.
- Chinese stays regular (not bold), as before.

Google Docs prints only fonts in its own **Font → More fonts** list, so a Mac
font such as 宋體-繁 (Songti TC) can't be used in the Doc; to print in it, see
[Printing the final version](#printing-the-final-version). In that list,
**UoqMunThenKhung** (宇文天穹) is the only Ming style face for Traditional
Chinese, so it's the default. It has every common Traditional character and the
Simplified forms Japanese shares (国, 会), but not most Simplified-only ones
(张, 陈), and it lacks these 67 rare characters of the CUV Bible:
儹匉咷嗐嘬噝墁戥挓揝搋摞杴橛汊洑玎璫癤瞅矬碡磣秸窨綹繸纍羢臌荽菢蒺蔯蔻薅虼蝘蝻蟥蠓訇誆讟賙跐蹧躥醡鍤鏇鏊鐏颻餂饈騌騸鴞鵀鶘鶿鸇鸕麀麃鼫. Each character it lacks prints in the fallback font, alone; the rest of the name
or verse stays in UoqMunThenKhung.

There is no font menu in the sheet (the **Fonts…** dialog was removed in #887).
IT changes a font without a deploy, in **Extensions → Apps Script → Project
Settings → Script properties**, by setting one of the properties below to a font
name from Docs' **Font → More fonts** list. The next **Create Word Doc…** uses
it, and deleting the property goes back to the default. A Doc already made
changes only when it's made again. A name Docs doesn't offer prints in Docs'
own fallback font, so delete the property to undo it. Another font can change
the line heights, so check that the next Doc still fits its pages. These
properties change only the Doc's Chinese and English and its printouts. They
never change the Word copy's Chinese, which is always Songti TC (see
[Printing the final version](#printing-the-final-version)).

| Script property | Default | Used for |
| --- | --- | --- |
| `PRINTED_BULLETIN_CJK_FONT` | `UoqMunThenKhung` | All Chinese |
| `PRINTED_BULLETIN_LATIN_FONT` | `Times New Roman` | English, digits, and Latin punctuation |
| `PRINTED_BULLETIN_CJK_FALLBACK_FONT` | `Noto Sans SC` | Each Chinese character UoqMunThenKhung lacks |

**Check after the deploy that removes Fonts… (#887).** A font chosen earlier in
Fonts… is still a Script Property, and now nothing in the sheet shows it. In
the script's **Project Settings → Script properties**, look at the three
properties above. If one is set and isn't wanted, delete it to return to the
default. If someone set it on purpose, leave it. The code never deletes them.

The script knows UoqMunThenKhung's characters (`PRINTED_DEFAULT_CHINESE_FONT_COVERAGE_`)
but not another font's. With another Chinese font set, every Chinese character
uses it and the fallback font isn't used.

### Long Bible text

A long Today's Verse used to push the bulletin onto another page. Since #889,
it prints smaller to stay on its page, in the Queens box under the Sabbath
School (Regular and Holy Communion) and in both of Brooklyn's halves under the
Sabbath Encouragement.

- **Each language gets its own size:** the largest that fits, going down half
  a point at a time from 10. If only the English is too long, the Chinese
  stays at 10, and the other way round. Headings and references stay at 10.
- **There's no readability minimum.** This is the maintainer's decision
  (2026-12-01), and the one exception to the 10-point minimum (#603). Very long
  passages, and poetry (which keeps its line breaks), can print too small to
  read. In the preview, all of Isaiah 40:1–30 prints at 1.5 and 2 points in
  Queens, and Psalm 23 prints at 1.5 points in Brooklyn in a week with a long
  Encouragement. The Bible text is never shortened or changed, so the only fix
  is a shorter passage.
- **The smallest size is 1 point.** Word stores sizes as whole half points, at
  least 2 ([MS-OI29500 17.18.42](https://learn.microsoft.com/en-us/openspecs/office_standards/ms-oi29500/2d0bf5fa-cdf4-4e5f-9a49-d3b3e0a2a35c)),
  and the Word copy reads only whole half points. The spacer paragraphs already
  use 1 point in Docs, but they're empty: visible text that small hasn't been
  checked in a real Doc. Text too long even for 1 point, such as all of Psalm
  119, prints at 1 point, and the dialog says it may not fit.

**How it counts.** A character count can't tell whether a passage fits: each
language wraps in its own column, and poetry keeps its line breaks. In Queens
Regular, at 10 points, one passage of 533 English characters was too long,
while one of 740 fit. So `pickPrintedBibleTextSize_` adds up each line's
character widths (`estimatePrintedTextWidth_`) and counts the lines it takes.
The verse is counted cautiously: a line may stop up to 1.25 characters (Chinese)
or 2 ems (English) short of the edge. In the preview, that never came out too
low, at any size from 10 to 1 point. The text around it (Queens' Sabbath School
rows and Brooklyn's Encouragement) is counted at its most likely length, since
overcounting it would take room from the verse. Each language must fit its own
room, with 8 points to spare:

| Where | Room for each language's verse |
| --- | --- |
| Queens Regular | 215 points, less 11.5 for each line past two in a Sabbath School row: 203.5 in an ordinary two-hymn week, and less with more hymns or a long lesson title |
| Queens Holy Communion | 220 points, less the same |
| Brooklyn, Chinese | 488 points, less 11.5 for each line of that week's Chinese Encouragement |
| Brooklyn, English | 463 points, less 11.5 for each line of that week's English Encouragement |

The languages' rooms don't depend on each other: in Queens they share a row as
tall as the taller one, and in Brooklyn they're in different halves. In the
Doc, a character UoqMunThenKhung lacks makes its line taller, so all of a
Chinese passage's lines count as 1.45 times their size if it has one, though
the Word copy's lines don't get taller. The settings are in
`PRINTED_BIBLE_TEXT` in `PrintedBulletin.gs`.

**How it was measured.** The rooms come from the
[printed bulletin preview](#printed-bulletin-preview)'s Word copy, which has
less room than the Doc. Then the finished code's own sizes were drawn on 4,184
full pages, each as a Word copy and a Doc: Queens Regular and Holy Communion,
Queens with four hymns, and with a long lesson title as well, and Brooklyn in
all 52 Encouragement weeks. Nearly 40% of the pages used passages from
chapters that weren't used to set the limits. Nothing it said would fit
overflowed, and the tightest had 7.7 points to spare. The preview's English
Encouragement is filler, so a real translation can leave more or less room.
No long passage has been measured in Songti TC yet. The [Songti TC
preview](#songti-tc-preview) draws some on the release PR, but only a real print
after the deploy can confirm them. It also has to show the size Google gives
each paragraph's end. If that's Docs' own 11 points, the verse's lines still
follow its text, but the 10-point text around it prints taller than the preview
draws it, and a nearly full page can run over. Measure again after changing the
fonts, the
line height, the column widths, or what's printed in these halves.

Communion's fixed passages don't change size. They fit at 10 points in both
the BSB and the KJV.

### Printing the final version

The Google Doc is the preview: staff check and edit it. **Everyone prints from
the print version**, a Word file with the final fonts and spacing (#627). The
pastor's preferred Chinese font is Songti TC (宋體-繁). It comes only with
macOS, under Apple's license, and Google Docs can't print it: Docs prints only
fonts in its own list, and none of its Chinese lists (Traditional, Hong Kong or
Simplified) has a Song face besides UoqMunThenKhung. On a Mac, the print
version's Chinese is in Songti TC, in Word or LibreOffice. On any other
computer, they put in a similar Chinese font, so the Chinese looks different, but the layout
holds: the copy's exact line heights come from each line's font size, not from
the font, and Chinese characters are one em wide in any Chinese font. The
dialog's step 3 says both.

1. Make and edit the week's Doc with **Preview**, as usual.
2. After the last edit, in step 3 of **Printed Bulletin → Create Word Doc…**,
   with the date and location chosen, click **Make .docx**. It reads the
   Doc as it stands, so a copy made before an edit misses that edit.
3. Click **⬇ Download .docx**.
4. Send it to the pastor on WhatsApp, to print on a Mac.
5. Open it in Microsoft Word or the free
   [LibreOffice](https://www.libreoffice.org/download/download-libreoffice/).
   Either uses Songti TC on a Mac, which is why a Mac is preferred; elsewhere
   they put in a similar Chinese font.

The copy is saved as `<Doc title> (Word, Songti TC).docx` in the Doc's own
Drive folder, replacing that week's earlier copy. The Doc doesn't change. The
script exports the Doc as `.docx` through the Drive API, with the permissions
it already has, and changes only `word/document.xml` and `word/styles.xml`:

- Every run's East Asian font becomes Songti TC. A run in the Doc's Chinese or
  fallback font gets Songti TC in every slot. English keeps its own font.
- Songti's lines are taller in Word than UoqMunThenKhung's are in Docs. With
  only the font changed, a Queens Regular bulletin ran to four pages. So each
  paragraph of text gets an exact line height: 1.15 times its largest font
  size, times its own line spacing. Where all the text is under 10 points,
  which only [long Bible text](#long-bible-text) is, its own size sets the
  height, even if the paragraph's end is larger. Set
  `PRINTED_BULLETIN_WORD_LINE_HEIGHT` to
  change the 1.15 without a deploy; values outside 0.8 to 2 are ignored.
- A paragraph with a picture (the cover, the QR codes, the logo) keeps its own
  spacing, since an exact height would crop the picture. Empty `<w:p/>`
  paragraphs are left alone too.
- The document grid is removed, so Chinese lines don't snap to it.

If the copy runs onto an extra page, lower `PRINTED_BULLETIN_WORD_LINE_HEIGHT`
a little, such as to 1.1. If tall characters look clipped, raise it, such as to
1.2. The next **Make .docx** uses it.

## Weekly automatic draft

Each week, at a set time, the script makes the Sabbath's bulletin by itself
for each location, as a draft beside the usual one, and leaves it in Drive
(#855). It sends no email or other notice. People still check it and print
it. **Create Word Doc…** works as before, for any change.

- **When:** Saturday around 9:30 am New York time, for that same day's
  bulletin. The data is sometimes final only that morning, and printing
  happens between 9 and 10 am. A weekly trigger runs it, and Apps Script runs
  a weekly trigger within about 15 minutes either side of its time. The time
  is a Script Property, so it can change without a deploy. A time on another
  day makes the coming Sabbath's.
- **What:** each location's Google Doc and Word copy, named as a hand copy is,
  with ` (automatic draft)` after the title, such as
  `2026-12-26 Bulletin - Regular Worship (automatic draft)`. They go in an
  `Automatic drafts` folder inside the location's folder, which the script makes
  the first time. Queens is Regular or Holy Communion as Create's automatic
  choice picks it, from `Special Remark` ("communion" or "foot washing").
  Brooklyn is Regular, as it has no Communion layout yet. The draft uses the
  same data and layouts as Create, so the
  [printed bulletin preview](#printed-bulletin-preview) shows its pages too.
- **No duplicates:**
  - Where someone already made that Sabbath's hand copy, no draft is made.
  - Making the hand copy moves that week's automatic Word copy to the trash, as
    Create does with old PDFs, so each week has one .docx to print. The draft's
    Doc stays.
  - A draft someone has edited is never made again: the script compares the
    Doc's last-updated time with the one it recorded.
  - Each week runs once: later runs see it's done, and a run by hand away from
    the set time makes nothing.
- **Failures:** a location that fails is tried again 5 minutes later, 3 times
  in all. A location with no readable verse in `Weekly Data` isn't made. If
  the drafts aren't in their folders by about 10 am, make the bulletin by hand
  as usual, and tell IT.
- **The log:** each run writes one line per location to its log (Apps Script →
  **Executions**): made and its layout, skipped, left to the hand copy, left
  as someone edited it, not made and why, or failed with the error. A setting
  it can't read is logged there too.

Nothing here runs when the sheet opens: `onOpen` stays menus and their upkeep
([onOpen's 30 seconds](#header-protection-and-validation-automation)). Each
location starts only in a run's first 2.5 minutes, so it can finish within Apps
Script's 6-minute limit; any location left goes on in a one-off
`runAutomaticBulletinDraftsSoon` run a minute later. A run counts from 20
minutes before the set time to 3 hours after, for the trigger's early runs and
the retries.

### Settings

Script Properties (Apps Script → Project Settings → Script properties):

| Property | Value |
| --- | --- |
| `PRINTED_BULLETIN_AUTO_SCHEDULE` | The day and time, New York time, such as `SAT 09:30` (the default when blank). The weekly trigger is set from it, so run `installAutomaticBulletinDrafts` again after changing it; until then, runs keep the installed time and log the difference. Install refuses a setting it can't read. |
| `PRINTED_BULLETIN_AUTO_SKIP` | Sabbaths to skip, for holidays and special services: `2026-12-26, 2027-01-02 brooklyn` skips both locations on the first and Brooklyn on the second. `off` stops every week until it's removed. No install needed. An entry it can't read, such as a date that isn't a Saturday, skips nothing, and the log lists it. |
| `PRINTED_BULLETIN_AUTO_INSTALLED` | Set by `installAutomaticBulletinDrafts`: the time the trigger was installed for. Leave it alone. |

### One-time setup

The drafts run in the staff script project (#784), never in the sheet's own
script, so that the technology account owns the triggers. Set them up there
once, as the technology account, after #784's setup step that runs
`setUpStaffTriggers`:

1. Leave `PRINTED_BULLETIN_AUTO_SCHEDULE` blank in the staff project's Script
   Properties for Saturday around 9:30 am.
2. Check that the account is in `PHYSICAL_BULLETIN_ADMIN_EMAILS` there.
3. `setUpStaffTriggers` installs the drafts' trigger with
   `installAutomaticBulletinDrafts`. To install it alone, run that in the staff
   project's editor. It's safe to run again: it replaces its own triggers.
   Allow what Google asks for there, before the first run, including running
   while the account is away. The drafts come from this account.
4. Under **Triggers**, check there's one weekly `runAutomaticBulletinDrafts`
   on Saturday, 9 to 10 am, and set its failure notices to **Notify me
   immediately**.
5. On the first Saturday, check both drafts in their `Automatic drafts`
   folders, against the hand copies if made, and the run's log in
   **Executions**. Each location should take well under 3 minutes.

To stop the drafts for good, run `uninstallAutomaticBulletinDrafts` in the
staff project. To pause them, set `PRINTED_BULLETIN_AUTO_SKIP` to `off`.

## Printed edge cases and content rules

### People in the worship rows

Each worship row names its person from the location's `Sabbath Calendar`
columns:

- **Sermon and Benediction:** the sermon speaker (`Queens Sermon` or `Brooklyn
  Sermon`), with any `Leadership` title. The Queens Communion booklet's
  Benediction is the Communion pastor instead.
- **Invocation:** the two locations differ, on purpose (#707). Queens prints
  the sermon speaker, as in the Sermon row. Brooklyn prints its chair, as in
  its Chairman row.
- **Chairman:** Queens's `Chair/Pastoral Prayer`. Brooklyn's is its chairman
  column (`Brooklyn Chair`, or a plain `Chair`; see
  [`Sabbath Calendar`](#2-sabbath-calendar)) when the sheet has one and it's
  filled in, or else Brooklyn's `Chair/Pastoral Prayer`.
- **Pastoral Prayer:** the location's `Chair/Pastoral Prayer`.

The app's Queens Invocation and Benediction rows show the sermon speaker too.
The app has no Brooklyn Invocation row.

### Hymns

`PrintedHymnLookup.gs` reads the 1985 ↔ 505 number maps and both hymnals'
titles from the generated `HymnalData.gs` (#619). For each printed hymn:

- if both language values are supplied, preserve both exactly, except that a
  bare number in the Chinese value prints as `第N首`;
- if only English is supplied, fill only the missing Chinese hymn's number and
  title, such as `第2首 聖哉真神` for `AH 73 Holy, Holy, Holy`;
- if only Chinese is supplied, fill only the missing English hymn's number and
  title, such as `AH 73 Holy, Holy, Holy` for `第2首 聖哉真神`. A typed title
  prints as typed, even where the app's title differs;
- if one side is a title alone, with no number, such as `holy holy holy` or
  `圣哉真神`, find the hymn by an exact match of its title (ignoring case,
  spaces and punctuation, and in either script for the 505), then print that
  side with its number and fill the other, both `AH 73 Holy, Holy, Holy` and
  `第2首 聖哉真神`. Where hymns share a title, the only one with a twin wins;
  if they all share one twin, only the twin prints; otherwise it prints as
  typed. Nothing is guessed from a near match; and
- never copy an English title/reference into the Chinese slot. The Sabbath
  School hymns (below) print the Chinese on one line and the English on the
  next, like every other row.

Queens Regular, Queens Communion, and Brooklyn all use this shared path. The
Communion response hymn remains a fixed bilingual reference and must fit on one
line in the printed layout.

The Sabbath School hymns print in each Sabbath School panel's **Opening Hymns**
row, after the opening prayer, each hymn with the Chinese on one line and the
English on the next, like every other row, such as `第413首 教會基礎` over
`AH 348 The Church Has One Foundation` for a typed `第413首 教會基礎`
(`formatSabbathSchoolHymnsForPrint_`). On one line, a long title wrapped
mid-word. Each cell has one hymn in either language. Where the map has the
other language by number, both print. Otherwise the hymn prints once: as typed,
except that a title alone gets its number from its own hymnal, such as
`AH 2 All Creatures of Our God and King` for `All Creatures of Our God and
King`, and a bare number prints as `第N首`. Two or more hymns are numbered `1.`,
`2.`, `3.`, so a hymn's two lines read as one hymn, and a hymn in one language, such
as `第12首 讚美上帝大君王` (the cross-reference table has no English match) or a song
outside both hymnals, isn't taken for the translation of the hymn above or
below it. The list is left-aligned, one paragraph a line, with a hanging
indent: the numbers line up in one column, and each hymn's lines, its
translation and a wrapped title too, start one em further in, the width of
`1. ` in Times New Roman (`alignPrintedNumberedList_`). The block moves in by
half the room its widest line leaves (estimated from the characters), so it
still sits in the middle of the column. The .docx conversion leaves the indents
alone. With another English font set in `PRINTED_BULLETIN_LATIN_FONT`, a hymn's first line can
sit a point or so off the indent. A single hymn stays centred, like every other
row. The closing sings the same hymns, so
the **Closing Hymns** row, after the lesson, says `同開會詩歌` (`同開會唱詩` in
Brooklyn) and `Same as Opening Hymns` rather than listing them twice (`getPrintedSabbathSchoolHymnRows_`). With one
hymn, the rows say Hymn; with none, both say `TBD`. The lesson prints in the Queens `Lesson / Study` row and the Brooklyn
`Sabbath School` row, and the special music piece beside its performer (`TBD`
in Brooklyn).

A hymn, sermon title, or special music piece in only one language prints on
that language's line, beside the row's label in it: Chinese on the first line,
English on the second, with `—` on the other, as in the offering and name
cells (`printedOneLanguageText_`). So `It Is Well with My Soul` sits beside
`Special Music`, not `特別音樂`. A single Sabbath School hymn follows the same
rule; numbered ones don't.

#### Hymns with both titles in one cell

A hymn typed with its other title in parentheses prints as two lines without
them, in the Sabbath School rows and the worship rows
(`resolvePrintedTwoLanguageHymn_`):

| Typed | Prints |
| --- | --- |
| `436 歡樂安息日 (O Day of Rest and Gladness)` | `436 歡樂安息日` over `AH 383 O Day of Rest and Gladness` |
| `与主同行 (O let me walk with Thee)` | `第365首 與主同行` over `AH 554 O Let Me Walk With Thee` |
| `每日的恩典 (Grace for Every Day)`, in neither hymnal | `每日的恩典` over `Grace for Every Day` |
| `436 奇異恩典 (Amazing Grace)`, a number from another hymnal | `436 奇異恩典` over `AH 108 Amazing Grace` |

The hymnal's number and title replace the ones in parentheses only when one of
the two typed titles, or both numbers, match the hymn found. Otherwise the typed
title stays, so a number from another hymnal can't print the wrong hymn.
Parentheses with a verse number, such as `(verses 1, 3)`, print as typed.

Spaces are optional. A number typed right against its title, `436歡樂安息日`,
prints with a space after it (`spacePrintedHymnNumber_`). The title in
parentheses can have a plain number too, `436歡樂安息日(383 O Day of Rest and
Gladness)`, if the title after it is in the hymnal
(`labelPrintedInnerHymnNumber_`); `(3 verses)` is still a note.

#### Several special music pieces

Pieces separated by semicolons print in the order typed, on two lines at most
(`formatPrintedMusicList_`). A list that fits on one line follows the
one-language rule above. A longer one breaks between two pieces, where its longer
line is shortest, such as `你的信實廣大; Blessed Assurance;` over
`安穩在耶穌手中`; if no such break fits, it breaks inside a piece. What two
lines can't hold is cut off with `...`. If every piece has both titles, the
Chinese ones go over the English ones. The widths are Times New Roman's own
(`PRINTED_LATIN_WIDTHS_`), so another font set in `PRINTED_BULLETIN_LATIN_FONT`
can still wrap. A cell with its own line break prints as typed.

The sermon row sits in a thin (0.5-point) box, so it stands out at a glance. A
Docs border belongs to a whole table and would also rule between the cells, so
the row is a table inside a one-cell table that draws only the outer box, with
one-point paragraphs above and below the row (`appendSermonRow_`). The box takes
about 14 points of the worship column.

### Bible readings

Printed worship tables have separate Chinese and English reference lines. A value
such as `John 3:14-17` becomes a Chinese book reference such as
`約翰福音 3:14–17` and a separate English `John 3:14–17`; the English reference
must not be duplicated in the Chinese slot. The worship program's Bible Reading row
only points to the passage, so it has no translation names. The Queens Today's
Verse box quotes the text, so it adds them: `John 3:14–17 (BSB)` and
`約翰福音 3:14–17（和合本）` (#751).

The printed renderer uses the deterministic book map for references and the
configured HelloAO Bible API for Bible text. Bible text and references must never
be passed through `LanguageApp`, an LLM, or an improvised machine translation.
The English translation may be selected in the print dialog; Chinese is currently
CUV/和合本. Multiple parsed references are joined deliberately, but very long
passages can trigger a preflight warning or affect pagination. The Sabbath
Encouragement's English column is the one exception; see
[Privacy, auto-translation, and name behavior](#privacy-auto-translation-and-name-behavior).

### Brooklyn Sabbath Encouragement

The source PDF has 52 sequential pages. The anchor is:

```text
2026-08-22 → page 20
```

Each following Sabbath advances one page and wraps page 52 back to page 1. The
Chinese and English columns are rendered separately, with paragraph spacing and
the Today's Verse section divider preserved. The Chinese heading is intentionally
regular rather than bold or underlined.

The script's snapshot of the pages is in Simplified Chinese, like the PDF. The
Chinese column prints it in Traditional (#603): `toPrintedTraditionalChinese_`
converts each Simplified character the snapshot uses, then the words whose
Traditional form depends on context, such as 關係 but 牢繫, and 干犯 but 枯乾.
Both lists were made with OpenCC (cn to tw) and checked by reading every
changed line. A new snapshot needs both lists made again. The English column
still translates the Simplified snapshot, so its Bible references keep
matching `SABBATH_BIBLE_BOOKS_`.

### Footer QR codes

The [footers](#the-sabbath-school-and-tithe--offering-footers) print these codes:

- **Mobile App**, in the Sabbath School footer of every layout. It never falls back to the
  placeholder image: if its code isn't found, the space stays blank.
- **No ACH/card code.** Gifts by bank transfer or card are made in the app's
  **Tithe & Offering** page, so the bulletin stopped printing that code (#833).
- **Zelle**, in the Tithe & Offering footer, stays reserved in Queens until
  the treasury confirms the address (#384), and a reserved code takes no room. Brooklyn has no Zelle destination,
  so it never prints one.

Asset file names end in `_368x368.jpg`; the mobile-app caption is
`Download Mobile App | 下載 APP`. The script finds each code by its exact file name
in the QR code folder, skipping files in the trash, then by its Script Property (such
as `MOBILE_APP_QR_IMAGE_FILE_ID`). The folder is in a restricted shared drive where
most people who make bulletins are viewers, so the search goes through the Drive
advanced service, which finds a shared drive's files for viewers too
([Bulletin inputs in Google Drive](../architecture.md#bulletin-inputs-in-google-drive)).

The QR workflow generates `mobile_app_qr_code_368x368.jpg`, pointing at
`https://app.nyccsda.org/download`, and uploads it to Drive
([Admin Runbook](admin-runbook.md#bulletin-qr-codes)).

**The mobile app code** (#323). The code leads to the store pages, so the script
that prints it waited until the app was public on both Google Play and the App
Store. Both stores have released it, so it now goes live with each approved
deploy. If a printed code stops working:

1. Check that https://app.nyccsda.org/download sends an Android phone to Google
   Play and an iPhone to the App Store.
2. Check that `mobile_app_qr_code_368x368.jpg` is in the QR code folder and not in
   the trash. If `MOBILE_APP_QR_IMAGE_FILE_ID` is set, check that it names that
   file, not an old placeholder.
3. Generate test bulletins for Queens (Regular and Holy Communion) and Brooklyn,
   and scan the printed code with an Android phone and an iPhone.

## Printed bulletin preview

A pull request into `release-candidate` or `main` that changes
`google-apps-script/` gets a preview of every printed layout before it
merges (#844). The **Printed Bulletin Preview** workflow
(`.github/workflows/printed-bulletin-preview.yml`) runs the pull request's
printed-bulletin code with made-up data against a fake Google Docs, with no
Google account, sheet, or secret, and draws each page in headless Chrome. It
makes Queens Regular, Queens Holy Communion, and Brooklyn Regular, each for an
ordinary week and a long one (a long sermon title, two singers, a reading of
several verses, and four announcements). It also draws weeks whose
[Bible text](#long-bible-text) prints smaller to fit: Queens with only the
English, only the Chinese, and both smaller, Queens Holy Communion, and
Brooklyn.

**Where the pages are.** On the pull request, open the **Printed bulletin
preview** check's **Details**, then **Summary**. Its first line, **Download the
page images**, downloads the **printed-bulletin-preview** zip (kept 14 days):
a folder per layout with `page-1.png`, `page-2.png`, and so on, and
`summary.md`. Below it, the summary lists the pages drawn and the room left in
points at the foot of each booklet half, on this branch and on the base branch.
Each page image is labelled with its own numbers, and a dashed red line marks
the bottom margin. A pull request from a fork gets a read-only token, so the
workflow can't comment on it.

**When it fails.** The run fails if:

- any text is under 10 points, except a paragraph that's exactly the week's
  Bible passage, which may go down to `PRINTED_BIBLE_TEXT`'s smallest size;
- any part of a long Bible text week overflows, even if it's over on the base
  branch too (`mustFit` in `made-up-data.cjs`);
- a table or image is wider than the page, or than the booklet half or cell it
  sits in (a table may run into its cell's padding, as the 360-point tables do
  in a 368-point half);
- a booklet half that fit on the base branch no longer does, or one already
  over there grows by more than a point; or
- the renderers use something the fake Google Docs doesn't have, or ask for a
  Bible chapter or picture it has no made-up copy of. The error says which
  file in `tools/printed-bulletin-preview/` to add it to.

Heights are compared with the base because they're approximate. On today's
code, one half already reads over in the long week: Brooklyn's Sabbath
Encouragement page, whose English is made-up filler about three times the
Chinese length. A real Doc decides whether it fits; the run fails only if it
grows. The base is drawn with the same tool and made-up data as the branch,
so a fix to the preview itself moves both, and a half that then fits fails
again if it overflows.

**Running it locally.** After `npm ci`, from the repository:

```bash
node tools/printed-bulletin-preview/preview.cjs
```

It needs Chrome or Chromium (`CHROME_PATH` names one) and a Chinese font. The
workflow draws the Chinese in the bulletin's own font, UoqMunThenKhung, which
it downloads from [Google Fonts](https://fonts.google.com/specimen/UoqMunThenKhung);
put that file in a folder and pass `--fonts <folder>` to match its numbers.
Without it, any installed Chinese font stands in (on Ubuntu,
`sudo apt-get install fonts-noto-cjk`), and lines can break a little
differently. The pages go to `build/printed-bulletin-preview/`. It compares with
where the branch left `upstream/release-candidate` (or
`origin/release-candidate`); `--base <ref>` picks another, `--base none` none,
and `--only queens-regular,brooklyn-regular` some of the layouts. The made-up
weeks are in `made-up-data.cjs`: invented names only.

**What it can't show.** It imitates Google Docs, so:

- Liberation stands in for Times New Roman and Arial (the same widths), and
  Chrome breaks lines, not Docs, so a line can break a little differently;
- line heights are modelled from each font's metrics, not measured in Docs;
- the QR codes, the logo, and the cover pictures are grey boxes, at the sizes
  the script sets. A cover picture's height comes from its shape, which isn't
  in the repository, so it's measured and kept in `IMAGE_SIZES` in
  `made-up-data.cjs`: the Last Supper is 947 × 749 px (3.33 × 2.63 in
  printed), and the church sketch 1253 × 674 px. A new cover picture needs
  its size there too;
- it doesn't model how Docs moves a table row or paragraph to the next page, or
  the Word copy that's printed; and
- the data is made up, so a real week can be longer.

So a passing run doesn't replace checking a real Doc after the deploy (see
[Deployment and verification](#deployment-and-verification)).

### Songti TC preview

The bulletin is printed from its [Word copy](#printing-the-final-version) on
a Mac, in Songti TC, a font that comes only with macOS. So the release PR into
`main` also gets the **Printed Bulletin Songti Preview** workflow
(`.github/workflows/printed-bulletin-songti-preview.yml`, #852). It draws the
same layouts and pages, the long Bible text included, on a macOS runner
(`preview.cjs --word-copy`) as the Word copy prints:

- Chinese is drawn in Songti TC, which is preinstalled on GitHub's macOS 26
  image (`/System/Library/Fonts/Supplemental/Songti.ttc`), not downloaded on
  demand; and
- every paragraph without a picture gets the Word copy's exact line height:
  `PRINTED_BULLETIN_WORD_COPY.lineHeight` (1.15) times its largest size, times
  its line spacing.

It starts after the iOS key screens' batches are done: a Linux job waits for the
**iOS key screens join** of the same commit, so the Mac job never holds a Mac
while the iOS batches wait for their shared app. It can also be started by hand
from **Actions**. Its run summary opens with **Download the Songti TC page
images** (the **printed-bulletin-preview-songti-tc** zip), then the same table
as the Linux preview.

It isn't a required check, but it fails, after uploading the pages and the
summary, when:

- a booklet half no longer fits, by the same rules as the
  [Linux preview](#printed-bulletin-preview): one that fit on the base branch
  and no longer does, or one already over that grows. A half over on the base
  too is a note, not a failure; or
- Songti TC isn't on the runner. The type changes the layout too much to pass
  on another font, so the pages are still drawn, in the font macOS falls back
  to, and the summary and the error say "Songti TC not found on this runner;
  pages drawn with" that font, "Fix the job."

Apple's license allows its fonts only on Apple hardware, so the font stays
inside the macOS job: it's never copied into the repository, an artifact, or
another job. Only the drawn pages leave.

It's still the preview's own layout in Chrome, not Word's, so it's an
approximation; a real print of the Word copy is the final check. Run locally
with `--word-copy` on a Mac; elsewhere a stand-in font draws the Chinese.

## Deployment and verification

The repository is the canonical source. Local WSL deployment uses the existing
Apps Script deployment ID so the production `/exec` URL does not change. Setup
(installing clasp, `clasp login`, and copying the `.example` config files) is in
the [Apps Script README](../../google-apps-script/README.md#setup), and the test,
push, and deploy commands, with what each one changes in production, are in its
[Commands](../../google-apps-script/README.md#commands).

The deployment helper:

- regenerates `PinyinPro.gs` from the pinned npm dependency, and `HymnalData.gs`
  from `features/hymnal/`;
- writes ignored `.clasp.json` and `.clasp-deployment.json` from environment values;
- accepts `APPS_SCRIPT_PROJECT_ID`, `APPS_SCRIPT_DEPLOYMENT_ID`, and an optional
  `APPS_SCRIPT_DEPLOYMENT_DESCRIPTION` or `DEPLOYMENT_DESCRIPTION`;
- can write `CLASPRC_JSON` to the WSL clasp credential file for CI-style authentication; and
- before it pushes, when `APPS_SCRIPT_PREVIOUS_REF` names the last release's
  commit, as **Deploy Bulletin Apps Script** sets it (`HEAD^`), pulls the live
  project and warns **Apps Script edited outside git** for any file that matches
  neither that commit nor this one (`scripts/apps-script-live-check.cjs`). The
  deploy still goes ahead, which puts `main`'s code back; see
  [Apps Script edited outside git](admin-runbook.md#apps-script-edited-outside-git).

The current workflow is manual: use the printed-bulletin dialog after the reviewed
sheet rows are ready. Remove any obsolete spreadsheet installable triggers left by
the former append-only workflow. Until the code is in the staff project (below),
keep the [weekly automatic draft](#weekly-automatic-draft)'s
`runAutomaticBulletinDrafts` trigger, any one-off `runAutomaticBulletinDraftsSoon`
it has set, and the `onScheduleNameCheckEdit` trigger, which shows the unknown-name
dialog described under
[Name not in the Name Dictionary](#name-not-in-the-name-dictionary-popup) and the
[long passage message](#long-passage-message). Once the code is in the staff
project, the sheet's own script has no triggers at all: those all run from the
staff project's own.

### The staff project and the sheet's own script (#784)

The code lives in the **staff project**, a standalone Apps Script project in a
shared drive that only the technology group edits. One home for the staff tools,
and a sheet that opens faster: the sheet's own `onOpen` only builds the menu and
shows the column alerts, and the upkeep runs from a trigger with six minutes
instead of the 30 seconds an open has (#639).

| What | Where it runs | As whom |
| --- | --- | --- |
| The bulletin API (`doGet`) | The staff project's web app | The account that deploys it |
| The **Printed Bulletin** menu, its dialog, the column alerts, the English-only guard, the name check's alert | The sheet's own script ([`sheet/BulletinMenus.gs`](../../google-apps-script/sheet/BulletinMenus.gs)), which passes each to the staff project as the library `Staff` | The person at the sheet |
| The upkeep and the Hymn Bank check when the sheet opens, the [long passage message](#long-passage-message), #855's automatic drafts | The staff project's triggers, made by `setUpStaffTriggers` for the sheet by its ID | The account that ran `setUpStaffTriggers` |

Only a script bound to the sheet can show an alert or a dialog, so everything that
shows one runs through the library. The name check shows its plain alert: its
dialog needs an installable trigger in the sheet's own script
([Name not in the Name Dictionary](#name-not-in-the-name-dictionary-popup)), which
the sheet's script no longer has. The staff project reads its own
Script Properties; the sheet's script reads none. The staff project opens the sheet
by the ID in its `BULLETIN_SPREADSHEET_ID` Script Property.

**How the deploy chooses.** With both `APPS_SCRIPT_STAFF_PROJECT_ID` and
`APPS_SCRIPT_STAFF_DEPLOYMENT_ID` set in the `production` environment, each deploy
(`scripts/deploy-apps-script.mjs`, in the order `planStaffDeploy` in
`scripts/apps-script-staff.cjs` gives):

1. checks both live projects against the last release;
2. pushes the code to the staff project, saves a version, and moves the staff web
   app to it. If any of this fails, the deploy stops, and the sheet's script keeps
   what it had;
3. while `APPS_SCRIPT_DEPLOYMENT_ID` is set, pushes the full code to the sheet's
   script and moves the **old** web app deployment to a new version of it, so app
   versions from before the switch keep the latest API;
4. replaces the sheet's script with `sheet/`, with a manifest that pins the library
   to the version from step 2. The library's script ID comes from the secret and is
   never in the repository.

With either staff secret missing, the deploy works as before: the full code in the
sheet's script, and its web app redeployed.

The sheet's manifest ([`sheet/appsscript.json`](../../google-apps-script/sheet/appsscript.json))
lists its permissions, so operators approve only what the menus and edits use.
`test/apps-script-staff-project.test.ts` fails when the code starts using a service
that isn't accounted for there.

**Who can change the sheet's script.** A script bound to a spreadsheet has the same
owners, editors, and viewers as the spreadsheet
([Google's guide](https://developers.google.com/apps-script/guides/bound)), so
everyone who can edit the bulletin sheet can also change its own script. That's an
accepted trade-off: the script bound to the sheet is what gives it the **Printed
Bulletin** menu and its dialogs. So give edit access only to people trusted with the
bulletin itself, and view or comment access to everyone else. Each deploy from
`main` compares both projects with git and writes `main`'s code back
([Apps Script edited outside git](admin-runbook.md#apps-script-edited-outside-git)).
If the sheet's menus ever behave strangely, an admin runs the deploy by hand from
`main` and approves it.

Google asks each person to approve the script's permissions the first time they use
it, and again only after an update starts using a new service
([Google's guide](https://developers.google.com/apps-script/guides/services/authorization)).
Tell the people who make bulletins: **if a bulletin menu asks for Google permissions
you didn't expect, stop and tell IT.** The **Create Word Doc…** dialog says so too, at
its foot.

**One-time setup, in one sitting.** Before approving the first deploy with both
secrets set:

1. In the staff project's **Project Settings → Script Properties**, add the two
   settings it needs:
   - `BULLETIN_SPREADSHEET_ID`: the ID in the bulletin sheet's address. Without it,
     nothing in the staff project can find the sheet.
   - `PHYSICAL_BULLETIN_ADMIN_EMAILS`: the address of the account that will run
     `setUpStaffTriggers`, and of any other bulletin admin, separated by commas. It
     only decides who may run the setup functions; the menus don't use it.

   Everything else is optional. Each of these overrides a built-in default, so copy
   one only if the sheet's script has it set: `PRINTED_BULLETIN_LATIN_FONT`,
   `PRINTED_BULLETIN_CJK_FONT`, `PRINTED_BULLETIN_CJK_FALLBACK_FONT`,
   `PRINTED_BULLETIN_WORD_LINE_HEIGHT`, `PHYSICAL_BULLETIN_FOLDER_ID`,
   `PHYSICAL_BULLETIN_QUEENS_FOLDER_ID`, `PHYSICAL_BULLETIN_BROOKLYN_FOLDER_ID`,
   `CHURCH_SKETCH_IMAGE_FILE_ID`, `LAST_SUPPER_IMAGE_FILE_ID`, `SDA_LOGO_IMAGE_FILE_ID`,
   `ZELLE_QR_IMAGE_FILE_ID`, `MOBILE_APP_QR_IMAGE_FILE_ID`,
   `PRINTED_BULLETIN_QR_FOLDER_ID`, `BROOKLYN_BULLETIN_COVER_IMAGE_FILE_ID`, and #855's
   automatic-draft settings. Don't copy the weekly records (names ending in a date),
   the dialog's old `PRINTED_ANNOUNCEMENTS_…` and `PRINTED_BIBLE_VERSE_…` entries,
   `SCHEDULE_NAME_CHECK_TRIGGER`, or `PRINTED_BULLETIN_AUTO_INSTALLED`. Copy names
   exactly, and never paste the values anywhere else.
2. Make sure everyone who edits the bulletin sheet can at least view the staff
   project, as the shared drive's Viewers or through a Viewer share of the file. A
   sheet editor who can't read the library loses the menus and the edit checks.
3. Make sure the account in `CLASPRC_JSON` can edit the staff project.

Then approve the deploy. Right after it, as the account that created the staff web
app deployment:

1. In the staff project's editor, run `authorizeStaffProject` and approve the
   permissions. It names the sheet it found, says whether this account can run
   `setUpStaffTriggers`, and lists the optional settings that are set and those
   using the built-in default. **Until
   then, the new web app answers "authorization required".** Apps that still use
   the old address aren't affected.
2. Run `setUpStaffTriggers`. It needs that account on
   `PHYSICAL_BULLETIN_ADMIN_EMAILS`, and it installs #855's automatic drafts too.
   **Until then, nothing runs the upkeep or the Hymn Bank check when the sheet
   opens, there's no long passage message, and no automatic drafts.**
3. In the sheet's script (**Extensions → Apps Script → Triggers**), delete the old
   `onScheduleNameCheckEdit` trigger. **Until then, it fails on every edit**, since
   the sheet's script no longer has that function, and Google may email its owner
   about it.
4. Check: run **Bulletin API Integration** against the new address (its `url`
   input), reload the sheet and see the **Printed Bulletin** menu, make one Word
   Doc, and type a name that isn't in the Name Dictionary into the
   `Sabbath Calendar`.
5. In the status repository, `sda-church-app-status`, change the Bulletin API check
   in `.upptimerc.yml` to the new address, as the table in
   [Status page](status-page.md) shows.

Don't send the app release that switches to the new address to the stores until
step 1 has run and step 4's check passes. Until then, that release would get no
new bulletin, only the last copy it saved.

The first deploy reports the staff project's starter `Code.gs` as **Apps Script
edited outside git**. That's expected once; the push removes it.

**Retiring the old address,** eight weeks after the app release that switched to the
new one: in the sheet's script, **Deploy → Manage deployments**, archive the old web
app, then delete the `APPS_SCRIPT_DEPLOYMENT_ID` secret. After that, the sheet's
script no longer needs its own Script Properties.

**Going back** to the code in the sheet: delete `APPS_SCRIPT_STAFF_DEPLOYMENT_ID` and
run the deploy from `main`. Then delete the staff project's triggers (its editor,
**Triggers**), and have an admin use the **Printed Bulletin** menu once, which
reinstalls the name-check trigger.

From GitHub, **Deploy Bulletin Apps Script** runs the same deploy with the
`production` environment's `APPS_SCRIPT_PROJECT_ID`, `APPS_SCRIPT_DEPLOYMENT_ID`,
`APPS_SCRIPT_STAFF_PROJECT_ID`, `APPS_SCRIPT_STAFF_DEPLOYMENT_ID`, and `CLASPRC_JSON`
secrets. Every merge into `main` starts it, and it waits for
`production` approval; a pull request never deploys. How to approve it, or run it by
hand from `main`, is in the Admin Runbook's
[Deploying the bulletin Apps Script](admin-runbook.md#deploying-the-bulletin-apps-script).

If clasp authorization fails repeatedly after a fixed time window, first check the
Google Workspace session-control policy. This church account has had a 16-hour
reauthorization policy. Apps Script/clasp should be marked Trusted and the Workspace
admin's **Exempt Trusted apps** setting should cover the relevant Google Cloud
session-control policy. A recurring failure is not necessarily an expired JSON
credential.

After deployment:

1. reload the bound spreadsheet to refresh the menu;
2. generate a test date for each changed location/format;
3. verify the Google Doc link;
4. confirm the Doc is in the correct folder;
5. verify the public `/exec?date=YYYY-MM-DD&client=check` response does not
   contain email, timestamps, Chinese names, pinyin, or full last names; and
6. run the opt-in integration test when production verification is appropriate:

```bash
npm run test:integration:bulletin
```

Do not create a new web-app deployment merely to publish code. A new deployment
changes the URL and requires a coordinated mobile-app update.

## Troubleshooting matrix

| Symptom | Likely cause | Corrective action |
| --- | --- | --- |
| App shows "Not set yet" for worship content | No matching intake value | Add or correct the row in `Weekly Data`. The API caches for 120 seconds, and a phone keeps its copy for up to 30 minutes, checking only when the bulletin opens, the app comes back to the front, or the week is switched. **Refresh** gets the new copy once the API's cache has expired (see [Caching and refresh](#caching-and-refresh)) |
| **Create Word Doc…** says Weekly Data has no Bible Verses, or can't read them | The Sabbath's `Weekly Data → Bible Verses` cell for that location is blank, `TBD`, or has a passage the parser can't read | Close the dialog, write each passage as `Book chapter:verse`, in English or Chinese, with `;` between them, then open the dialog again. The app shows the same verse |
| A dialog says **PERMISSION DENIED** (or `PERMISSION_DENIED`), often on a phone | The browser is signed in to more than one Google account, and Google ran the dialog's request as its first account, not the one with the sheet open. The dialog puts this explanation above the error (#751) | Open the sheet in an incognito (private) window signed in only to the church account. Or sign out of every account and sign in to the church account first |
| API returns `No schedule found for …`, or the app says the schedule isn't set | Missing `Sabbath Calendar` date row (a deleted tab returns `Schedule sheet not found` instead; a renamed one is still found by its tag, unless it was renamed before the spreadsheet was opened after the deploy). Apps from 1.6.0 get the bulletin without its schedule instead of the error | Restore the tab and a matching Date row |
| The spreadsheet opens with **Bulletin columns not found** | A column or tab it lists was deleted, or renamed before it was ever tagged, so that field is blank | Give a column that exact name again, in any position |
| The spreadsheet opens with **Bulletin tabs or columns changed** | Someone renamed a tab or column the scripts read, or gave a second column an expected column's name | Nothing: the renamed one is still read by its tag, the notice says which of two same-named columns is read, and it shows once. Rename the extra column, or delete an empty one an open added, if it was a mistake. See [Columns are read by name](#columns-are-read-by-name) |
| A renamed column stopped being read | A column with its old name was added, which the scripts read instead | Delete the new column, or move its data into it and delete the renamed one |
| An empty column appeared at the far right of `Weekly Data` | An expected column was deleted, or renamed before it was tagged, and the open-time upkeep added it back | Move any data into the added column and delete the renamed one. Until then, that field is blank in the bulletin, except that the two service hymns, `Hymn of Praise` and `Hymn of Response`, get their defaults |
| A prayer role shows under the wrong location | A repeated `Chair/Pastoral Prayer` or `Offering Prayer` column was moved across `Brooklyn Sermon` | Move it back to its location's side, or name it with its location, such as `Queens Offering Prayer` |
| A roster cell is pale red | The same name is in another roster cell of that row | Hover over the cell to see the other roles; reassign one, or leave it if intended. The color clears on the next edit |
| No unknown-name dialog, only an alert | `PHYSICAL_BULLETIN_ADMIN_EMAILS` is empty or doesn't list the admin, no bulletin admin has used the Printed Bulletin menu yet, or the trigger owner's account was removed | Add the admin's address to `PHYSICAL_BULLETIN_ADMIN_EMAILS` if it's missing (see [Name not in the Name Dictionary](#name-not-in-the-name-dictionary-popup)), then have the admin open **Printed Bulletin → Create Word Doc…**; if the owner was removed, delete the `SCHEDULE_NAME_CHECK_TRIGGER` script property first |
| A red cell shows no hover note | The cell already had a planner's own note, which the script keeps | Read the row to find the other role, or delete the planner's note so the script can add its own |
| Chinese text appears in Sabbath Calendar | Typed or pasted into one of its own columns | The onEdit guard should clear it with a popup; if it stays with a red corner, check **Extensions → Apps Script → Executions** for errors. Use Name Dictionary for approved English names |
| New quarter rows lack validation | Maintenance did not run or append failed | Reload the sheet as an editor, which is the only way to run maintenance again, then check **Extensions → Apps Script → Executions** for its errors; do not manually limit the rule to X53 |
| Old rows disappeared | They were hidden, not deleted | Unhide them to look back; maintenance is non-destructive. The next open hides them again |
| Google Doc is in Trash or not updated | Saved ID points to a trashed/deleted file | Run generation again; the script treats it as missing and creates a new Doc in the configured folder |
| The Doc, or its printout, has an extra page or clipped fold content | Layout overflow or altered gutter/margins | Shorten the long text in the Doc (an announcement, a sermon title). If every week overflows, restore the renderer's panel/gutter structure; never clip text or go under 10 points to fit (only a [long Bible passage](#long-bible-text) prints smaller). If the verse is what's long, use a shorter passage in Weekly Data |
| A Chinese character prints in a plainer font than the rest | It's a Simplified or rare character the bulletin's Chinese font lacks, so it uses the fallback font | Nothing, if it's spelled as intended. A Simplified name or title typed in Traditional prints in the bulletin's font; a rare character always prints in the fallback font. See [Type](#type) |
| All Chinese, or all English, prints in the wrong font | `PRINTED_BULLETIN_CJK_FONT` or `PRINTED_BULLETIN_LATIN_FONT` names a font Docs doesn't offer, typed by hand | Delete the property in Script properties (or fix the name) to return to the default |
| Bible reference repeats English in Chinese slot | Renderer bypassed bilingual helper | Use `formatBibleReferenceForPrint_` and the deterministic Chinese book map |
| Hymn English appears in Chinese slot | A manually supplied Chinese value was overwritten | Preserve the supplied side; only the missing side may use `PrintedHymnLookup.gs` and `HymnalData.gs` |
| A QR code is missing | The slot is reserved (Zelle in Queens; Brooklyn has none), the deployed script predates the mobile app code, or that code isn't in Drive | Check [Footer QR codes](#footer-qr-codes) and the Drive file name before changing the layout |
| A pastor or elder prints without a title, or Communion rows print `TBD` | The name isn't in the `Leadership` tab, is spelled differently from the schedule or the `Name Dictionary`, or the tab or its `Pastors`/`Elders` header was renamed (a header must hold only the title) | Fix the [`Leadership` tab](#the-leadership-tab); **Extensions → Apps Script → Executions** logs a missing tab or column. No deploy is needed |
| Brooklyn Communion is unavailable | Intentional safety/layout restriction | Use Queens Holy Communion or Brooklyn Regular; do not re-enable without a dedicated layout review |
| Apps Script deploy fails after working previously | Workspace session-control reauthorization | Verify Trusted Apps and Exempt Trusted apps policy before rotating credentials |
| Mobile app receives a Google sign-in page/403 | Web app access or deployment settings changed | Deploy as a web app executing as the owner with anonymous access and preserve the `/exec` URL |

## Change checklist

Before changing a bulletin field, sheet column, or layout:

- update the appropriate schema and renderer;
- update the mobile-app type/UI when the public JSON changes;
- update the three-sheet/header documentation;
- add or update deterministic tests;
- for a printed layout change, look at the pull request's
  [printed bulletin preview](#printed-bulletin-preview) pages;
- run the relevant Apps Script and mobile tests;
- approve the Apps Script deploy that the release's merge into `main` starts;
- build/upload an APK only when native app code changes; and
- verify a generated Doc and public API response for the affected location.

For header changes:

- **Moving a column, or adding one the scripts don't read,** needs no code
  change. On the `Sabbath Calendar`, keep `Date` and `Quarter` in A and B, and
  add it at the far right: the protection on `A:B` and the backup English-only
  rule on `A2:Y` go by position (see
  [English-only Sabbath Calendar input](#english-only-sabbath-calendar-input)).
- **Renaming a tab or column in the spreadsheet** needs no code change; its tag
  keeps it read (see [Columns are read by name](#columns-are-read-by-name)).
- **Changing the name the code expects for a column, or adding one the scripts
  should read,** starts in the code: the field's schema entry (`COLUMN_SCHEMA` or
  `BULLETIN_INTAKE_SCHEMA`), `BULLETIN_SHEET_COLUMNS`, the tests, and this
  document. Search the scripts for the old name too: `Date`, `Location`,
  `Quarter`, `Bible Verses`, `Queens Sermon`, and `Brooklyn Sermon` are also
  used directly. A new expected name gets a new tag: the first open after the
  deploy tags the column once it has that name.
  - **`Weekly Data`:** to rename without a gap, add the old name after the new
    one in the entry's `headers`, and in `BULLETIN_COLUMN_ALTERNATIVES` for the
    open-time alert and repair. The sheet can then be renamed any time after
    the deploy. Without the old name, that field is blank from the deploy until
    the sheet is renamed (the two service hymns get their defaults), and the
    first open after the deploy adds the new name as an empty column at the far
    right.
  - **`Sabbath Calendar`:** an entry has one `header` and no alternatives, so
    rename the column straight after approving the deploy. Until then, that
    one field is blank.

For a change to the API's answer that older apps can't handle, such as a
renamed field or an answer they'd show wrongly:

- **Keep the old answer for older apps** beside the new one. Since 1.6.0 the
  app sends its version (`appVersion`) with each request, and
  `isAppVersionAtLeast_` tells them apart, as `SCHEDULE_NOT_SET_APP_VERSION`
  does.
- **Mark it as a changeover** in `BULLETIN_CHANGEOVERS` in `BulletinApi.gs`:
  an `id`, the app version that makes the old answer unneeded (`retiresWith`),
  and what to remove (`cleanup`).
- **Leave the timing to the monitor.** Once no older app has asked for a
  bulletin for 14 days, the daily External Dependency Monitor opens the issue
  **[changeover] Retire the bulletin API's … changeover**. Then do the cleanup
  it describes, and remove the entry. A new check of the live API should send
  `client=check`, so it isn't taken for an older app. See
  [Changeovers](../feature_designs/bulletin_spreadsheet_tags.md#changeovers).

The API returns only the fields in its schemas and the optional Brooklyn fields
in `populateOptionalBrooklynScheduleFields_`, so any other new column reaches
the app only through a schema change. Don't make it pass along whatever columns a tab
has.
