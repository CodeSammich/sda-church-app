# Christian Library

Issue: [#37](https://github.com/New-York-Chinese-Seventh-day-Adventist/sda-church-app/issues/37)

## Content policy

The catalog is curated, not an open web search. A work may be copied into the app only when all of the following are recorded for the exact edition:

1. The work supports, or does not conflict with, Seventh-day Adventist beliefs.
2. The original work and the specific translation are public domain in the app's distribution territory.
3. A stable source identifies the title, author, edition, publication year, and rights status.
4. The imported text can retain the source's required attribution or license notice.

When any point is uncertain, the work is not included. Copyrighted material may appear only as a link to the rights holder's or denomination's official service.

## Initial catalog

The first release links to source records rather than copying full text. This validates navigation, localization, catalog metadata, and rights labeling before a native reader and offline storage are introduced. That still holds, apart from the church's own *Sabbath Encouragement*, which the app's own reader shows in Chinese and in Ellen G. White's original English, offline (#936); its PDF is served with the web app from `public/library/`. No other book has a native reader or offline storage yet.

Books outside the EGW collection use original covers made for this app: typographic covers in the style of gilt cloth bindings, each with an emblem for its title, drawn by `scripts/generate-library-covers.py` with open-licensed fonts. They are decorative rather than reproductions of historical covers. Book titles and all actionable information remain real text beside or below the images. On a shelf's own page, the default two-column bookshelf changes to a single-column, horizontal-cover list when the screen is narrow or effective text scale is enlarged. In the grid, every card in a row is as tall as the row's tallest, with its cover at the top and its author and arrow along the bottom, so a title or author that wraps further doesn't leave the row ragged (#777).

The EGW collection retains original, text-free thematic illustrations generated for this app as its final offline fallback. Official White Estate covers were not supplied to the generator, copied into the repository, or used as style references. Prompts describe only broad themes from each work and explicitly exclude the official covers' distinctive imagery, typography, branding, and layouts. Edition titles and language actions remain accessible live text.

The cards request small, remotely hosted cover thumbnails from the official provider for the current app language. English and Spanish covers use the book IDs already published by EGW Writings; Chinese covers use the Chinese Union Mission's live catalog and validate image URLs against the Mission's storage host. Spanish falls back to English, Chinese falls back to English, and all languages finally fall back to the bundled original artwork. No provider cover or linked book text is copied into the repository. The provider thumbnails are used only for identifying books that lead to their official reader editions. The White Estate copyright notice reserves rights in its website and app content, so this limited navigational thumbnail use is a fair-use assessment rather than an express license.

The Library page shows each shelf as a row of covers that scrolls sideways, in this order: Christian Classics, Children, Youth / Young Adults, Adventist Writers Today, Ellen G. White, and Adventist Pioneers (`LIBRARY_SHELVES` in `features/library/LibraryShelves.ts`). General Christian books come first so a visitor meets the wider Christian shelf before the denomination's own writers. Adventist Writers Today (當代復臨著作) holds books the church's leaders chose from the Chinese Union Mission's reader: Chinese readers see all of them, and English and Spanish readers the six that are free in their language; see [Books in the Chinese Union Mission's reader](#books-in-the-chinese-union-missions-reader). A new book lengthens its row rather than the page, and a new kind of book becomes a new row. Within a shelf, a few chosen books lead (`LIBRARY_SHELF_LEADERS`): *The Bruised Reed* and then *The Kneeling Christian* in Christian Classics, *Pastor Hsi* in Youth / Young Adults, and in the Ellen G. White shelf, *Sabbath Encouragement* followed by her most-read books. The rest follow in catalog order.

The Library is a Christian library with an Adventist section, not an Ellen G. White library (#391). On every shelf but her own, other writers' books come before hers, even ahead of a shelf's leading books (`orderShelfBooks`). Her books sit on one other shelf at most (`EGW_BOOK_IDS_BY_SHELF`): *Education* and *Messages to Young People* on Youth / Young Adults. *Child Guidance* and *Christ's Object Lessons* are written for adults, so they stay on her shelf. The Children and Youth shelves each hold more books by other writers than by her, and the featured books at the top of the page include one of hers at most: *Steps to Christ*, her most widely read. `test/library-balance.test.ts` checks all of this in every app language. Each row's "See all" opens that shelf's own page, and the page's search finds any book. Selecting a cover opens the book in the app language's edition when it has one, Ellen G. White's books included. Covers grow with the text size, so titles stay readable beneath them.

| Work or collection | Access | Reason |
| --- | --- | --- |
| Joseph Bates, *The Seventh Day Sabbath, a Perpetual Sign* (1847) | Project Gutenberg record | Explicitly marked public domain in the U.S.; foundational Adventist doctrine |
| J. N. Andrews, *History of the Sabbath and First Day of the Week* (1873) | Project Gutenberg record | Explicitly marked public domain in the U.S.; foundational Adventist scholarship |
| John Bunyan, *The Pilgrim's Progress* (1678) | Project Gutenberg record | Explicitly marked public domain in the U.S.; broadly accepted Protestant classic |
| Jesse Lyman Hurlbut, *Story of the Bible Told for Young and Old* (1904) and *Hurlbut's Life of Christ for Young and Old* (1915) | Internet Archive scan of the 1905 edition; Project Gutenberg record | Public domain in the U.S.; Bible stories for children and families on the Children shelf |
| Mrs. Howard Taylor, *Pastor Hsi* (1903), and Dr. and Mrs. Howard Taylor, *Hudson Taylor in Early Years* (1911) | Internet Archive scans of the first editions | Public domain in the U.S.; Christian lives tied to China for the Youth / Young Adults shelf |
| Uriah Smith, *The State of the Dead and the Destiny of the Wicked* (1873) | Project Gutenberg record | Explicitly marked public domain in the U.S.; Adventist pioneer study on the Adventist Pioneers shelf |
| Uriah Smith, *Daniel and the Revelation* (1897 edition) | EGW Writings record | Public domain in the U.S.; Adventist pioneer commentary on the Adventist Pioneers shelf. Later revisions, such as the 1944 edition, are still copyrighted |
| Andrew Murray, *Humility: The Beauty of Holiness* (1895) | Project Gutenberg record | Explicitly marked public domain in the U.S.; devotional classic on the Christian Classics shelf |
| Andrew Murray, *Abide in Christ* (1882) | Internet Archive scan of the 1895 Revell edition | Public domain in the U.S.; devotional classic on the Christian Classics shelf |
| John Foxe, *Foxe's Book of Martyrs* | Project Gutenberg record of an abridged nineteenth-century American edition | Explicitly marked public domain in the U.S.; Protestant history on the Christian Classics shelf |
| Richard Sibbes, *The Bruised Reed* (1630) | Internet Archive scan of the 1838 Pickering edition | Public domain in the U.S.; Puritan classic that leads the Christian Classics shelf |
| *Sabbath Encouragement* (安息日勉言) | The app's own reader, built from the Brooklyn bulletin's copy, with her original English; the reader links the church's PDF from `public/library/` | Bible verses and Ellen G. White quotations compiled by churches in China; shown to every reader, first on the Ellen G. White shelf; see [Sabbath Encouragement](../operations/sabbath-encouragement-copyright.md#what-the-app-shows-936) |
| Ellen G. White writings | Official EGW Writings website | Copyright and edition rights remain with the official service |

Three of these books have a Spanish edition, which Spanish readers see and open instead, with a Spanish version of its cover (`spanish` in `features/library/LibraryCatalog.ts`). Six books from the Chinese Union Mission's reader have one too; see [Free originals for English and Spanish readers](#free-originals-for-english-and-spanish-readers).

| Book | Spanish edition | Source |
| --- | --- | --- |
| *The Story of Jesus* | *Cristo Nuestro Salvador* | EGW Writings, the official Spanish edition |
| J. N. Andrews, *History of the Sabbath* | *Historia del Sábado* | EGW Writings, the Adventist Pioneer Library's 2020 translation of the 1873 edition |
| *The Pilgrim's Progress* | *El progreso del peregrino para todos (condensado)* | Chapel Library's free PDF, an abridged edition it allows anyone to copy |

One of these books has a Chinese edition, which Chinese readers see and open instead, titled in Traditional or Simplified characters to match the app language and with a Chinese cover (`chineseEdition` in `features/library/LibraryCatalog.ts`). One edition serves both scripts, even when it is printed in traditional characters only:

| Book | Chinese edition | Source |
| --- | --- | --- |
| *The Pilgrim's Progress* | 天路歷程 (天路历程), the 1869 Mandarin (官話) edition of William C. Burns's translation of Part 1 | HathiTrust's public-domain scan |

Seven books from the Chinese Union Mission's reader use `chineseEdition` too: each is an English book whose Chinese edition is the reader's copy; see [Free originals for English and Spanish readers](#free-originals-for-english-and-spanish-readers).

No other non–Ellen White book had a Chinese or Spanish edition that is public domain or offered free when checked on 2026-10-01, so those books show in English to Chinese and Spanish readers.

Their rights bases are in [Library Sources and Licensing](../LEGAL.md#library-sources-and-licensing).

### EGW Writings editions

The EGW collection is organized by work, not by the website's current catalog language. Each curated work stores an official EGW Writings book ID and first readable paragraph for English and Spanish, and the Chinese Union Mission's book ID for Chinese. Selecting a book opens the app language's edition directly, as other Library books do: English and Spanish on EGW Writings at the first paragraph, and Chinese in the Mission's reader (`read.sdabible.org/library/work/egw-<book ID>`), which is easier to read in (#554). Traditional and Simplified Chinese share the one Chinese edition; the reader shows it in the app's script. Until 1.0.0 an edition dialog listed all three, from when only her books had other languages.

### Books in the Chinese Union Mission's reader

The Chinese Union Mission's SDA Bible app has an online reader, `read.sdabible.org`, with about 1,100 Chinese books. The Library links a handful the church's leaders chose (#554), rather than mirroring the catalog. Chinese readers see all of them in the Library and its search. Each opens its page in the reader (`/library/work/<slug>`) in the app's script, through the reader's `ui` parameter (`tc` or `cn`), and shows the reader's own cover thumbnail. They're `sdaBibleBooks` in `features/library/LibraryCatalog.ts`; titles and authors come from the covers, since the reader lists no authors, except where the cover is wrong (below).

All 14 were written in English. Seven are free in English from their publisher or a public-domain library, so English and Spanish readers see those and open them there instead (#703); see [Free originals for English and Spanish readers](#free-originals-for-english-and-spanish-readers). The other seven are sold in English, so only Chinese readers see them. They have no bundled cover, so without a connection they show the placeholder book icon, and the books can't be read offline anyway.

| Book | English title | Shelf | English and Spanish readers |
| --- | --- | --- | --- |
| 跪下的基督徒 | *The Kneeling Christian* | Christian Classics, second; not an Adventist book | English, on CCEL |
| 最富有的穴居人 | Doug Batchelor, *The Richest Caveman* | Adventist Writers Today | Chinese only |
| 地上的最後一夜 | Joe Crews, *The Last Night on Earth* | Adventist Writers Today | Amazing Facts |
| 在西伯利亞的死神一瞥 | W. S. Jesske, *Deathwatch in Siberia* | Adventist Writers Today | Amazing Facts |
| 回想羅得的妻子 | Joe Crews, *Remember Lot's Wife* | Adventist Writers Today | Amazing Facts |
| 聖經與進化論 | Doug Batchelor, *The Bible and Evolution* | Adventist Writers Today | Amazing Facts |
| 得見我的王 | Doug Batchelor, *To See the King* | Adventist Writers Today | Chinese only |
| 我是法利賽人還是稅吏？ | Doug Batchelor, *Am I a Pharisee … or a Publican?* | Adventist Writers Today | Amazing Facts |
| 受了洗的異教 | Dennis Crews, *Baptized Paganism* | Adventist Writers Today | Amazing Facts |
| 認識創造 | Humberto Rasi and James Gibson (eds.), *Understanding Creation* | Adventist Writers Today | Chinese only |
| 愛的神義論 | John C. Peckham, *Theodicy of Love* | Adventist Writers Today | Chinese only |
| 浴火信使 | Jud Lake, *Ellen White Under Fire* | Ellen G. White, since it's about her | Chinese only |
| 擎光者 | Richard W. Schwarz and Floyd Greenleaf, *Light Bearers* | Adventist Writers Today | Chinese only |
| 靈界之旅 | Roger J. Morneau, *A Trip into the Supernatural* | Adventist Writers Today | Chinese only |

回想羅得的妻子's cover credits Doug Batchelor, but its chapters are Joe Crews's *Remember Lot's Wife*, heading for heading, so every language credits Joe Crews. Amazing Facts credits *Baptized Paganism* to Dennis Crews, as its Chinese cover does.

To add or swap a book, check in the reader that it has its full text, then copy its slug and cover from the reader's API (`/api/trpc/library.work`, which returns `coverThumbUrl`). The daily dependency monitor checks every book's link, text, and cover, and expects 14; change its count with the list. It also opens the seven free originals and the six Spanish editions. The Explore tab's In-depth Bible Study card links the whole app (see [UI/UX](../UI_UX.md)).

### Free originals for English and Spanish readers

#703 asked whether English and Spanish readers could read the reader's Chinese books through the browser's own translation. Checked on 2026-11-10, that doesn't work well enough:

- Google's translated-page links (`*.translate.goog`) show the reader as a blank page. The reader loads its scripts from `read.sdabible.org`, which doesn't allow them to load on Google's domain.
- With its interface in English (`ui=en`), the reader shows only a book's cover, description, and PDF, not its chapters, so a browser could only translate a book opened with the Chinese interface, menus and all.
- An app can't make the browser translate. Chrome reserves automatic translation in its in-app tabs for [certain trusted Android apps](https://chromium.googlesource.com/chromium/src.git/+/fafff21/components/language/core/common/language_experiments.h), and Safari on iPhone translates a page only when the reader chooses Translate from its page menu ([MacRumors](https://www.macrumors.com/how-to/safari-webpage-translation-ios/)).
- It would be a machine translation of a translation: all these books were written in English. For the books still sold in English, it would also stand in for the publisher's own edition.

So the app links the original instead, where the publisher or a public-domain library offers it free, and leaves the rest Chinese only:

| Book | English | Spanish |
| --- | --- | --- |
| *The Kneeling Christian* | [CCEL](https://www.ccel.org/ccel/unknown/kneeling.html). Almost certainly public domain in the U.S., but its first printing is undated; see [Library Sources and Licensing](../LEGAL.md#library-sources-and-licensing) | None free; Spanish readers open the English |
| *The Last Night on Earth* | [Amazing Facts](https://www.amazingfacts.org/study/free-books/the-last-night-on-earth/) | [*La última noche en la Tierra*](https://www.amazingfacts.org/es/estudiar/biblioteca-de-libros-gratuitos/la-ultima-noche-en-la-tierra/) |
| *Deathwatch in Siberia* | [Amazing Facts](https://www.amazingfacts.org/study/free-books/deathwatch-in-siberia/) | [*Deathwatch en Siberia*](https://www.amazingfacts.org/es/estudiar/biblioteca-de-libros-gratuitos/deathwatch-en-siberia/), Amazing Facts' own half-English title |
| *Remember Lot's Wife* | [Amazing Facts](https://www.amazingfacts.org/study/free-books/remember-lots-wife/) | [*Recuerda a la mujer de Lot*](https://www.amazingfacts.org/es/estudiar/biblioteca-de-libros-gratuitos/recuerda-a-la-mujer-de-lot/) |
| *The Bible and Evolution* | [Amazing Facts](https://www.amazingfacts.org/news-events/inside-report/the-bible-and-evolution/), an *Inside Report* article | [*La Biblia y la evolución*](https://www.amazingfacts.org/es/noticias-y-eventos/informe-interno/la-biblia-y-la-evolucion/) |
| *Am I a Pharisee … or a Publican?* | [Amazing Facts](https://www.amazingfacts.org/news-events/inside-report/am-i-a-phariseee-or-a-publican/), an *Inside Report* article | [*¿Soy un fariseo… o un publicano?*](https://www.amazingfacts.org/es/noticias-y-eventos/informe-interno/soy-un-fariseo-o-un-publicano/) |
| *Baptized Paganism* | [Amazing Facts](https://www.amazingfacts.org/study/free-books/baptized-paganism/) | [*Paganismo bautizado*](https://www.amazingfacts.org/es/estudiar/biblioteca-de-libros-gratuitos/paganismo-bautizado/) |

Each book is the catalog's English book, with its Spanish edition and with the reader's copy as its Chinese edition (`chineseEdition`, which also holds the reader's cover). English and Spanish readers see typographic covers drawn for the app, like the other books outside the EGW collection: in Spanish for the six with a Spanish edition, and in English otherwise; Chinese readers see the reader's cover, and the typographic one only offline. The Spanish pages credit no translator, but they read naturally. *The Bible and Evolution* in Chinese adds a closing section the English doesn't have.

## Chinese Adventist research queue

These authors are strong discovery candidates, but no work is bundled until an exact edition and its rights have been verified.

| Author | Why notable | Current decision |
| --- | --- | --- |
| 郭子穎 / Guo Ziying (1865–1937) | First ordained national Chinese Adventist minister; wrote a 20-chapter Chinese statement of Adventist beliefs and prophetic pamphlets | Best public-domain lead. Locate a pre-1928 scan and verify its bibliographic record before importing. |
| 康克典 / Khang Kiat Tien (1895–1987) | Chinese evangelist and author on biblical concepts in Chinese characters | Skip native inclusion. Known editions date from 1950 onward and later reprints may remain protected. |
| 林堯喜 / David Yaoxi Lin (1917–2011) | Chinese pastor, Bible correspondence-course writer, and author of *China Letters* | Skip native inclusion; modern works require permission or an official link. |
| 曹俊凱 / Cao Junkai | Prolific Chinese Adventist author, editor, poet, and translator | Skip native inclusion; identified books are modern and require publisher or estate permission. |
| Lo Hing So (1916–1988) | Author and translator of Chinese devotional and periodical writing | Skip native inclusion until the official publisher identifies licensed digital editions. |

Primary discovery sources are the [Encyclopedia of Seventh-day Adventists](https://encyclopedia.adventist.org/) and the [Signs of the Times Publishing Association](https://www.stpa.org/). Their historical or biographical descriptions do not by themselves grant republication rights.

## Next implementation slices

1. Add a native reader for one verified Project Gutenberg edition, preserving its license header and source metadata.
2. Add chapter-level navigation and saved reading position.
3. Add language filters and favorites after the native-reader data model is stable. (Catalog search is done: the Library page's search finds any book.)
4. Ask 時兆出版社 and the relevant archives about licensed Chinese digital editions, starting with Guo Ziying's early works.
5. Add verified, handpicked Chinese Adventist books when exact editions and rights can be documented. [Issue #176](https://github.com/New-York-Chinese-Seventh-day-Adventist/sda-church-app/issues/176), which covered this and the language-aware official covers, is closed; the covers now follow the app language, as described above.
